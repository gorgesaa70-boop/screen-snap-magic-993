-- فاليو عقار — إصدار 76: خلفية إعلانات الرئيسية (لون أو صورة). إضافة بس، ينفع يتشغل تاني. بعد 75.
--   20261214100000_home-ads-background.sql

begin;
-- Home page ads background (release 76): each ad can have its own background — the default dark one, a solid colour, or a photo.
-- * bg_color: a #rrggbb colour. bg_image: a media-bucket signed URL. With both empty the ad keeps the default dark background.
-- Additive only; re-runnable.

alter table public.home_ads add column if not exists bg_color text;
alter table public.home_ads add column if not exists bg_image text;
alter table public.home_ads drop constraint if exists home_ads_bg_color;
alter table public.home_ads add constraint home_ads_bg_color check (bg_color is null or bg_color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.home_ads drop constraint if exists home_ads_bg_image;
alter table public.home_ads add constraint home_ads_bg_image check (bg_image is null or char_length(bg_image) <= 2000);

commit;
