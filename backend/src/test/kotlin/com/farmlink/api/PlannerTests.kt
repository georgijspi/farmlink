package com.farmlink.api

import org.springframework.http.HttpStatus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

class PlannerTests {
	private val carrot = Ingredient(
		id = "carrot-organic",
		name = "Carrot",
		variety = "Organic",
		categoryId = "produce",
		unit = "g",
		allergenIds = emptyList(),
	)
	private val onion = carrot.copy(id = "onion", name = "Onion", variety = "Standard")
	private val defaultSlot = DeliveryOption("standard", "Standard", 480, 720, 100)

	@Test
	fun `uses two suppliers to cover stock across whole packs and compares with a single supplier`() {
		val backup = supplier("backup", Offer(carrot.id, "B-25", 5, 900, 3))
		val farm = supplier("farm", Offer(carrot.id, "F-4", 4, 110, 1))
		val market = supplier("market", Offer(carrot.id, "M-4", 4, 120, 2))
		val request = PlanRequest(listOf(ListItem(carrot.id, 11)), deadlineMinutes = 720, maxSuppliers = 2)

		val result = DraftCartPlanner.plan(listOf(carrot), listOf(backup, farm, market), request)

		assertEquals(550L, result.totalCents)
		assertEquals(350L, result.subtotalCents)
		assertEquals(200L, result.deliveryCents)
		assertEquals(2_800L, result.singleSupplierTotalCents)
		assertEquals(listOf(1, 2), result.carts.map { it.lines.single().packs })
		assertEquals(listOf(4, 8), result.carts.map { it.lines.single().quantity })
	}

	@Test
	fun `checks the end of the delivery window and counts its fee once per cart`() {
		val farm = supplier(
			"farm",
			Offer(carrot.id, "F-C", 4, 110, 3),
			Offer(onion.id, "F-O", 10, 50, 3),
			windows = listOf(
				defaultSlot.copy(id = "express", startMinutes = 360, endMinutes = 540, feeCents = 500),
				defaultSlot,
			),
		)
		val request = PlanRequest(
			listOf(ListItem(carrot.id, 8), ListItem(onion.id, 8)),
			deadlineMinutes = 540,
			maxSuppliers = 1,
		)
		val early = DraftCartPlanner.plan(listOf(carrot, onion), listOf(farm), request)
		val later = DraftCartPlanner.plan(listOf(carrot, onion), listOf(farm), request.copy(deadlineMinutes = 720))

		assertEquals("express", early.carts.single().deliveryOption.id)
		assertEquals(770L, early.totalCents)
		assertEquals("standard", later.carts.single().deliveryOption.id)
		assertEquals(370L, later.totalCents)
		assertEquals(early.totalCents, early.singleSupplierTotalCents)
	}

	@Test
	fun `can buy extra packs as the cheapest way to make the minimum`() {
		val farm = supplier(
			"farm",
			Offer(carrot.id, "F-C", 4, 110, 2),
			Offer(onion.id, "F-O", 8, 40, 3),
			minimum = 190,
		)
		val request = PlanRequest(listOf(ListItem(carrot.id, 4), ListItem(onion.id, 8)), 720, 1)

		val plan = DraftCartPlanner.plan(listOf(carrot, onion), listOf(farm), request)

		assertEquals(190L, plan.subtotalCents)
		assertEquals(1, plan.carts.single().lines.single { it.ingredientId == carrot.id }.packs)
		assertEquals(2, plan.carts.single().lines.single { it.ingredientId == onion.id }.packs)
	}

	@Test
	fun `can consolidate orders and keep a requested producer while using another supplier`() {
		val depot = supplier("depot", Offer(carrot.id, "D-C", 4, 900, 2), Offer(onion.id, "D-O", 8, 900, 2))
		val farm = supplier("farm", Offer(carrot.id, "F-C", 4, 110, 2), directProducer = true)
		val market = supplier("market", Offer(onion.id, "M-O", 8, 70, 2))
		val secondFarm = supplier("second-farm", Offer(onion.id, "S-O", 8, 300, 2), directProducer = true)
		val ingredients = listOf(carrot, onion)
		val shops = listOf(depot, farm, market, secondFarm)
		val request = PlanRequest(listOf(ListItem(carrot.id, 4), ListItem(onion.id, 8)), 720, 3)
		val cheapest = DraftCartPlanner.plan(ingredients, shops, request)
		val consolidated = DraftCartPlanner.plan(ingredients, shops, request.copy(objective = PlanObjective.FEWEST_DELIVERIES))
		val keepFarm = request.copy(objective = PlanObjective.FEWEST_DELIVERIES, preferredProducerId = secondFarm.id)
		val pinned = DraftCartPlanner.plan(ingredients, shops, keepFarm)
		val onlyDirect = DraftCartPlanner.plan(ingredients, shops, request.copy(supplierScope = SupplierScope.DIRECT_ONLY))

		assertEquals(listOf("farm", "market"), cheapest.carts.map { it.shopId })
		assertEquals(listOf("depot"), consolidated.carts.map { it.shopId })
		assertEquals(1_900L, consolidated.totalCents)
		assertEquals(listOf("farm", "second-farm"), pinned.carts.map { it.shopId })
		assertEquals(610L, pinned.totalCents)
		assertEquals(pinned, onlyDirect)
		assertNull(pinned.singleSupplierTotalCents)
		assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, assertFailsWith<PlanningException> {
			DraftCartPlanner.plan(ingredients, shops, keepFarm.copy(maxSuppliers = 1))
		}.status)
	}

	@Test
	fun `split is infeasible with one supplier and unavailable standard varieties are never substituted`() {
		val standardCarrot = carrot.copy(id = "carrot", variety = "Standard")
		val farm = supplier("farm", Offer(carrot.id, "F-4", 4, 110, 1), Offer(standardCarrot.id, "F-STD", 20, 10, 10))
		val market = supplier("market", Offer(carrot.id, "M-4", 4, 120, 2))
		val request = PlanRequest(listOf(ListItem(carrot.id, 11)), 720, 2)
		val ingredients = listOf(carrot, standardCarrot)
		val shops = listOf(farm, market)

		assertNull(DraftCartPlanner.plan(ingredients, shops, request).singleSupplierTotalCents)
		assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, assertFailsWith<PlanningException> {
			DraftCartPlanner.plan(ingredients, shops, request.copy(maxSuppliers = 1))
		}.status)
		assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, assertFailsWith<PlanningException> {
			DraftCartPlanner.plan(ingredients, shops, request.copy(items = listOf(ListItem(carrot.id, 13))))
		}.status)
	}

	@Test
	fun `shared delivery fee changes the cheapest supplier for the whole list`() {
		val shop = supplier("shop", Offer(carrot.id, "C", 1, 500, 1), Offer(onion.id, "O", 1, 500, 1),
			windows = listOf(defaultSlot.copy(feeCents = 0)))
		val farm = supplier("farm", Offer(carrot.id, "FC", 1, 100, 1), Offer(onion.id, "FO", 1, 100, 1),
			windows = listOf(defaultSlot.copy(feeCents = 500)))
		val request = PlanRequest(listOf(ListItem(carrot.id, 1), ListItem(onion.id, 1)), 720, 2)
		fun plan(items: List<ListItem>) = DraftCartPlanner.plan(listOf(carrot, onion), listOf(shop, farm), request.copy(items = items))
		request.items.forEach { assertEquals("shop", plan(listOf(it)).carts.single().shopId) }
		assertEquals("farm", plan(request.items).carts.single().shopId)
		assertEquals(700L, plan(request.items).totalCents)
	}

	@Test
	fun `partial carts prioritize coverage under the cap and enforce stock windows and merchandise minimums`() {
		val farm = supplier("farm", Offer(carrot.id, "C", 2, 40, 3), minimum = 120)
		val shop = supplier("shop", Offer(onion.id, "O", 1, 10, 1))
		val late = supplier("late", Offer(carrot.id, "LC", 10, 1, 1), windows = listOf(defaultSlot.copy(endMinutes = 721)))
		val belowMinimum = supplier("small", Offer(onion.id, "SO", 10, 1, 1), minimum = 2)
		val request = PlanRequest(listOf(ListItem(carrot.id, 5), ListItem(onion.id, 2)), 720, 1, allowPartial = true)
		fun plan(r: PlanRequest) = DraftCartPlanner.plan(listOf(carrot, onion), listOf(farm, shop, late, belowMinimum), r)
		val capped = plan(request)
		assertEquals(listOf(ListItem(onion.id, 2)), capped.unmetItems)
		assertEquals(3, capped.carts.single().lines.single().packs)
		assertEquals(220L, capped.totalCents)
		val split = plan(request.copy(maxSuppliers = 2))
		assertEquals(listOf(ListItem(onion.id, 1)), split.unmetItems)
		assertEquals(330L, split.totalCents)
		val early = plan(request.copy(deadlineMinutes = 719))
		assertEquals(request.items, early.unmetItems)
		assertEquals(0L, early.totalCents)
	}

	private fun supplier(
		id: String,
		vararg offers: Offer,
		minimum: Int = 0,
		windows: List<DeliveryOption> = listOf(defaultSlot),
		directProducer: Boolean = false,
	) = Shop(
		id = id,
		name = id,
		area = "Test area",
		categoryId = "farm",
		minimumOrderCents = minimum,
		offers = offers.toList(),
		deliveryOptions = windows,
		directProducer = directProducer,
	)
}
