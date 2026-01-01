ALTER TABLE product_variants
ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE INDEX idx_product_variants_image ON product_variants(image_url) WHERE image_url IS NOT NULL;

COMMENT ON COLUMN product_variants.image_url IS 'URL de la imagen en Cloudinary';

