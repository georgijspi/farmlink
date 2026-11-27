package com.farmlink.api.catalog

import org.springframework.format.annotation.DateTimeFormat
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.ModelAttribute
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

@RestController
@RequestMapping("/api/products")
class ProductCatalogController(private val catalog: ProductCatalog) {
	@GetMapping
	fun products(@ModelAttribute filters: ProductFilters): List<ProductOptions> {
		filters.validate()
		return catalog.findProducts(filters)
	}

	@GetMapping("/{productId}/quote-options")
	fun quoteOptions(
		@PathVariable productId: UUID,
		@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) availableOn: LocalDate?,
		@RequestParam quantity: BigDecimal,
		@RequestParam(defaultValue = "true") allowSplit: Boolean,
		@ModelAttribute filters: ProductFilters
	): List<SupplierOffer> {
		filters.validate()
		checkFilter(quantity.signum() > 0, "quantity must be positive")
		checkFilter(availableOn != null || (filters.availableFrom != null && filters.availableTo != null),
			"Provide availableOn or both availableFrom and availableTo")
		return catalog.findQuoteOptions(filters, QuoteItem(productId, availableOn, quantity, allowSplit))
	}
}
