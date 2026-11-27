CREATE TABLE ingredient_categories (
    id text PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE shop_categories (
    id text PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE allergens (
    id text PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE ingredients (
    id text PRIMARY KEY,
    name text NOT NULL,
    variety text NOT NULL,
    category_id text NOT NULL REFERENCES ingredient_categories(id),
    unit text NOT NULL CHECK (unit IN ('g', 'ml', 'each')),
    UNIQUE (name, variety)
);

CREATE TABLE ingredient_allergens (
    ingredient_id text NOT NULL REFERENCES ingredients(id),
    allergen_id text NOT NULL REFERENCES allergens(id),
    PRIMARY KEY (ingredient_id, allergen_id)
);

CREATE TABLE shops (
    id text PRIMARY KEY,
    name text NOT NULL,
    area text NOT NULL,
    category_id text NOT NULL REFERENCES shop_categories(id),
    minimum_order_cents integer NOT NULL CHECK (minimum_order_cents BETWEEN 0 AND 1000000)
);

CREATE TABLE offers (
    shop_id text NOT NULL REFERENCES shops(id),
    ingredient_id text NOT NULL REFERENCES ingredients(id),
    sku text NOT NULL CHECK (length(trim(sku)) BETWEEN 1 AND 60),
    pack_size integer NOT NULL CHECK (pack_size BETWEEN 1 AND 1000000),
    price_cents integer NOT NULL CHECK (price_cents BETWEEN 1 AND 100000),
    stock_packs integer NOT NULL CHECK (stock_packs BETWEEN 0 AND 100),
    PRIMARY KEY (shop_id, ingredient_id),
    UNIQUE (shop_id, sku)
);

CREATE TABLE delivery_options (
    shop_id text NOT NULL REFERENCES shops(id),
    id text NOT NULL CHECK (length(trim(id)) BETWEEN 1 AND 60),
    label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
    start_minutes integer NOT NULL CHECK (start_minutes >= 0),
    end_minutes integer NOT NULL CHECK (end_minutes <= 1440 AND end_minutes > start_minutes),
    fee_cents integer NOT NULL CHECK (fee_cents BETWEEN 0 AND 100000),
    PRIMARY KEY (shop_id, id)
);

CREATE TABLE restaurants (
    id text PRIMARY KEY,
    name text NOT NULL,
    area text NOT NULL
);

CREATE TABLE shopping_lists (
    id text PRIMARY KEY,
    restaurant_id text NOT NULL REFERENCES restaurants(id),
    name text NOT NULL
);

CREATE TABLE shopping_list_items (
    list_id text NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
    ingredient_id text NOT NULL REFERENCES ingredients(id),
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
    position integer NOT NULL CHECK (position BETWEEN 0 AND 19),
    PRIMARY KEY (list_id, ingredient_id),
    UNIQUE (list_id, position)
);
