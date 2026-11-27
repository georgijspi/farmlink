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

The current skeleton covers service startup and connectivity. Reusable shopping lists, supplier offers, and cart planning are the first product features to build.
