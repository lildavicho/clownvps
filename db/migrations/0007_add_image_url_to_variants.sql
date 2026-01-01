-- 0007_add_image_url_to_variants.sql - Product variant image URL (Cloudinary)

alter table public.product_variants
  add column if not exists image_url text;

create index if not exists idx_product_variants_image
  on public.product_variants(image_url)
  where image_url is not null;

comment on column public.product_variants.image_url is 'URL de la imagen en Cloudinary';

