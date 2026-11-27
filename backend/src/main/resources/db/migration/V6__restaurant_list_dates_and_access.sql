ALTER TABLE shopping_lists ADD COLUMN delivery_date date;
ALTER TABLE shopping_lists ADD COLUMN version bigint NOT NULL DEFAULT 1;
CREATE INDEX shopping_lists_restaurant_name_idx ON shopping_lists (restaurant_id, name);

CREATE TABLE restaurant_memberships (
    principal_name text PRIMARY KEY,
    restaurant_id text NOT NULL REFERENCES restaurants(id)
);
