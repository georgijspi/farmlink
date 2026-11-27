CREATE TABLE IF NOT EXISTS products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    category text NOT NULL CHECK (category ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    unit text NOT NULL CHECK (unit IN ('KG', 'L', 'EACH')),
    allergen_information_complete boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS product_allergens (
    product_id uuid NOT NULL REFERENCES products (id),
    allergen text NOT NULL CHECK (allergen IN (
        'CELERY', 'CEREALS_CONTAINING_GLUTEN', 'CRUSTACEANS', 'EGGS', 'FISH',
        'LUPIN', 'MILK', 'MOLLUSCS', 'MUSTARD', 'PEANUTS', 'SESAME', 'SOYBEANS',
        'SULPHUR_DIOXIDE_AND_SULPHITES', 'TREE_NUTS'
    )),
    declaration text NOT NULL CHECK (declaration IN ('CONTAINS', 'MAY_CONTAIN')),
    PRIMARY KEY (product_id, allergen)
);

CREATE TABLE IF NOT EXISTS suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    type text NOT NULL CHECK (type IN ('FARM', 'RETAILER'))
);

CREATE TABLE IF NOT EXISTS supplier_offers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES products (id),
    supplier_id uuid NOT NULL REFERENCES suppliers (id),
    pack_size numeric(12, 3) NOT NULL CHECK (pack_size > 0),
    pack_price numeric(12, 2) NOT NULL CHECK (pack_price >= 0),
    currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE INDEX IF NOT EXISTS supplier_offers_product_id_idx ON supplier_offers (product_id);

CREATE TABLE IF NOT EXISTS offer_availability (
    offer_id uuid NOT NULL REFERENCES supplier_offers (id),
    available_on date NOT NULL,
    available_packs integer NOT NULL CHECK (available_packs >= 0),
    PRIMARY KEY (offer_id, available_on)
);
