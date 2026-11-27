# FarmLink

FarmLink starts with one reusable restaurant shopping list. It compares the restaurant’s suppliers and drafts a cart for each selected supplier, aiming for the lowest total delivered cost. A plan accounts for pack sizes, stock, order minimums, delivery fees, and restaurant rules such as a delivery deadline or a cap on the number of suppliers.

Dunnes Stores Grocery inspired the reusable list experience. BrickLink’s Wanted List and Auto-Select inspired the split into supplier carts.

## Run locally

Install Docker with the Compose plugin, then run:

```sh
docker compose up --build --wait
```

Open the [FarmLink landing page](http://localhost:5173/) to shop by department, or go directly to the [ingredient market](http://localhost:5173/#ingredients). Only the web service publishes a port, bound to loopback. The API and PostgreSQL stay on the Compose network. Flyway creates and seeds the catalog on first startup.

Compose uses development defaults. To override the web port or database settings, copy `.env.example` to `.env` and edit it before the first startup. PostgreSQL uses a named volume and initializes the database and credentials when that volume is first created.

## Repository layout

- `backend/` contains the Kotlin API with Spring Boot, Java 21, JDBC, Flyway migrations, and the Gradle wrapper.
- `frontend/` contains the React and TypeScript demo with Vite and npm.
- `compose.yaml` builds the API and web containers and starts PostgreSQL 17.

After editing source files, rerun `docker compose up --build --wait`. To check the frontend build, run `docker compose run --rm --no-deps web npm run build`. To stop the stack while preserving the database, run `docker compose down`.

## Demo walkthrough

[Watch or download the captioned FarmLink demo (MP4, 1:42)](https://github.com/georgijspi/farmlink/raw/refs/heads/main/demo/farmlink.mp4).

The [recording script](DEMO-SCRIPT.md) includes a 1 minute 45 second voiceover and screen cues.

1. Open **Order planner** with Juniper Kitchen’s **Weekly prep** list. At **12:00** and **3 suppliers**, the demo finds three carts for **€101.15**, including delivery. Dockside Foods is the cheapest single-supplier option at **€150.90**.
2. Choose **Balanced** with the default **20%** maximum extra spend. Two carts cost **€118.80**, or **€17.65** extra to receive one fewer delivery. **Fewest deliveries** gives one Dockside delivery for **€150.90**. Select **Keep Mossfield Farm** to retain the farm and let Dockside fill the gaps.
3. Review the draft carts for pack counts, shop totals, and selected windows. Quantities above the requested amount are listed below the carts.
4. Switch back to **Lowest delivered cost** and **Any supplier**, then move **Delivery by** to **10:30** to see the earlier delivery options. **Direct producers only** cannot cover the same deadline because the mill’s window ends at noon.
5. Open **Suppliers** to adjust a pack price, stock count, order minimum, or delivery window. Return to the planner and compare the same list again. You can also create a catalog variety, assign its allergen categories, and list it as a supplier SKU.
6. From the active list choose **Browse ingredients**, or open **Ingredients** from the header. Search for a variety or browse a department, compare pack prices and add ingredients. Return to the planner and choose **Save list** to reuse the edited list. Saved lists and supplier edits persist in PostgreSQL.

Shop, restaurant, inventory, prices, and allergen assignments are fictional. The [Food Safety Authority of Ireland’s 14 allergen categories](https://www.fsai.ie/business-advice/labelling/labelling-allergens) are the source for the index. One shared next delivery day keeps the demo date-independent. Plans are draft carts and the configured demo restaurant can reopen its own lists.

## Data model

| Data | Shape |
| --- | --- |
| Catalog | A named ingredient variety belongs to a category and uses grams, millilitres, or individual units. A variety can reference multiple allergen categories. Standard and organic carrots are distinct varieties. |
| Suppliers | Each shop has a category, a direct-producer designation, a minimum order subtotal, and delivery windows with fees. A shop can list one offer per catalog variety with its own SKU, whole-pack size, price, and available pack count. |
| Restaurant lists | A restaurant owns named reusable lists. Each list item references a catalog variety and requested quantity in base units. |
| Draft plan | A request supplies the list items, delivery deadline, supplier cap, and optional buying objective or sourcing rule. The planner returns whole-pack lines grouped by shop, a delivery option per shop, and the total in integer euro cents. It also reports the best eligible single-shop total when one can fill the entire list. |

## How cart planning works

- **BrickLink Easy Buy and Auto-select** build separate carts from a Wanted List by comparing prices and estimated shipping. Their published estimate uses historical shipping costs between buyer and seller countries. FarmLink uses the fee for the actual supplier-entered delivery window and includes whole packs and order minimums in the draft. [BrickLink Easy Buy](https://www.bricklink.com/help.asp?helpID=2457) · [BrickLink Wanted Lists](https://www.bricklink.com/help.asp?helpID=2445)
- **Cardmarket Shopping Wizard** lets buyers choose between price and shipments and narrow the seller pool. Cardmarket documents a partial search of its offers. FarmLink exposes both objectives and keeps the deadline and supplier limit as constraints. [Cardmarket Shopping Wizard](https://help.cardmarket.com/en/ShoppingWizard)
- **TCGplayer** allows buyers to preserve current sellers and exact product attributes. FarmLink can keep a named producer while other suppliers fill gaps, and it matches exact catalog varieties, including organic. [TCGplayer Cart Optimizer](https://help.tcgplayer.com/hc/en-us/articles/201769673-How-does-the-Cart-Optimizer-work)

The marketplaces document the buying workflow. FarmLink implements its own bounded exact search for the demo catalog:

1. Select eligible suppliers by sourcing rule and delivery-window end. For each eligible supplier, keep the cheapest eligible window.
2. Enumerate integer pack allocations across those shops, respecting available stock and allowing a requested ingredient to be split. An active shop contributes one delivery fee and must meet its minimum order on goods. Report quantities above demand as extras.
3. Prune branches that lack enough remaining stock, exceed the supplier cap, or have a lower bound on total cost above the best plan found. For fewest deliveries, search from the smallest supplier count upward and minimize cost within the first feasible count. A producer pin requires at least one pack from the selected producer.
4. If the search runs out of states, report the search limit and let the user narrow the request. An infeasible request gives a reason and an adjustment to try.

Published multi-shop research describes exact integer programming and faster heuristics for larger assortments. A larger deployment could use integer pack counts and binary shop/window selections in a solver that reports whether an answer is feasible or proven optimal. The demo uses a shared delivery day and a shop-level producer designation. Real direct-from-farm sourcing will need offer-level grower provenance, dated route windows, and an order cutoff distinct from arrival time. [Multi-shop optimization research](https://reference-global.com/article/10.1515/amcs-2016-0028?tab=abstract) · [Open Food Network order cycles](https://guide.openfoodnetwork.org/basic-features/shopfront/order-cycle)

## Restaurant shopping lists

The demo opens the shared fictional Juniper Kitchen restaurant. Set `FARMLINK_DEMO_RESTAURANT_ID=tide-table` to run the demo for Tide Table, or use an empty value to require authentication. In a deployment with accounts, the servlet authentication provider must supply a verified principal. Provision its name and the existing restaurant ID in `restaurant_memberships`. Once a membership exists, anonymous requests cannot access the demo restaurant. The project currently has no sign-in provider.

The planner can create a named list, reopen it, change quantities, remove ingredients and save a delivery date. The date labels the requested day. The demo planner continues to evaluate its shared daily delivery windows. List changes and the date save together. A stale editor receives HTTP 409 and can reload the current version. Existing item-only API requests preserve the stored date.

## Product filters

`GET /api/products` returns catalog products with their matching supplier offers. It reads the product, supplier, offer, and availability records in PostgreSQL. Flyway creates these tables on startup. This API reads its own dated availability records. The demo fixture above is available through `/api/demo`.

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

`GET /api/products/{productId}/quote-options` applies the same filters and returns offers for the exact product. Supply `quantity` in the product's unit and either `availableOn` for one day or both `availableFrom` and `availableTo` for an inclusive range. Use `YYYY-MM-DD` for all dates. If `availableOn` and range bounds are supplied together, the exact date must also satisfy the bounds.

The quote response has one row per eligible offer and date. The same offer ID can appear on multiple dates, each with its own `availablePacks`. Use `(id, availableOn)` to identify a dated option. `limit` and `offset` page through those rows in currency, unit price, offer ID, and date order. Partial stock can contribute across suppliers by default. Set `allowSplit=false` to require enough stock on an individual offer date to cover the full quantity.

The demo planner at `POST /api/plans` still plans for one shared delivery day using the stock counts and delivery windows from `/api/demo`. Planning across calendar dates requires dated stock and delivery windows tied to the demo's ingredient and shop IDs.

Set `FARMLINK_TEST_DATABASE_URL` to a JDBC URL for a development PostgreSQL database and run Gradle `test --rerun-tasks` from `backend/` to exercise the quote availability regression. The test user needs permission to create a schema, which the test rolls back on completion.
