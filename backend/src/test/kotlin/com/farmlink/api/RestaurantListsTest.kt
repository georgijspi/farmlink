package com.farmlink.api

import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.core.io.ClassPathResource
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.SingleConnectionDataSource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.web.server.ResponseStatusException
import java.security.Principal
import java.sql.DriverManager
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

@EnabledIfEnvironmentVariable(named = "FARMLINK_TEST_DATABASE_URL", matches = ".+")
class RestaurantListsTest {
	@Test
	fun `restaurant identity scopes snapshots creates and updates`() {
		DriverManager.getConnection(System.getenv("FARMLINK_TEST_DATABASE_URL")).use { connection ->
			connection.autoCommit = false
			try {
				val schema = "lists_test_${UUID.randomUUID().toString().replace("-", "")}"
				val jdbc = JdbcTemplate(SingleConnectionDataSource(connection, true))
				jdbc.execute("CREATE SCHEMA $schema")
				jdbc.execute("SET LOCAL search_path TO $schema")
				val migrations = listOf("V1__catalog_and_shopping_lists", "V2__fictional_demo_market",
					"V3__unique_variety_names", "V4__direct_producer_shops", "V6__restaurant_list_dates_and_access")
				for (migration in migrations) {
					ResourceDatabasePopulator(ClassPathResource("db/migration/$migration.sql")).populate(connection)
				}
				val request = MockHttpServletRequest()
				request.addHeader("X-Restaurant-Id", "tide-table")
				val repository = DemoRepository(jdbc, RestaurantAccess(request, jdbc, "juniper-kitchen"))
				assertEquals(listOf("weekly-prep"), repository.snapshot().lists.map { it.id })
				jdbc.update("INSERT INTO restaurant_memberships VALUES ('alice','juniper-kitchen'),('bob','tide-table')")
				denied(HttpStatus.UNAUTHORIZED) { repository.snapshot() }
				request.userPrincipal = Principal { "unassigned" }
				denied(HttpStatus.FORBIDDEN) { repository.snapshot() }
				request.userPrincipal = Principal { "alice" }
				val created = repository.createList(ListCreate(" Lunch "))
				assertEquals("juniper-kitchen", created.restaurantId)
				assertEquals("Lunch", created.name)
				val items = listOf(ListItem("milk", 1250), ListItem("eggs", 6))
				val date = LocalDate.of(2030, 6, 5)
				repository.replaceListItems(created.id, ShoppingListUpdate(items, 1).apply { deliveryDate = date })
				denied(HttpStatus.CONFLICT) { repository.replaceListItems(created.id, ShoppingListUpdate(emptyList(), 1)) }
				// Legacy item-only saves preserve the date. Removal keeps the order of the remaining items.
				repository.replaceListItems(created.id, ShoppingListUpdate(listOf(ListItem("milk", 1750))))
				val reopened = repository.snapshot().lists.single { it.id == created.id }
				assertEquals(date, reopened.deliveryDate)
				assertEquals(listOf(ListItem("milk", 1750)), reopened.items)
				repository.replaceListItems(created.id, ShoppingListUpdate(emptyList(), reopened.version).apply { deliveryDate = null })
				assertEquals(null, repository.snapshot().lists.single { it.id == created.id }.deliveryDate)
				request.userPrincipal = Principal { "bob" }
				assertEquals(listOf("weekend-brunch"), repository.snapshot().lists.map { it.id })
				assertEquals(listOf("tide-table"), repository.snapshot().restaurants.map { it.id })
				denied(HttpStatus.NOT_FOUND) { repository.replaceListItems(created.id, ShoppingListUpdate(items)) }
				assertEquals("tide-table", repository.createList(ListCreate("Dinner")).restaurantId)
			} finally {
				connection.rollback()
			}
		}
	}

	private fun denied(status: HttpStatus, action: () -> Unit) {
		assertEquals(status, assertFailsWith<ResponseStatusException>(block = action).statusCode)
	}
}
