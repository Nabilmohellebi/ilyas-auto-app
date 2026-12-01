-- Event promotion content is intentionally displayed on the public website.
-- Keep all other settings keys protected by the existing safe-settings allowlist.
ALTER POLICY "public read safe settings"
ON public.settings
USING (
  key = ANY (ARRAY[
    'shop_name'::text,
    'shop_phone'::text,
    'shop_whatsapp'::text,
    'shop_email'::text,
    'shop_address'::text,
    'shop_horaires'::text,
    'shop_maps_url'::text,
    'shop_maps_embed'::text,
    'shop_phones'::text,
    'brand_identity'::text,
    'hero_images'::text,
    'maintenance'::text,
    'trade_margin_percent'::text,
    'site_theme'::text,
    'event_campaigns'::text
  ])
  OR (SELECT private.hbr_admin_session_valid())
);
