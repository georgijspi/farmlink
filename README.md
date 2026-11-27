# FarmLink

FarmLink starts with one reusable restaurant shopping list. It compares the restaurant’s suppliers and drafts a cart for each selected supplier, aiming for the lowest total delivered cost. A plan accounts for pack sizes, stock, order minimums, delivery fees, and restaurant rules such as a delivery deadline or a cap on the number of suppliers.

Dunnes Stores Grocery inspired the reusable list experience. BrickLink’s Wanted List and Auto-Select inspired the split into supplier carts.

## Run locally

Install Docker with the Compose plugin, then run:

```sh
docker compose up --build --wait
```

Open <http://localhost:5173>. The starter screen calls <http://localhost:5173/api/health> through the Vite proxy. The API health check includes a PostgreSQL connection check. Only the web service publishes a port, bound to loopback.

Compose uses development defaults. To override the web port or database settings, copy `.env.example` to `.env` and edit it before the first startup. PostgreSQL uses a named volume and initializes the database and credentials when that volume is first created.

## Repository layout

- `backend/` contains the Kotlin API with Spring Boot, Java 21, JDBC, and the Gradle wrapper.
- `frontend/` contains the React and TypeScript starter with Vite and npm.
- `compose.yaml` builds the API and web containers and starts PostgreSQL 17.

After editing source files, rerun `docker compose up --build --wait`. To check the frontend build, run `docker compose run --rm --no-deps web npm run build`. To stop the stack while preserving the database, run `docker compose down`.

## Product filters

`GET /api/products` returns catalog products with their matching supplier offers. It reads the product, supplier, offer, and availability records in PostgreSQL. The backend creates the tables on startup. Populate them with supplier data to get results.

| Query parameter | Behaviour |
| --- | --- |
| `unit`, `currency`, `minUnitPrice`, `maxUnitPrice` | Filter on the price per `KG`, `L`, or `EACH` in the given currency. Price bounds are inclusive and require both unit and currency. |
| `excludeAllergens` | Repeat for each allergen to exclude, such as `excludeAllergens=MILK&excludeAllergens=PEANUTS`. Excludes products with incomplete allergen information or a matching `CONTAINS` or `MAY_CONTAIN` declaration. Valid codes are defined in `Allergen` in `ProductFilters.kt`. |
| `availableFrom`, `availableTo` | Filter for stock on at least one date in the inclusive `YYYY-MM-DD` range. Either bound can be supplied on its own. |
| `category` | Match a category slug such as `produce`. |
| `packSize` | Match the amount in one pack exactly. Requires `unit`. |
| `supplierId`, `supplierType` | Match a supplier UUID, a supplier type (`FARM` or `RETAILER`), or both. |
| `inStock` | When `true`, require stock today or on a future date. |
| `limit`, `offset` | Page by product. Defaults are 25 and 0, with a maximum limit of 100. |

Each offer includes its pack price, unit price, and the earliest date with stock that matches the filters. Availability is recorded in packs for the date the buyer can receive or collect the goods. Offers sharing a product ID must share the product's allergen declarations. Set `allergen_information_complete` only after all 14 categories have been reviewed.

`GET /api/products/{productId}/quote-options` applies the same filters and returns offers for the exact product. Supply `availableOn` (`YYYY-MM-DD`) and `quantity` (in the product's unit). Offers must have stock on that date. Partial stock can contribute across suppliers by default. Set `allowSplit=false` to require one offer to cover the full quantity. `limit` and `offset` page by offer for this endpoint.
