package com.farmlink.api

import jakarta.servlet.http.HttpServletRequest
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException

@Component
class RestaurantAccess(
	private val request: HttpServletRequest,
	private val jdbc: JdbcTemplate,
	@Value("\${farmlink.demo.restaurant-id:juniper-kitchen}") private val demoRestaurantId: String,
) {
	fun current(): String {
		val principal = request.userPrincipal
		if (principal != null) {
			return jdbc.queryForList(
				"SELECT restaurant_id FROM restaurant_memberships WHERE principal_name = ?", String::class.java, principal.name,
			).singleOrNull() ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "No restaurant assigned.")
		}
		// The shared fictional demo ends as soon as customer accounts are provisioned.
		val restaurant = jdbc.queryForList(
			"SELECT id FROM restaurants WHERE id = ? AND NOT EXISTS (SELECT 1 FROM restaurant_memberships)",
			String::class.java, demoRestaurantId,
		).singleOrNull()
		return restaurant ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to access restaurant lists.")
	}
}
