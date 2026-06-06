-- Migrate catalog item type from enum to free-form text to support dynamic event areas.
ALTER TABLE "CatalogItem"
ALTER COLUMN "type" TYPE TEXT USING "type"::TEXT;

DROP TYPE IF EXISTS "CatalogType";
