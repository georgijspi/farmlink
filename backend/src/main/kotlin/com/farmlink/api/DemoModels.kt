package com.farmlink.api

import java.time.LocalDate
import com.fasterxml.jackson.annotation.JsonIgnore

data class DemoSnapshot(
	val categories: List<Category>,
	val shopCategories: List<Category>,
	val allergens: List<Allergen>,
	val ingredients: List<Ingredient>,
	val shops: List<Shop>,
	val restaurants: List<Restaurant>,
	val lists: List<ShoppingList>,
)

data class Category(val id: String, val name: String)

data class Allergen(val id: String, val name: String)

data class Ingredient(
	val id: String,
	val name: String,
	val variety: String,
	val categoryId: String,
	val unit: String,
	val allergenIds: List<String>,
)

data class Shop(
	val id: String,
	val name: String,
	val area: String,
	val categoryId: String,
	val minimumOrderCents: Int,
	val offers: List<Offer>,
	val deliveryOptions: List<DeliveryOption>,
	val directProducer: Boolean = false,
)

data class Offer(
	val ingredientId: String,
	val sku: String,
	val packSize: Int,
	val priceCents: Int,
	val stockPacks: Int,
)

data class DeliveryOption(
	val id: String,
	val label: String,
	val startMinutes: Int,
	val endMinutes: Int,
	val feeCents: Int,
)

data class Restaurant(val id: String, val name: String, val area: String)

data class ShoppingList(
	val id: String,
	val restaurantId: String,
	val name: String,
	val items: List<ListItem>,
	val deliveryDate: LocalDate? = null,
	val version: Long = 1,
)

data class ListItem(val ingredientId: String, val quantity: Int)

data class IngredientCreate(
	val name: String,
	val variety: String,
	val categoryId: String,
	val unit: String,
	val allergenIds: List<String>,
)

data class DeliveryUpdate(val minimumOrderCents: Int, val deliveryOptions: List<DeliveryOption>)

data class ListCreate(val name: String)

data class ShoppingListUpdate(val items: List<ListItem>, val version: Long? = null) {
	@get:JsonIgnore
	var dateProvided = false
		private set

	var deliveryDate: LocalDate? = null
		set(value) {
			field = value
			dateProvided = true
		}
}
