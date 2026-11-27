ALTER TABLE ingredients DROP CONSTRAINT ingredients_name_variety_key;

CREATE UNIQUE INDEX ingredients_name_variety_idx ON ingredients (lower(name), lower(variety));
