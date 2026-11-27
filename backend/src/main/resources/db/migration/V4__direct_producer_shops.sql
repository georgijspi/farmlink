ALTER TABLE shops ADD COLUMN direct_producer boolean NOT NULL DEFAULT false;

UPDATE shops SET direct_producer = true WHERE id IN ('mossfield', 'cloverbank', 'ballymore');
