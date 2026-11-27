package com.farmlink.api

import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.math.BigInteger

data class PlanRequest(
	val items: List<ListItem>,
	val deadlineMinutes: Int,
	val maxSuppliers: Int,
    val objective: PlanObjective = PlanObjective.LOWEST_TOTAL,
    val supplierScope: SupplierScope = SupplierScope.ANY,
    val preferredProducerId: String? = null,
    val allowPartial: Boolean = false,
	val maxPremiumPercent: Int = 20,
)

enum class PlanObjective { LOWEST_TOTAL, FEWEST_DELIVERIES, BALANCED }

enum class SupplierScope { ANY, INCLUDE_DIRECT, DIRECT_ONLY }

data class CartLine(
	val ingredientId: String,
	val sku: String,
	val packs: Int,
	val packSize: Int,
	val quantity: Int,
	val totalCents: Long,
)

data class Cart(
	val shopId: String,
	val deliveryOption: DeliveryOption,
	val lines: List<CartLine>,
	val subtotalCents: Long,
	val totalCents: Long,
)

data class DraftPlan(
	val carts: List<Cart>,
	val subtotalCents: Long,
	val deliveryCents: Long,
	val totalCents: Long,
	val singleSupplierTotalCents: Long?,
	val unmetItems: List<ListItem> = emptyList(),
	val lowestTotalCents: Long? = null,
	val lowestTotalDeliveryCount: Int? = null,
)

data class PlanError(val message: String)

class PlanningException(val status: HttpStatus, message: String) : RuntimeException(message)

@RestController
class PlanController(private val repository: DemoRepository) {
	@PostMapping("/api/plans")
	fun create(@RequestBody request: PlanRequest): DraftPlan {
		val data = repository.snapshot()
		return DraftCartPlanner.plan(data.ingredients, data.shops, request)
	}

	@ExceptionHandler(PlanningException::class)
	fun planningError(error: PlanningException): ResponseEntity<PlanError> =
		ResponseEntity.status(error.status).body(PlanError(requireNotNull(error.message)))
}

internal object DraftCartPlanner {
	private const val MAX_ITEMS = 20
	private const val MAX_QUANTITY = 1_000_000
	private const val MAX_SHOPS = 8
	private const val MAX_SEARCH_STATES = 750_000

	fun plan(ingredients: List<Ingredient>, shops: List<Shop>, request: PlanRequest): DraftPlan {
		val ingredientsById = ingredients.associateBy { it.id }
		validateRequest(request, ingredientsById, shops.size)

        val eligible = shops.filter { request.supplierScope != SupplierScope.DIRECT_ONLY || it.directProducer }.mapNotNull { shop ->
			shop.deliveryOptions
				.filter { it.endMinutes <= request.deadlineMinutes }
				.minWithOrNull(compareBy({ it.feeCents }, { it.endMinutes }, { it.startMinutes }, { it.id }))
				?.let { EligibleShop(shop, it) }
		}
        val preferred = request.preferredProducerId?.let { id ->
            shops.find { it.id == id && it.directProducer } ?: invalid("Choose a direct producer from the supplier catalog.")
        }
        val requiredShop: ((Shop) -> Boolean)? = when {
            preferred != null -> { shop -> shop.id == preferred.id }
            request.supplierScope == SupplierScope.INCLUDE_DIRECT -> Shop::directProducer
            else -> null
        }
        val customScope = request.supplierScope != SupplierScope.ANY || preferred != null
        val broadenScope = if (customScope) " You can also choose any supplier." else ""
        val budget = SearchBudget()
        fun partial() = partialPlan(request, eligible, requiredShop, budget)
        if (preferred != null && eligible.none { it.shop.id == preferred.id }) {
            if (request.allowPartial) return partial()
            infeasible("${preferred.name} has no delivery window by the selected deadline. Try a later deadline or another sourcing option.")
        }
        if (eligible.isEmpty() || (requiredShop != null && eligible.none { requiredShop(it.shop) })) {
            if (request.allowPartial) return partial()
            infeasible("No eligible supplier can deliver by the selected deadline. Try a later deadline.$broadenScope")
        }

		val required = request.items.map { item ->
			val line = Requirement(item, eligible)
			if (line.availableQuantity[0] < item.quantity) {
				if (request.allowPartial) return partial()
				val ingredient = ingredientsById.getValue(item.ingredientId)
                infeasible("Suppliers delivering by the deadline do not have enough stock for ${ingredient.name} (${ingredient.variety}). Try a later deadline or lower the quantity.$broadenScope")
			}
			line
		}

		val singleSuppliers = eligible.filter { supplier ->
            (requiredShop == null || requiredShop(supplier.shop)) && request.items.all { item ->
				supplier.shop.offers.any { it.ingredientId == item.ingredientId && it.packSize.toLong() * it.stockPacks >= item.quantity }
			}
		}
		val single = singleSuppliers.fold<EligibleShop, Candidate?>(null) { best, supplier ->
			val solo = listOf(supplier)
			Search(solo, request.items.map { Requirement(it, solo) }, 1, budget, best).run()
		}
		val supplierLimit = minOf(request.maxSuppliers, eligible.size)
		val lowest = when {
			supplierLimit == 1 -> single
			request.objective == PlanObjective.FEWEST_DELIVERIES -> null
			else -> Search(eligible, required, supplierLimit, budget, single, requiredShop).run()
		}

		fun fewestDeliveries(limit: Int, maxTotal: Long): Candidate? {
			if (single != null && single.total <= maxTotal) return single
			return (2..limit).firstNotNullOfOrNull { cap ->
				Search(eligible, required, cap, budget, null, requiredShop, maxTotal).run()
			}
		}

		val best = when (request.objective) {
			PlanObjective.LOWEST_TOTAL -> lowest
			PlanObjective.FEWEST_DELIVERIES -> fewestDeliveries(supplierLimit, Long.MAX_VALUE)
			PlanObjective.BALANCED -> lowest?.let {
				if (it.carts.size == 1 || request.maxPremiumPercent == 0) it
				else {
					val maxTotal = it.total * (100L + request.maxPremiumPercent) / 100
					fewestDeliveries(it.carts.size - 1, maxTotal) ?: it
				}
			}
		} ?: if (request.allowPartial) return partial() else infeasible("No plan meets the supplier rules and order minimums. Try allowing more suppliers, changing quantities, or using a later deadline.$broadenScope")

		return DraftPlan(best.carts, best.subtotal, best.delivery, best.total, single?.total, lowestTotalCents = lowest?.total, lowestTotalDeliveryCount = lowest?.carts?.size)
	}

	private data class PartialTarget(val shops: List<EligibleShop>, val items: List<ListItem>, val coverage: BigInteger)

	private fun partialPlan(
		request: PlanRequest, eligible: List<EligibleShop>, requiredShop: ((Shop) -> Boolean)?, budget: SearchBudget,
	): DraftPlan {
		val demand = request.items.associate { it.ingredientId to it.quantity }
		val usable = eligible.filter { supplier ->
			val stockValue = supplier.shop.offers.filter { it.ingredientId in demand }.sumOf { it.stockPacks.toLong() * it.priceCents }
			stockValue > 0 && stockValue >= supplier.shop.minimumOrderCents
		}
		// Each usable shop can reach its minimum with the list's stock. Buying all such stock
		// therefore gives an attainable coverage bound for a group, before minimizing cost.
		val denominator = demand.values.fold(BigInteger.ONE) { acc, quantity -> acc * quantity.toBigInteger() }
		val weights = demand.mapValues { (_, quantity) -> denominator / quantity.toBigInteger() }
		val targets = (1 until (1 shl usable.size)).mapNotNull { mask ->
			if (Integer.bitCount(mask) > request.maxSuppliers) return@mapNotNull null
			val group = usable.filterIndexed { index, _ -> mask and (1 shl index) != 0 }
			if (requiredShop != null && group.none { requiredShop(it.shop) }) return@mapNotNull null
			val items = request.items.mapNotNull { item ->
				val stock = group.sumOf { supplier -> supplier.shop.offers.filter { it.ingredientId == item.ingredientId }
					.sumOf { it.stockPacks.toLong() * it.packSize } }
				val quantity = minOf(item.quantity.toLong(), stock).toInt()
				if (quantity == 0) null else item.copy(quantity = quantity)
			}
			PartialTarget(group, items, items.sumOf { weights.getValue(it.ingredientId) * it.quantity.toBigInteger() })
		}
		val maxCoverage = targets.maxOfOrNull { it.coverage }
		val finalists = targets.filter { it.coverage == maxCoverage }
		val smallestGroup = finalists.minOfOrNull { it.shops.size }
		fun bestFor(groups: List<PartialTarget>, maxTotal: Long = Long.MAX_VALUE): Candidate? =
			groups.fold<PartialTarget, Candidate?>(null) { incumbent, target ->
				Search(target.shops, target.items.map { Requirement(it, target.shops) }, target.shops.size, budget, incumbent, requiredShop, maxTotal).run()
			}

		val lowest = if (request.objective == PlanObjective.FEWEST_DELIVERIES) null else bestFor(finalists.sortedBy { it.shops.size })
		val best = when (request.objective) {
			PlanObjective.LOWEST_TOTAL -> lowest
			PlanObjective.FEWEST_DELIVERIES -> bestFor(finalists.filter { it.shops.size == smallestGroup })
			PlanObjective.BALANCED -> lowest?.let { cheapest ->
				val maxTotal = cheapest.total * (100L + request.maxPremiumPercent) / 100
				if (request.maxPremiumPercent == 0) cheapest
				else (1 until cheapest.carts.size).firstNotNullOfOrNull { count ->
					bestFor(finalists.filter { it.shops.size == count }, maxTotal)
				} ?: cheapest
			}
		}
		val carts = best?.carts.orEmpty()
		val planned = carts.flatMap { it.lines }.groupBy { it.ingredientId }
		val unmet = request.items.mapNotNull { item ->
			val missing = item.quantity - planned[item.ingredientId].orEmpty().sumOf { it.quantity.toLong() }
			if (missing > 0) item.copy(quantity = missing.toInt()) else null
		}
		return DraftPlan(carts, best?.subtotal ?: 0, best?.delivery ?: 0, best?.total ?: 0, null, unmet, lowest?.total, lowest?.carts?.size)
	}

	private fun validateRequest(request: PlanRequest, ingredients: Map<String, Ingredient>, shopCount: Int) {
		if (request.items.isEmpty() || request.items.size > MAX_ITEMS) {
			invalid("A draft requires between 1 and $MAX_ITEMS ingredients.")
		}
		if (request.items.any { it.ingredientId !in ingredients || it.quantity !in 1..MAX_QUANTITY }) {
			invalid("Choose a catalog ingredient and enter a quantity between 1 and $MAX_QUANTITY for each item.")
		}
		if (request.items.distinctBy { it.ingredientId }.size != request.items.size) {
			invalid("Combine duplicate ingredients into one list item before drafting carts.")
		}
		if (request.deadlineMinutes !in 1..1440) invalid("Choose a delivery deadline during the next delivery day.")
		if (shopCount > MAX_SHOPS) infeasible("This planner supports catalogs with up to $MAX_SHOPS suppliers.")
		if (request.maxSuppliers !in 1..MAX_SHOPS) invalid("Choose between 1 and $MAX_SHOPS suppliers.")
		if (request.maxPremiumPercent !in 0..100) invalid("Choose a maximum price premium between 0% and 100%.")
	}

	private fun invalid(message: String): Nothing = throw PlanningException(HttpStatus.BAD_REQUEST, message)

	private fun infeasible(message: String): Nothing = throw PlanningException(HttpStatus.UNPROCESSABLE_CONTENT, message)

	private data class EligibleShop(val shop: Shop, val delivery: DeliveryOption)

	private data class PackOption(val shopIndex: Int, val offer: Offer, val packLimit: Int)

	private class Requirement(val item: ListItem, shops: List<EligibleShop>) {
		val options = shops.mapIndexedNotNull { index, supplier ->
			val offer = supplier.shop.offers.find { it.ingredientId == item.ingredientId && it.stockPacks > 0 }
				?: return@mapIndexedNotNull null
			val packsForQuantity = ceilDiv(item.quantity, offer.packSize)
			val packsForMinimum = ceilDiv(supplier.shop.minimumOrderCents, offer.priceCents)
			// A pack above both thresholds can be removed without violating demand or the order minimum.
			PackOption(index, offer, minOf(offer.stockPacks, maxOf(packsForQuantity, packsForMinimum)))
		}.sortedWith { first, second ->
			val firstScaled = first.offer.priceCents.toLong() * second.offer.packSize
			val secondScaled = second.offer.priceCents.toLong() * first.offer.packSize
			firstScaled.compareTo(secondScaled)
		}

		val availableQuantity = LongArray(options.size + 1).also { available ->
			for (index in options.indices.reversed()) {
				val option = options[index]
				available[index] = available[index + 1] + option.packLimit.toLong() * option.offer.packSize
			}
		}

		fun costFloor(optionIndex: Int, quantity: Int): Long {
			if (quantity <= 0) return 0
			val cheapest = options[optionIndex].offer
			return (cheapest.priceCents.toLong() * quantity + cheapest.packSize - 1) / cheapest.packSize
		}
	}

	private data class Candidate(val carts: List<Cart>, val subtotal: Long, val delivery: Long) {
		val total get() = subtotal + delivery
	}

	private class SearchBudget {
		private var visited = 0

		fun visit() {
			if (++visited > MAX_SEARCH_STATES) {
				infeasible("This list and catalog have too many pack combinations. Try fewer ingredients or suppliers.")
			}
		}
	}

	private class Search(
		private val shops: List<EligibleShop>,
		requirements: List<Requirement>,
		private val maxSuppliers: Int,
		private val budget: SearchBudget,
		private var best: Candidate?,
        private val requiredShop: ((Shop) -> Boolean)? = null,
		private val maxTotal: Long = Long.MAX_VALUE,
	) {
		private val requirements = requirements.sortedBy { it.options.size }
		private val futureCostFloor = LongArray(requirements.size + 1).also { totals ->
			for (index in this.requirements.indices.reversed()) {
				val requirement = this.requirements[index]
				totals[index] = totals[index + 1] + requirement.costFloor(0, requirement.item.quantity)
			}
		}
		private val shopSpend = LongArray(shops.size)
		private val shopLines = List(shops.size) { mutableListOf<CartLine>() }

		fun run(): Candidate? {
			search(0, 0, requirements.first().item.quantity, 0, 0, 0)
			return best
		}

		private fun search(row: Int, optionIndex: Int, remaining: Int, goods: Long, fees: Long, suppliers: Int) {
			budget.visit()
			val requirement = requirements[row]
			if (remaining > requirement.availableQuantity[optionIndex]) return

			var minimumGap = 0L
            var usesRequiredShop = requiredShop == null
			for (index in shops.indices) {
				if (shopSpend[index] > 0) {
					minimumGap += maxOf(0, shops[index].shop.minimumOrderCents - shopSpend[index])
                    usesRequiredShop = usesRequiredShop || requiredShop?.invoke(shops[index].shop) == true
				}
			}
            if (!usesRequiredShop && suppliers == maxSuppliers) return
			val remainingGoods = requirement.costFloor(optionIndex, remaining) + futureCostFloor[row + 1]
			val totalFloor = goods + fees + maxOf(minimumGap, remainingGoods)
			if (totalFloor > maxTotal) return
			best?.let {
				if (totalFloor > it.total || (totalFloor == it.total && suppliers >= it.carts.size)) return
			}

			if (optionIndex == requirement.options.size) {
				if (row + 1 < requirements.size) {
					search(row + 1, 0, requirements[row + 1].item.quantity, goods, fees, suppliers)
                } else if (minimumGap == 0L && usesRequiredShop) {
					record(goods, fees)
				}
				return
			}

			val option = requirement.options[optionIndex]
			if (shopSpend[option.shopIndex] == 0L && suppliers == maxSuppliers) {
				search(row, optionIndex + 1, remaining, goods, fees, suppliers)
				return
			}

			val usefulPacks = minOf(option.packLimit, ceilDiv(remaining, option.offer.packSize))
			for (packs in usefulPacks downTo 0) {
				searchPacks(row, optionIndex, remaining, goods, fees, suppliers, packs)
			}
			for (packs in usefulPacks + 1..option.packLimit) {
				searchPacks(row, optionIndex, remaining, goods, fees, suppliers, packs)
			}
		}

		private fun searchPacks(row: Int, optionIndex: Int, remaining: Int, goods: Long, fees: Long, suppliers: Int, packs: Int) {
			if (packs == 0) {
				search(row, optionIndex + 1, remaining, goods, fees, suppliers)
				return
			}
			val requirement = requirements[row]
			val (shopIndex, offer) = requirement.options[optionIndex]
			val firstPackFromShop = shopSpend[shopIndex] == 0L
			val quantity = packs * offer.packSize
			val cost = packs.toLong() * offer.priceCents
			val line = CartLine(requirement.item.ingredientId, offer.sku, packs, offer.packSize, quantity, cost)
			shopSpend[shopIndex] += cost
			shopLines[shopIndex].add(line)
			search(
				row,
				optionIndex + 1,
				maxOf(remaining - quantity, 0),
				goods + cost,
				fees + if (firstPackFromShop) shops[shopIndex].delivery.feeCents else 0,
				suppliers + if (firstPackFromShop) 1 else 0,
			)
			shopLines[shopIndex].removeLast()
			shopSpend[shopIndex] -= cost
		}

		private fun record(goods: Long, fees: Long) {
			val carts = shops.mapIndexedNotNull { index, supplier ->
				val subtotal = shopSpend[index]
				if (subtotal == 0L) null
				else Cart(supplier.shop.id, supplier.delivery, shopLines[index].toList(), subtotal, subtotal + supplier.delivery.feeCents)
			}
			best = Candidate(carts, goods, fees)
		}
	}

	private fun ceilDiv(value: Int, divisor: Int): Int = ((value.toLong() + divisor - 1) / divisor).toInt()
}
