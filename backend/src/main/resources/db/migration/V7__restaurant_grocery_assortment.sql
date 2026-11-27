-- Fictional suppliers, pack prices and stock for the restaurant grocery catalog.
INSERT INTO ingredient_categories (id, name) VALUES
    ('fruit', 'Fruit'),
    ('herbs', 'Fresh herbs'),
    ('meat-poultry', 'Meat & poultry'),
    ('fish-seafood', 'Fish & seafood'),
    ('bakery', 'Bakery')
ON CONFLICT DO NOTHING;

INSERT INTO shop_categories (id, name) VALUES
    ('livestock', 'Livestock farm'),
    ('fishmonger', 'Fishmonger'),
    ('bakery', 'Bakery')
ON CONFLICT DO NOTHING;

INSERT INTO shops (id, name, area, category_id, minimum_order_cents, direct_producer) VALUES
    ('ashgrove', 'Ashgrove Family Farm', 'County Wicklow', 'livestock', 4500, true),
    ('harbour', 'Harbour Lane Fishmongers', 'Howth', 'fishmonger', 4000, false),
    ('stonebridge', 'Stonebridge Bakery', 'Dublin 7', 'bakery', 1500, true)
ON CONFLICT DO NOTHING;

INSERT INTO delivery_options (shop_id, id, label, start_minutes, end_minutes, fee_cents) VALUES
    ('ashgrove', 'morning', 'Morning farm run', 480, 630, 575),
    ('harbour', 'quayside', 'Early market run', 390, 510, 800),
    ('harbour', 'morning', 'Morning delivery', 570, 705, 495),
    ('stonebridge', 'first-bake', 'First bake', 360, 480, 425),
    ('stonebridge', 'morning', 'Bakery round', 480, 630, 295)
ON CONFLICT DO NOTHING;

-- Each row describes one exact variety. Packs use the ingredient base unit and prices are euro cents.
-- A NULL specialist means only the wholesaler lists that variety in this market.
CREATE TEMPORARY TABLE grocery_seed (
    id text PRIMARY KEY,
    name text NOT NULL,
    variety text NOT NULL,
    category_id text NOT NULL,
    unit text NOT NULL,
    specialist text,
    specialist_pack integer,
    specialist_price integer,
    specialist_stock integer,
    wholesale_pack integer NOT NULL,
    wholesale_price integer NOT NULL,
    wholesale_stock integer NOT NULL,
    allergens text[] NOT NULL
) ON COMMIT DROP;

INSERT INTO grocery_seed VALUES
    ('potatoes-baby', 'Potatoes', 'Baby salad', 'produce', 'g', 'mossfield', 5000, 755, 14, 2500, 475, 25, '{}'),
    ('onions-brown', 'Onions', 'Brown', 'produce', 'g', 'mossfield', 10000, 940, 18, 5000, 575, 25, '{}'),
    ('onions-red', 'Onions', 'Red', 'produce', 'g', 'mossfield', 5000, 745, 16, 2500, 485, 22, '{}'),
    ('shallots', 'Shallots', 'Banana', 'produce', 'g', 'mossfield', 2500, 790, 10, 1000, 375, 15, '{}'),
    ('leeks', 'Leeks', 'Trimmed', 'produce', 'g', 'mossfield', 3000, 720, 12, 2000, 565, 20, '{}'),
    ('parsnips', 'Parsnips', 'Washed', 'produce', 'g', 'mossfield', 5000, 780, 16, 2500, 435, 15, '{}'),
    ('beetroot', 'Beetroot', 'Red', 'produce', 'g', 'mossfield', 5000, 810, 9, 2000, 405, 17, '{}'),
    ('swedes', 'Swedes', 'Field-grown', 'produce', 'g', 'mossfield', 5000, 590, 12, 5000, 675, 17, '{}'),
    ('sweet-potatoes', 'Sweet potatoes', 'Orange', 'produce', 'g', NULL, NULL, NULL, NULL, 5000, 1150, 16, '{}'),
    ('mushrooms-chestnut', 'Mushrooms', 'Chestnut', 'produce', 'g', 'mossfield', 2000, 875, 11, 1000, 495, 17, '{}'),
    ('mushrooms-button', 'Mushrooms', 'White button', 'produce', 'g', 'mossfield', 2500, 815, 15, 1500, 550, 15, '{}'),
    ('courgettes', 'Courgettes', 'Green', 'produce', 'g', 'mossfield', 3000, 795, 8, 2000, 580, 17, '{}'),
    ('tomatoes-cherry', 'Tomatoes', 'Cherry', 'produce', 'g', 'mossfield', 2000, 795, 12, 1000, 465, 25, '{}'),
    ('tomatoes-vine', 'Tomatoes', 'Vine-ripened', 'produce', 'g', 'mossfield', 3000, 870, 15, 2500, 800, 18, '{}'),
    ('peppers-red', 'Peppers', 'Red bell', 'produce', 'g', 'mossfield', 2500, 835, 7, 1000, 395, 20, '{}'),
    ('cucumbers', 'Cucumbers', 'Glasshouse', 'produce', 'each', 'mossfield', 8, 725, 9, 6, 630, 15, '{}'),
    ('lettuce', 'Lettuce', 'Little gem', 'produce', 'each', 'mossfield', 12, 800, 8, 6, 490, 15, '{}'),
    ('broccoli', 'Broccoli', 'Calabrese', 'produce', 'g', 'mossfield', 4000, 910, 8, 2000, 515, 16, '{}'),
    ('cauliflower', 'Cauliflower', 'White', 'produce', 'each', 'mossfield', 6, 945, 12, 4, 730, 17, '{}'),
    ('cabbage-savoy', 'Cabbage', 'Savoy', 'produce', 'each', 'mossfield', 8, 1040, 9, 4, 595, 15, '{}'),
    ('cabbage-red', 'Cabbage', 'Red', 'produce', 'each', 'mossfield', 6, 850, 7, 4, 650, 10, '{}'),
    ('spinach', 'Spinach', 'Baby leaf', 'produce', 'g', 'mossfield', 1000, 780, 10, 500, 455, 16, '{}'),
    ('garlic', 'Garlic', 'Whole bulbs', 'produce', 'g', 'mossfield', 1000, 690, 11, 500, 390, 19, '{}'),
    ('scallions', 'Scallions', 'Spring onions', 'produce', 'g', 'mossfield', 1000, 410, 7, 500, 245, 18, '{}'),
    ('squash-butternut', 'Squash', 'Butternut', 'produce', 'g', 'mossfield', 5000, 970, 8, 3000, 670, 12, '{}'),

    ('apples-bramley', 'Apples', 'Bramley cooking', 'fruit', 'g', 'mossfield', 5000, 885, 9, 2500, 505, 16, '{}'),
    ('apples-gala', 'Apples', 'Gala', 'fruit', 'g', 'mossfield', 5000, 1050, 10, 2500, 595, 20, '{}'),
    ('pears', 'Pears', 'Conference', 'fruit', 'g', 'mossfield', 4000, 1040, 8, 2000, 610, 15, '{}'),
    ('strawberries', 'Strawberries', 'Fresh', 'fruit', 'g', 'mossfield', 2000, 1500, 8, 1000, 860, 10, '{}'),
    ('raspberries', 'Raspberries', 'Fresh', 'fruit', 'g', 'mossfield', 1000, 1350, 6, 500, 765, 12, '{}'),
    ('blueberries', 'Blueberries', 'Fresh', 'fruit', 'g', 'mossfield', 1000, 1090, 6, 500, 640, 13, '{}'),
    ('rhubarb', 'Rhubarb', 'Field-grown', 'fruit', 'g', 'mossfield', 2000, 835, 8, 1000, 490, 9, '{}'),
    ('lemons', 'Lemons', 'Unwaxed', 'fruit', 'g', NULL, NULL, NULL, NULL, 3000, 920, 24, '{}'),
    ('limes', 'Limes', 'Fresh', 'fruit', 'g', NULL, NULL, NULL, NULL, 1000, 530, 17, '{}'),
    ('oranges', 'Oranges', 'Juicing', 'fruit', 'g', NULL, NULL, NULL, NULL, 10000, 1690, 19, '{}'),
    ('bananas', 'Bananas', 'Cavendish', 'fruit', 'g', NULL, NULL, NULL, NULL, 5000, 820, 22, '{}'),
    ('avocados', 'Avocados', 'Hass', 'fruit', 'each', NULL, NULL, NULL, NULL, 12, 1650, 11, '{}'),

    ('parsley', 'Parsley', 'Flat leaf', 'herbs', 'g', 'mossfield', 250, 275, 12, 100, 150, 18, '{}'),
    ('thyme', 'Thyme', 'Fresh', 'herbs', 'g', 'mossfield', 100, 210, 10, 50, 125, 17, '{}'),
    ('basil', 'Basil', 'Sweet', 'herbs', 'g', 'mossfield', 250, 450, 8, 100, 220, 16, '{}'),
    ('rosemary', 'Rosemary', 'Fresh', 'herbs', 'g', 'mossfield', 200, 320, 7, 100, 195, 14, '{}'),
    ('mint', 'Mint', 'Spearmint', 'herbs', 'g', 'mossfield', 250, 325, 12, 100, 165, 20, '{}'),
    ('coriander', 'Coriander', 'Fresh leaf', 'herbs', 'g', 'mossfield', 250, 310, 10, 100, 165, 19, '{}'),
    ('chives', 'Chives', 'Fresh', 'herbs', 'g', 'mossfield', 100, 225, 8, 50, 135, 15, '{}'),
    ('dill', 'Dill', 'Fresh', 'herbs', 'g', 'mossfield', 100, 245, 9, 50, 140, 14, '{}'),

    ('milk-skimmed', 'Milk', 'Skimmed', 'dairy-eggs', 'ml', 'cloverbank', 5000, 640, 14, 2000, 285, 20, '{milk}'),
    ('cream', 'Cream', 'Double', 'dairy-eggs', 'ml', 'cloverbank', 2000, 945, 10, 1000, 520, 15, '{milk}'),
    ('yoghurt', 'Yoghurt', 'Natural', 'dairy-eggs', 'g', 'cloverbank', 2000, 685, 14, 1000, 395, 17, '{milk}'),
    ('cheddar', 'Cheddar', 'Mature', 'dairy-eggs', 'g', 'cloverbank', 2500, 2050, 11, 1000, 960, 22, '{milk}'),
    ('mozzarella', 'Mozzarella', 'Fresh', 'dairy-eggs', 'g', 'cloverbank', 1000, 925, 8, 500, 510, 12, '{milk}'),
    ('buttermilk', 'Buttermilk', 'Cultured', 'dairy-eggs', 'ml', 'cloverbank', 2000, 295, 12, 1000, 175, 20, '{milk}'),
    ('sour-cream', 'Sour cream', 'Cultured', 'dairy-eggs', 'g', 'cloverbank', 1000, 440, 10, 500, 255, 15, '{milk}'),
    ('butter-salted', 'Butter', 'Salted', 'dairy-eggs', 'g', 'cloverbank', 2000, 1760, 10, 1000, 995, 13, '{milk}'),

    ('sourdough', 'Sourdough', 'White wheat loaf', 'bakery', 'each', 'stonebridge', 4, 1500, 10, 2, 860, 15, '{cereals-gluten}'),
    ('soda-bread', 'Soda bread', 'Brown buttermilk loaf', 'bakery', 'each', 'stonebridge', 4, 1190, 12, 2, 670, 17, '{cereals-gluten,milk}'),
    ('brioche-buns', 'Brioche buns', 'Butter & egg', 'bakery', 'each', 'stonebridge', 24, 1670, 9, 12, 960, 13, '{cereals-gluten,milk,eggs}'),
    ('baguettes', 'Baguettes', 'Wheat', 'bakery', 'each', 'stonebridge', 10, 1180, 11, 5, 665, 16, '{cereals-gluten}'),
    ('baps', 'Baps', 'Sesame wheat rolls', 'bakery', 'each', 'stonebridge', 24, 1260, 10, 12, 735, 16, '{cereals-gluten,sesame}'),

    ('chicken-breast', 'Chicken breast', 'Skinless fillets', 'meat-poultry', 'g', 'ashgrove', 5000, 3490, 12, 2500, 1990, 17, '{}'),
    ('chicken-thighs', 'Chicken thighs', 'Boneless', 'meat-poultry', 'g', 'ashgrove', 5000, 2595, 10, 2500, 1480, 13, '{}'),
    ('beef-mince', 'Beef mince', 'Lean', 'meat-poultry', 'g', 'ashgrove', 3000, 2590, 9, 2000, 1930, 16, '{}'),
    ('beef-brisket', 'Beef brisket', 'Boneless', 'meat-poultry', 'g', 'ashgrove', 4000, 4050, 7, 2000, 2260, 12, '{}'),
    ('pork-shoulder', 'Pork shoulder', 'Boneless', 'meat-poultry', 'g', 'ashgrove', 4000, 2590, 9, 2000, 1490, 14, '{}'),
    ('pork-belly', 'Pork belly', 'Skin on', 'meat-poultry', 'g', 'ashgrove', 3000, 2250, 8, 2000, 1650, 10, '{}'),
    ('lamb-shoulder', 'Lamb shoulder', 'Bone in', 'meat-poultry', 'g', 'ashgrove', 3000, 3290, 8, 2000, 2450, 12, '{}'),

    ('cod', 'Cod', 'Skinless fillets', 'fish-seafood', 'g', 'harbour', 3000, 4550, 8, 1500, 2495, 12, '{fish}'),
    ('haddock', 'Haddock', 'Fresh fillets', 'fish-seafood', 'g', 'harbour', 2500, 3240, 7, 1000, 1450, 12, '{fish}'),
    ('hake', 'Hake', 'Fresh fillets', 'fish-seafood', 'g', 'harbour', 2000, 2750, 9, 1000, 1540, 13, '{fish}'),
    ('salmon', 'Salmon', 'Atlantic fillets', 'fish-seafood', 'g', 'harbour', 2000, 3790, 8, 1000, 2130, 14, '{fish}'),
    ('mussels', 'Mussels', 'Rope-grown', 'fish-seafood', 'g', 'harbour', 5000, 1840, 9, 2000, 850, 15, '{molluscs}'),
    ('prawns', 'Prawns', 'Raw peeled', 'fish-seafood', 'g', 'harbour', 1000, 1790, 8, 1000, 1890, 12, '{crustaceans}'),

    ('bread-flour', 'Bread flour', 'Strong white wheat', 'pantry', 'g', 'ballymore', 16000, 1895, 16, 5000, 705, 20, '{cereals-gluten}'),
    ('wholemeal-flour', 'Wholemeal flour', 'Stoneground wheat', 'pantry', 'g', 'ballymore', 10000, 1475, 10, 3000, 525, 15, '{cereals-gluten}'),
    ('pearl-barley', 'Pearl barley', 'Pearled', 'pantry', 'g', 'ballymore', 5000, 845, 10, 2000, 400, 16, '{cereals-gluten}'),
    ('basmati-rice', 'Basmati rice', 'Long grain', 'pantry', 'g', NULL, NULL, NULL, NULL, 5000, 1195, 23, '{}'),
    ('arborio-rice', 'Risotto rice', 'Arborio', 'pantry', 'g', NULL, NULL, NULL, NULL, 2000, 735, 16, '{}'),
    ('lentils-red', 'Lentils', 'Red split', 'pantry', 'g', NULL, NULL, NULL, NULL, 2500, 695, 22, '{}'),
    ('lentils-green', 'Lentils', 'Green whole', 'pantry', 'g', NULL, NULL, NULL, NULL, 2500, 785, 14, '{}'),
    ('chickpeas', 'Chickpeas', 'Dried', 'pantry', 'g', NULL, NULL, NULL, NULL, 2500, 660, 20, '{}'),
    ('pasta-penne', 'Pasta', 'Durum wheat penne', 'pantry', 'g', NULL, NULL, NULL, NULL, 3000, 670, 25, '{cereals-gluten}'),
    ('pasta-spaghetti', 'Pasta', 'Durum wheat spaghetti', 'pantry', 'g', NULL, NULL, NULL, NULL, 3000, 675, 24, '{cereals-gluten}'),
    ('passata', 'Passata', 'Sieved tomato', 'pantry', 'ml', NULL, NULL, NULL, NULL, 3000, 660, 19, '{}'),
    ('chopped-tomatoes', 'Tinned tomatoes', 'Chopped', 'pantry', 'g', NULL, NULL, NULL, NULL, 2500, 450, 21, '{}'),
    ('olive-oil', 'Olive oil', 'Extra virgin', 'pantry', 'ml', NULL, NULL, NULL, NULL, 5000, 4350, 18, '{}'),
    ('tahini', 'Tahini', 'Sesame paste', 'pantry', 'g', NULL, NULL, NULL, NULL, 1000, 810, 11, '{sesame}'),
    ('peanut-butter', 'Peanut butter', 'Smooth roasted', 'pantry', 'g', NULL, NULL, NULL, NULL, 1000, 595, 15, '{peanuts}'),
    ('almonds', 'Almonds', 'Flaked', 'pantry', 'g', NULL, NULL, NULL, NULL, 1000, 1340, 12, '{nuts}'),
    ('tofu', 'Tofu', 'Firm soya', 'pantry', 'g', NULL, NULL, NULL, NULL, 1000, 690, 14, '{soybeans}'),
    ('mustard-seeds', 'Mustard seeds', 'Yellow', 'pantry', 'g', NULL, NULL, NULL, NULL, 500, 335, 13, '{mustard}');

INSERT INTO ingredients (id, name, variety, category_id, unit)
SELECT id, name, variety, category_id, unit FROM grocery_seed
ON CONFLICT DO NOTHING;

-- Only attach demo offers and declarations to the exact seed identity. A shop may
-- already have created an identically named variety with its own unit or allergen data.
WITH seeded AS (
    SELECT seed.*
    FROM grocery_seed seed
    JOIN ingredients i USING (id, name, variety, category_id, unit)
)
INSERT INTO offers (shop_id, ingredient_id, sku, pack_size, price_cents, stock_packs)
SELECT offer.shop_id, seed.id, upper(offer.shop_id || '-' || seed.id),
       offer.pack_size, offer.price_cents, offer.stock_packs
FROM seeded seed
CROSS JOIN LATERAL (VALUES
    (seed.specialist, seed.specialist_pack, seed.specialist_price, seed.specialist_stock),
    ('dockside', seed.wholesale_pack, seed.wholesale_price, seed.wholesale_stock)
) AS offer(shop_id, pack_size, price_cents, stock_packs)
WHERE offer.shop_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO ingredient_allergens (ingredient_id, allergen_id)
SELECT seed.id, allergen.id
FROM grocery_seed seed
JOIN ingredients i USING (id, name, variety, category_id, unit)
CROSS JOIN LATERAL unnest(seed.allergens) AS allergen(id)
ON CONFLICT DO NOTHING;
