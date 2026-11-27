package com.farmlink.api.catalog

import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.jdbc.datasource.SingleConnectionDataSource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import java.math.BigDecimal
import java.sql.DriverManager
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals

@EnabledIfEnvironmentVariable(named = "FARMLINK_TEST_DATABASE_URL", matches = ".+")
class ProductCatalogAvailabilityTest {
	@Test
	fun `quote ranges keep later stock and paginate dated options`() {
		DriverManager.getConnection(System.getenv("FARMLINK_TEST_DATABASE_URL")).use { connection ->
			connection.autoCommit = false
			try {
				val schema = "catalog_test_${UUID.randomUUID().toString().replace("-", "")}"
				val dataSource = SingleConnectionDataSource(connection, true)
				val jdbc = JdbcTemplate(dataSource)
				jdbc.execute("CREATE SCHEMA $schema")
				jdbc.execute("SET LOCAL search_path TO $schema")
				ResourceDatabasePopulator(ClassPathResource("db/migration/V5__product_filter_catalog.sql")).populate(connection)

				val productId = jdbc.queryForObject(
					"INSERT INTO products (name, category, unit) VALUES ('Tomato', 'produce', 'KG') RETURNING id",
					UUID::class.java
				)!!
				val supplierId = jdbc.queryForObject(
					"INSERT INTO suppliers (name, type) VALUES ('Farm', 'FARM') RETURNING id", UUID::class.java
				)!!
				val offerId = jdbc.queryForObject(
					"""
					INSERT INTO supplier_offers (product_id, supplier_id, pack_size, pack_price, currency)
					VALUES (?, ?, 5, 10, 'EUR') RETURNING id
					""".trimIndent(), UUID::class.java, productId, supplierId
				)!!
				jdbc.update(
					"""
					INSERT INTO offer_availability (offer_id, available_on, available_packs)
					SELECT ?, CURRENT_DATE + days, packs FROM (VALUES (1, 1), (2, 0), (3, 4), (4, 9)) AS dates(days, packs)
					""".trimIndent(), offerId
				)

				val firstDate = jdbc.queryForObject("SELECT CURRENT_DATE + 1", LocalDate::class.java)!!
				val laterDate = firstDate.plusDays(2)
				val filters = ProductFilters(availableFrom = firstDate, availableTo = laterDate)
				val quote = QuoteItem(productId, availableOn = null, quantity = BigDecimal.TEN, allowSplit = true)
				val catalog = ProductCatalog(NamedParameterJdbcTemplate(dataSource))

				val options = catalog.findQuoteOptions(filters, quote)
				assertEquals(listOf(offerId, offerId), options.map { it.id })
				assertEquals(listOf(firstDate to 1, laterDate to 4), options.map { it.availableOn to it.availablePacks })
				assertEquals(listOf(options.last()), catalog.findQuoteOptions(filters.copy(limit = 1, offset = 1), quote))
				assertEquals(listOf(options.last()), catalog.findQuoteOptions(filters, quote.copy(allowSplit = false)))
				assertEquals(listOf(options.first()), catalog.findQuoteOptions(filters, quote.copy(availableOn = firstDate)))
				assertEquals(listOf(options.first()), catalog.findProducts(filters).single().offers)
			} finally {
				connection.rollback()
			}
		}
	}
}
