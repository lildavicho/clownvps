-- Migration: Add image_url column to product_variants
-- Run this in your Neon PostgreSQL console

ALTER TABLE product_variants 
ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Add index for products with images
CREATE INDEX IF NOT EXISTS idx_product_variants_image 
ON product_variants(image_url) WHERE image_url IS NOT NULL;

-- Also add brand, model, flavor, nicotine, puffs to attributes if not using JSONB
COMMENT ON COLUMN product_variants.image_url IS 'Cloudinary URL for product image';
