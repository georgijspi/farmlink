package com.farmlink.api.catalog

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Repository
import java.math.BigDecimal
import java.sql.ResultSet
import java.time.LocalDate
import java.util.UUID

data class SupplierOffer(
	val id: UUID,
	val supplierId: UUID,
	val supplierName: String,
	val supplierType: SupplierType,
	val packSize: BigDecimal,
	val packPrice: BigDecimal,
	val unitPrice: BigDecimal,
	val currency: String,
	val availableOn: LocalDate?,
	val availablePacks: Int?
)

data class ProductOptions(
	val id: UUID,
	val name: String,
	val category: String,
	val unit: ProductUnit,
	val offers: List<SupplierOffer>
)

data class QuoteItem(val productId: UUID, val availableOn: LocalDate?, val quantity: BigDecimal, val allowSplit: Boolean)

@Repository
class ProductCatalog(private val jdbc: NamedParameterJdbcTemplate) {
	fun findProducts(filters: ProductFilters): List<ProductOptions> {
		val (matchingOffers, params) = matchingOffers(filters)
		val matches = jdbc.query(
			"""
			WITH matching_offers AS ($matchingOffers), product_page AS (
			    SELECT product_id, product_name FROM matching_offers
			    GROUP BY product_id, product_name
			    ORDER BY product_name, product_id
			    LIMIT :limit OFFSET :offset
			)
			SELECT m.* FROM matching_offers m JOIN product_page USING (product_id)
			ORDER BY m.product_name, m.product_id, m.currency, m.unit_price, m.offer_id
			""".trimIndent(), params
		) { row, _ ->
			val product = ProductOptions(
				id = row.getObject("product_id", UUID::class.java),
				name = row.getString("product_name"),
				category = row.getString("category"),
				unit = ProductUnit.valueOf(row.getString("unit")),
				offers = emptyList()
			)
			product to row.toOffer()
		}
		return matches.groupBy({ it.first }, { it.second }).map { (product, offers) -> product.copy(offers = offers) }
	}

	fun findQuoteOptions(filters: ProductFilters, quote: QuoteItem): List<SupplierOffer> {
		val (matchingOffers, params) = matchingOffers(filters, quote)
		return jdbc.query(
			"""
			$matchingOffers
			ORDER BY currency, unit_price, offer_id, available_on
			LIMIT :limit OFFSET :offset
			""".trimIndent(), params
		) { row, _ -> row.toOffer() }
	}

	private fun matchingOffers(filters: ProductFilters, quote: QuoteItem? = null): Pair<String, MapSqlParameterSource> {
		val params = MapSqlParameterSource().addValue("limit", filters.limit).addValue("offset", filters.offset)
		val offerConditions = mutableListOf<String>()
		val availabilityConditions = mutableListOf("a.available_on >= CURRENT_DATE", "a.available_packs > 0")

		fun filter(value: Any?, parameter: String, condition: String, conditions: MutableList<String> = offerConditions) {
			if (value != null) {
				params.addValue(parameter, value)
				conditions.add(condition)
			}
		}

		filter(filters.unit?.name, "unit", "p.unit = :unit")
		filter(filters.currency, "currency", "o.currency = :currency")
		filter(filters.minUnitPrice, "minUnitPrice", "o.pack_price >= :minUnitPrice * o.pack_size")
		filter(filters.maxUnitPrice, "maxUnitPrice", "o.pack_price <= :maxUnitPrice * o.pack_size")
		filter(filters.category, "category", "p.category = :category")
		filter(filters.packSize, "packSize", "o.pack_size = :packSize")
		filter(filters.supplierId, "supplierId", "o.supplier_id = :supplierId")
		filter(filters.supplierType?.name, "supplierType", "s.type = :supplierType")
		if (filters.excludeAllergens.isNotEmpty()) {
			filter(filters.excludeAllergens.map { it.name }, "excludeAllergens", """
				p.allergen_information_complete AND NOT EXISTS (
				    SELECT 1 FROM product_allergens pa
				    WHERE pa.product_id = p.id AND pa.allergen IN (:excludeAllergens)
				)
			""".trimIndent())
		}

		filter(filters.availableFrom, "availableFrom", "a.available_on >= :availableFrom", availabilityConditions)
		filter(filters.availableTo, "availableTo", "a.available_on <= :availableTo", availabilityConditions)
		if (quote != null) {
			filter(quote.productId, "productId", "p.id = :productId")
			filter(quote.availableOn, "availableOn", "a.available_on = :availableOn", availabilityConditions)
			if (!quote.allowSplit) {
				filter(quote.quantity, "quantity", "a.available_packs * o.pack_size >= :quantity", availabilityConditions)
			}
		}
		if (quote != null || filters.inStock || filters.availableFrom != null || filters.availableTo != null) {
			offerConditions.add("availability.available_on IS NOT NULL")
		}
		val where = if (offerConditions.isEmpty()) "" else offerConditions.joinToString(" AND ", prefix = "WHERE ")
		val firstAvailability = if (quote == null) "ORDER BY a.available_on LIMIT 1" else ""
		val sql = """
			SELECT p.id AS product_id, p.name AS product_name, p.category, p.unit,
			       o.id AS offer_id, s.id AS supplier_id, s.name AS supplier_name, s.type AS supplier_type,
			       o.pack_size, o.pack_price, o.pack_price / o.pack_size AS unit_price, o.currency,
			       availability.available_on, availability.available_packs
			FROM supplier_offers o
			JOIN products p ON p.id = o.product_id
			JOIN suppliers s ON s.id = o.supplier_id
			LEFT JOIN LATERAL (
			    SELECT a.available_on, a.available_packs
			    FROM offer_availability a
			    WHERE a.offer_id = o.id AND ${availabilityConditions.joinToString(" AND ")}
			    $firstAvailability
			) availability ON true
			$where
		""".trimIndent()
		return sql to params
	}

	private fun ResultSet.toOffer() = SupplierOffer(
		id = getObject("offer_id", UUID::class.java),
		supplierId = getObject("supplier_id", UUID::class.java),
		supplierName = getString("supplier_name"),
		supplierType = SupplierType.valueOf(getString("supplier_type")),
		packSize = getBigDecimal("pack_size"),
		packPrice = getBigDecimal("pack_price"),
		unitPrice = getBigDecimal("unit_price"),
		currency = getString("currency"),
		availableOn = getObject("available_on", LocalDate::class.java),
		availablePacks = getObject("available_packs", Int::class.javaObjectType)
	)
}
