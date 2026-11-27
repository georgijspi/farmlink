-- Suppliers, restaurants, prices, stock and allergen assignments are fictional.
INSERT INTO ingredient_categories (id, name) VALUES
    ('produce', 'Fresh produce'),
    ('dairy-eggs', 'Dairy & eggs'),
    ('pantry', 'Dry goods & pantry');

INSERT INTO shop_categories (id, name) VALUES
    ('farm', 'Produce farm'),
    ('dairy', 'Dairy & eggs'),
    ('mill', 'Mill & dry goods'),
    ('wholesale', 'Food wholesaler');

-- FSAI reference index: https://www.fsai.ie/business-advice/labelling/labelling-allergens
INSERT INTO allergens (id, name) VALUES
    ('cereals-gluten', 'Cereals containing gluten'),
    ('crustaceans', 'Crustaceans'),
    ('eggs', 'Eggs'),
    ('fish', 'Fish'),
    ('peanuts', 'Peanuts'),
    ('soybeans', 'Soybeans'),
    ('milk', 'Milk'),
    ('nuts', 'Tree nuts'),
    ('celery', 'Celery'),
    ('mustard', 'Mustard'),
    ('sesame', 'Sesame seeds'),
    ('sulphites', 'Sulphur dioxide and sulphites'),
    ('lupin', 'Lupin'),
    ('molluscs', 'Molluscs');

INSERT INTO ingredients (id, name, variety, category_id, unit) VALUES
    ('carrots-organic', 'Carrots', 'Organic', 'produce', 'g'),
    ('carrots', 'Carrots', 'Standard', 'produce', 'g'),
    ('potatoes', 'Potatoes', 'Rooster', 'produce', 'g'),
    ('kale', 'Kale', 'Curly', 'produce', 'g'),
    ('celery', 'Celery', 'Green', 'produce', 'g'),
    ('milk', 'Milk', 'Whole', 'dairy-eggs', 'ml'),
    ('eggs', 'Eggs', 'Free-range', 'dairy-eggs', 'each'),
    ('butter', 'Butter', 'Unsalted', 'dairy-eggs', 'g'),
    ('flour', 'Plain flour', 'Wheat', 'pantry', 'g'),
    ('oats', 'Rolled oats', 'Wholegrain', 'pantry', 'g'),
    ('rapeseed-oil', 'Rapeseed oil', 'Cold pressed', 'pantry', 'ml');

INSERT INTO ingredient_allergens (ingredient_id, allergen_id) VALUES
    ('celery', 'celery'),
    ('milk', 'milk'),
    ('eggs', 'eggs'),
    ('butter', 'milk'),
    ('flour', 'cereals-gluten'),
    ('oats', 'cereals-gluten');

INSERT INTO shops (id, name, area, category_id, minimum_order_cents) VALUES
    ('mossfield', 'Mossfield Farm', 'North County Dublin', 'farm', 3200),
    ('cloverbank', 'Cloverbank Dairy', 'County Kildare', 'dairy', 2200),
    ('ballymore', 'Ballymore Mill', 'County Meath', 'mill', 800),
    ('dockside', 'Dockside Foods', 'Dublin Port', 'wholesale', 4200);

INSERT INTO offers (shop_id, ingredient_id, sku, pack_size, price_cents, stock_packs) VALUES
    ('mossfield', 'carrots-organic', 'MF-CAR-ORG-5', 5000, 830, 12),
    ('mossfield', 'carrots', 'MF-CAR-5', 5000, 640, 12),
    ('mossfield', 'potatoes', 'MF-POT-10', 10000, 950, 15),
    ('mossfield', 'kale', 'MF-KALE-25', 2500, 480, 8),
    ('mossfield', 'celery', 'MF-CEL-2', 2000, 560, 6),
    ('cloverbank', 'milk', 'CD-MILK-5', 5000, 680, 12),
    ('cloverbank', 'eggs', 'CD-EGG-24', 24, 720, 10),
    ('cloverbank', 'butter', 'CD-BUT-2', 2000, 1750, 6),
    ('ballymore', 'flour', 'BM-FLOUR-4', 4000, 520, 10),
    ('ballymore', 'oats', 'BM-OAT-3', 3000, 680, 8),
    ('ballymore', 'rapeseed-oil', 'BM-OIL-5', 5000, 1950, 5),
    ('dockside', 'carrots-organic', 'DF-CAR-ORG-4', 4000, 1380, 15),
    ('dockside', 'carrots', 'DF-CAR-5', 5000, 1090, 20),
    ('dockside', 'potatoes', 'DF-POT-6', 6000, 1070, 20),
    ('dockside', 'kale', 'DF-KALE-25', 2500, 780, 8),
    ('dockside', 'celery', 'DF-CEL-2', 2000, 790, 10),
    ('dockside', 'milk', 'DF-MILK-5', 5000, 840, 16),
    ('dockside', 'eggs', 'DF-EGG-30', 30, 1150, 8),
    ('dockside', 'butter', 'DF-BUT-1', 1000, 1120, 12),
    ('dockside', 'flour', 'DF-FLOUR-2', 2000, 550, 10),
    ('dockside', 'oats', 'DF-OAT-2', 2000, 690, 7),
    ('dockside', 'rapeseed-oil', 'DF-OIL-2', 2000, 1150, 8);

INSERT INTO delivery_options (shop_id, id, label, start_minutes, end_minutes, fee_cents) VALUES
    ('mossfield', 'farm-first', 'Early farm run', 450, 540, 850),
    ('mossfield', 'farm-standard', 'Standard farm run', 600, 690, 350),
    ('cloverbank', 'dairy-first', 'Early milk round', 420, 540, 625),
    ('cloverbank', 'dairy-standard', 'Standard milk round', 540, 630, 325),
    ('ballymore', 'mill-standard', 'Late morning', 630, 720, 250),
    ('dockside', 'wholesale-first', 'Priority delivery', 420, 540, 995),
    ('dockside', 'wholesale-standard', 'Morning delivery', 540, 630, 550);

INSERT INTO restaurants (id, name, area) VALUES
    ('juniper-kitchen', 'Juniper Kitchen', 'Dublin 8'),
    ('tide-table', 'Tide Table', 'Dún Laoghaire');

INSERT INTO shopping_lists (id, restaurant_id, name) VALUES
    ('weekly-prep', 'juniper-kitchen', 'Weekly prep'),
    ('weekend-brunch', 'tide-table', 'Weekend brunch');

INSERT INTO shopping_list_items (list_id, ingredient_id, quantity, position) VALUES
    ('weekly-prep', 'carrots-organic', 12000, 0),
    ('weekly-prep', 'potatoes', 18000, 1),
    ('weekly-prep', 'kale', 5000, 2),
    ('weekly-prep', 'milk', 10000, 3),
    ('weekly-prep', 'eggs', 48, 4),
    ('weekly-prep', 'flour', 6000, 5),
    ('weekend-brunch', 'milk', 12000, 0),
    ('weekend-brunch', 'eggs', 72, 1),
    ('weekend-brunch', 'butter', 3000, 2),
    ('weekend-brunch', 'oats', 5000, 3),
    ('weekend-brunch', 'flour', 4000, 4);
