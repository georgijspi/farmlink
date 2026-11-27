package com.farmlink.api

import java.util.UUID
import java.time.LocalDate
import org.springframework.dao.DuplicateKeyException
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Repository
class DemoRepository(private val jdbc: JdbcTemplate, private val access: RestaurantAccess) {
	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	fun snapshot(): DemoSnapshot {
		val categories = jdbc.query(
			"SELECT id, name FROM ingredient_categories ORDER BY name",
		) { row, _ -> Category(row.getString("id"), row.getString("name")) }
		val shopCategories = jdbc.query(
			"SELECT id, name FROM shop_categories ORDER BY name",
		) { row, _ -> Category(row.getString("id"), row.getString("name")) }
		val allergens = jdbc.query(
			"SELECT id, name FROM allergens ORDER BY name",
		) { row, _ -> Allergen(row.getString("id"), row.getString("name")) }
		val restaurantId = access.current()
		val restaurants = jdbc.query(
			"SELECT id, name, area FROM restaurants WHERE id = ?",
			{ row, _ -> Restaurant(row.getString("id"), row.getString("name"), row.getString("area")) }, restaurantId,
		)

		return DemoSnapshot(categories, shopCategories, allergens, findIngredients(), findShops(), restaurants, findLists(restaurantId))
	}

	private fun findIngredients(): List<Ingredient> {
		val allergens = jdbc.query(
			"SELECT ingredient_id, allergen_id FROM ingredient_allergens ORDER BY allergen_id",
		) { row, _ -> row.getString("ingredient_id") to row.getString("allergen_id") }
			.groupBy({ it.first }, { it.second })

		return jdbc.query(
			"SELECT id, name, variety, category_id, unit FROM ingredients ORDER BY name, variety",
		) { row, _ ->
			val id = row.getString("id")
			Ingredient(
				id,
				row.getString("name"),
				row.getString("variety"),
				row.getString("category_id"),
				row.getString("unit"),
				allergens[id].orEmpty(),
			)
		}
	}

	private fun findShops(): List<Shop> {
		val offers = jdbc.query(
			"""
			SELECT o.shop_id, o.ingredient_id, o.sku, o.pack_size, o.price_cents, o.stock_packs
			FROM offers o JOIN ingredients i ON o.ingredient_id = i.id
			ORDER BY i.name, i.variety
			""".trimIndent(),
		) { row, _ ->
			row.getString("shop_id") to Offer(
				row.getString("ingredient_id"),
				row.getString("sku"),
				row.getInt("pack_size"),
				row.getInt("price_cents"),
				row.getInt("stock_packs"),
			)
		}.groupBy({ it.first }, { it.second })

		val windows = jdbc.query(
			"SELECT shop_id, id, label, start_minutes, end_minutes, fee_cents FROM delivery_options ORDER BY start_minutes, id",
		) { row, _ ->
			row.getString("shop_id") to DeliveryOption(
				row.getString("id"),
				row.getString("label"),
				row.getInt("start_minutes"),
				row.getInt("end_minutes"),
				row.getInt("fee_cents"),
			)
		}.groupBy({ it.first }, { it.second })

		return jdbc.query(
			"SELECT id, name, area, category_id, minimum_order_cents, direct_producer FROM shops ORDER BY name",
		) { row, _ ->
			val id = row.getString("id")
			Shop(
				id,
				row.getString("name"),
				row.getString("area"),
				row.getString("category_id"),
				row.getInt("minimum_order_cents"),
				offers[id].orEmpty(),
				windows[id].orEmpty(),
				row.getBoolean("direct_producer"),
			)
		}
	}

	private fun findLists(restaurantId: String): List<ShoppingList> {
		val items = jdbc.query(
			"""
			SELECT i.list_id, i.ingredient_id, i.quantity
			FROM shopping_list_items i JOIN shopping_lists l ON l.id = i.list_id
			WHERE l.restaurant_id = ? ORDER BY i.position
			""".trimIndent(),
			{ row, _ -> row.getString("list_id") to ListItem(row.getString("ingredient_id"), row.getInt("quantity")) },
			restaurantId,
		).groupBy({ it.first }, { it.second })

		return jdbc.query(
			"SELECT id, restaurant_id, name, delivery_date, version FROM shopping_lists WHERE restaurant_id = ? ORDER BY name, id",
			{ row, _ ->
				val id = row.getString("id")
				ShoppingList(id, restaurantId, row.getString("name"), items[id].orEmpty(),
					row.getObject("delivery_date", LocalDate::class.java), row.getLong("version"))
			}, restaurantId,
		)
	}

	@Transactional
	fun createIngredient(request: IngredientCreate) {
		val name = request.name.trim()
		val variety = request.variety.trim()
		badRequestUnless(name.length in 1..80 && !name.contains('\u0000'), "Ingredient name must be 1–80 characters.")
		badRequestUnless(variety.length in 1..60 && !variety.contains('\u0000'), "Variety must be 1–60 characters.")
		badRequestUnless(request.unit in setOf("g", "ml", "each"), "Choose grams, millilitres, or each as the base unit.")
		val categories = jdbc.queryForList("SELECT id FROM ingredient_categories", String::class.java).toSet()
		badRequestUnless(request.categoryId in categories, "Choose an existing ingredient category.")
		val allergens = jdbc.queryForList("SELECT id FROM allergens", String::class.java).toSet()
		val declaredAllergens = request.allergenIds.toSet()
		badRequestUnless(declaredAllergens.size == request.allergenIds.size && allergens.containsAll(declaredAllergens),
			"Choose distinct allergens from the allergen index.")

		val id = UUID.randomUUID().toString()
		try {
			jdbc.update(
				"INSERT INTO ingredients (id, name, variety, category_id, unit) VALUES (?, ?, ?, ?, ?)",
				id, name, variety, request.categoryId, request.unit,
			)
		} catch (exception: DuplicateKeyException) {
			throw ResponseStatusException(HttpStatus.CONFLICT, "This ingredient variety already exists.", exception)
		}
		for (allergen in declaredAllergens) {
			jdbc.update("INSERT INTO ingredient_allergens (ingredient_id, allergen_id) VALUES (?, ?)", id, allergen)
		}
	}

	@Transactional
	fun upsertOffer(shopId: String, ingredientId: String, offer: Offer) {
		val sku = offer.sku.trim()
		badRequestUnless(offer.ingredientId == ingredientId, "The offer ingredient does not match the requested ingredient.")
		badRequestUnless(sku.length in 1..60, "SKU must be 1–60 characters.")
		badRequestUnless(offer.packSize in 1..1_000_000, "Pack size must be 1–1,000,000 base units.")
		badRequestUnless(offer.priceCents in 1..100_000, "Pack price must be 1–100,000 cents.")
		badRequestUnless(offer.stockPacks in 0..100, "Stock must be 0–100 packs.")
		findId("SELECT id FROM shops WHERE id = ?", shopId, "Shop not found.")
		findId("SELECT id FROM ingredients WHERE id = ?", ingredientId, "Ingredient not found.")

		try {
			jdbc.update(
				"""
				INSERT INTO offers (shop_id, ingredient_id, sku, pack_size, price_cents, stock_packs)
				VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (shop_id, ingredient_id) DO UPDATE SET
					sku = EXCLUDED.sku,
					pack_size = EXCLUDED.pack_size,
					price_cents = EXCLUDED.price_cents,
					stock_packs = EXCLUDED.stock_packs
				""".trimIndent(),
				shopId, ingredientId, sku, offer.packSize, offer.priceCents, offer.stockPacks,
			)
		} catch (exception: DuplicateKeyException) {
			throw ResponseStatusException(HttpStatus.CONFLICT, "That SKU is already used in this shop.", exception)
		}
	}

	@Transactional
	fun replaceDelivery(shopId: String, update: DeliveryUpdate) {
		badRequestUnless(update.minimumOrderCents in 0..1_000_000, "Minimum order must be 0–1,000,000 cents.")
		badRequestUnless(update.deliveryOptions.size <= 12, "A shop can have up to 12 delivery windows.")

		val windows = update.deliveryOptions.map { it.copy(id = it.id.trim(), label = it.label.trim()) }
		badRequestUnless(windows.map { it.id }.toSet().size == windows.size, "Delivery window IDs must be unique.")
		for (window in windows) {
			badRequestUnless(window.id.length in 1..60, "Delivery window ID must be 1–60 characters.")
			badRequestUnless(window.label.length in 1..80, "Delivery window label must be 1–80 characters.")
			badRequestUnless(
				window.startMinutes >= 0 && window.endMinutes in 1..1440 && window.startMinutes < window.endMinutes,
				"Delivery windows must start before they end within the same day.",
			)
			badRequestUnless(window.feeCents in 0..100_000, "Delivery fee must be 0–100,000 cents.")
		}

		val updated = jdbc.update("UPDATE shops SET minimum_order_cents = ? WHERE id = ?", update.minimumOrderCents, shopId)
		if (updated == 0) {
			throw ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found.")
		}
		jdbc.update("DELETE FROM delivery_options WHERE shop_id = ?", shopId)
		for (window in windows) {
			jdbc.update(
				"INSERT INTO delivery_options (shop_id, id, label, start_minutes, end_minutes, fee_cents) VALUES (?, ?, ?, ?, ?, ?)",
				shopId, window.id, window.label, window.startMinutes, window.endMinutes, window.feeCents,
			)
		}
	}

	@Transactional
	fun createList(request: ListCreate): ShoppingList {
		val restaurantId = access.current()
		val name = request.name.trim()
		badRequestUnless(name.length in 1..120 && !name.contains('\u0000'), "List name must be 1 to 120 characters.")
		val id = UUID.randomUUID().toString()
		jdbc.update("INSERT INTO shopping_lists (id, restaurant_id, name) VALUES (?, ?, ?)", id, restaurantId, name)
		return ShoppingList(id, restaurantId, name, emptyList())
	}

	@Transactional
	fun replaceListItems(listId: String, update: ShoppingListUpdate) {
		val restaurantId = access.current()
		val version = jdbc.queryForList(
			"SELECT version FROM shopping_lists WHERE id = ? AND restaurant_id = ? FOR UPDATE",
			Long::class.java, listId, restaurantId,
		).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Shopping list not found.")
		if (update.version != null && update.version != version) {
			throw ResponseStatusException(HttpStatus.CONFLICT, "This list has changed. Reload before saving.")
		}
		val items = update.items
		badRequestUnless(items.size <= 20, "A shopping list can have up to 20 ingredients.")
		badRequestUnless(items.map { it.ingredientId }.toSet().size == items.size, "Each ingredient can appear once in a list.")
		badRequestUnless(items.all { it.quantity in 1..1_000_000 }, "Quantities must be 1–1,000,000 base units.")

		val ingredients = jdbc.queryForList("SELECT id FROM ingredients", String::class.java).toSet()
		badRequestUnless(items.all { it.ingredientId in ingredients }, "Every list item must reference a catalog ingredient.")

		if (update.dateProvided) {
			jdbc.update("UPDATE shopping_lists SET delivery_date = ? WHERE id = ?", update.deliveryDate, listId)
		}
		jdbc.update("UPDATE shopping_lists SET version = version + 1 WHERE id = ?", listId)
		jdbc.update("DELETE FROM shopping_list_items WHERE list_id = ?", listId)
		items.forEachIndexed { index, item ->
			jdbc.update(
				"INSERT INTO shopping_list_items (list_id, ingredient_id, quantity, position) VALUES (?, ?, ?, ?)",
				listId, item.ingredientId, item.quantity, index,
			)
		}
	}

	private fun findId(query: String, id: String, message: String) {
		if (jdbc.queryForList(query, String::class.java, id).isEmpty()) {
			throw ResponseStatusException(HttpStatus.NOT_FOUND, message)
		}
	}

	private fun badRequestUnless(condition: Boolean, message: String) {
		if (!condition) {
			throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)
		}
	}
}
