package com.farmlink.api

import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api")
class DemoController(private val repository: DemoRepository) {
	@GetMapping("/demo")
	fun demo(): DemoSnapshot = repository.snapshot()

	@PostMapping("/ingredients")
	fun createIngredient(@RequestBody request: IngredientCreate): DemoSnapshot {
		repository.createIngredient(request)
		return repository.snapshot()
	}

	@PutMapping("/shops/{shopId}/offers/{ingredientId}")
	fun saveOffer(
		@PathVariable shopId: String,
		@PathVariable ingredientId: String,
		@RequestBody offer: Offer,
	): DemoSnapshot {
		repository.upsertOffer(shopId, ingredientId, offer)
		return repository.snapshot()
	}

	@PutMapping("/shops/{shopId}/delivery")
	fun saveDelivery(
		@PathVariable shopId: String,
		@RequestBody update: DeliveryUpdate,
	): DemoSnapshot {
		repository.replaceDelivery(shopId, update)
		return repository.snapshot()
	}

	@PostMapping("/lists")
	@ResponseStatus(HttpStatus.CREATED)
	fun createList(@RequestBody request: ListCreate): ShoppingList = repository.createList(request)

	@PutMapping("/lists/{listId}")
	fun saveList(
		@PathVariable listId: String,
		@RequestBody update: ShoppingListUpdate,
	): DemoSnapshot {
		repository.replaceListItems(listId, update)
		return repository.snapshot()
	}
}
