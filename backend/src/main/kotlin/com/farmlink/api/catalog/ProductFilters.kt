package com.farmlink.api.catalog

import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

enum class ProductUnit { KG, L, EACH }

enum class SupplierType { FARM, RETAILER }

enum class Allergen {
	CELERY, CEREALS_CONTAINING_GLUTEN, CRUSTACEANS, EGGS, FISH, LUPIN, MILK,
	MOLLUSCS, MUSTARD, PEANUTS, SESAME, SOYBEANS, SULPHUR_DIOXIDE_AND_SULPHITES, TREE_NUTS
}

data class ProductFilters(
	val unit: ProductUnit? = null,
	val currency: String? = null,
	val minUnitPrice: BigDecimal? = null,
	val maxUnitPrice: BigDecimal? = null,
	val excludeAllergens: Set<Allergen> = emptySet(),
	@param:DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
	val availableFrom: LocalDate? = null,
	@param:DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
	val availableTo: LocalDate? = null,
	val category: String? = null,
	val packSize: BigDecimal? = null,
	val supplierId: UUID? = null,
	val supplierType: SupplierType? = null,
	val inStock: Boolean = false,
	val limit: Int = 25,
	val offset: Int = 0
) {
	fun validate() {
		checkFilter(currency == null || currency.matches(Regex("[A-Z]{3}")), "Use a three-letter currency code")
		checkFilter(minUnitPrice == null || minUnitPrice.signum() >= 0, "minUnitPrice must be non-negative")
		checkFilter(maxUnitPrice == null || maxUnitPrice.signum() >= 0, "maxUnitPrice must be non-negative")
		checkFilter(minUnitPrice == null || maxUnitPrice == null || minUnitPrice <= maxUnitPrice,
			"minUnitPrice must be at most maxUnitPrice")
		checkFilter((minUnitPrice == null && maxUnitPrice == null) || (unit != null && currency != null),
			"Price filters require unit and currency")
		checkFilter(packSize == null || (packSize.signum() > 0 && unit != null),
			"packSize must be positive and requires unit")
		checkFilter(availableFrom == null || availableTo == null || availableFrom <= availableTo,
			"availableFrom must be on or before availableTo")
		checkFilter(limit in 1..100, "limit must be between 1 and 100")
		checkFilter(offset >= 0, "offset must be non-negative")
	}
}

internal fun checkFilter(valid: Boolean, reason: String) {
	if (!valid) throw ResponseStatusException(HttpStatus.BAD_REQUEST, reason)
}
