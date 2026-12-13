-- فاليو عقار — إصدار 75: إعلانات الصفحة الرئيسية. إضافة بس، ينفع يتشغل تاني. بعد 74 (مستقل عنه).
--   20261213200000_home-ads.sql

begin;
-- Home page ads (release 75): the animated ad block under the home search box.
-- * Written by admins (or staff with the «home_ads» permission) from «إعلانات الرئيسية».
-- * Visitors only read ads that are switched on and inside their dates; with none, the block is not shown.
-- * Several live ads rotate in sort_order. Photos are media-bucket signed URLs (like every other photo on the site).
-- Additive only; re-runnable.

create table if not exists public.home_ads (
  id uuid primary key default gen_random_uuid(),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  logo_url text check (logo_url is null or char_length(logo_url) <= 2000),
  title_ar text not null check (char_length(btrim(title_ar)) between 2 and 120),
  title_en text check (title_en is null or char_length(title_en) <= 120),
  highlight_ar text check (highlight_ar is null or char_length(highlight_ar) <= 40),
  highlight_en text check (highlight_en is null or char_length(highlight_en) <= 40),
  body_ar text check (body_ar is null or char_length(body_ar) <= 400),
  body_en text check (body_en is null or char_length(body_en) <= 400),
  card_lines_ar text[] not null default '{}' check (cardinality(card_lines_ar) <= 3),
  card_lines_en text[] not null default '{}' check (cardinality(card_lines_en) <= 3),
  link_url text check (link_url is null or link_url ~ '^(https://|/)\S*$'),
  main_image text check (main_image is null or char_length(main_image) <= 2000),
  side_images text[] not null default '{}' check (cardinality(side_images) <= 4),
  strip_images text[] not null default '{}' check (cardinality(strip_images) <= 5),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_ads_dates check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create index if not exists home_ads_live on public.home_ads (sort_order, created_at) where is_active;

create or replace function public.home_ads_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists home_ads_touch on public.home_ads;
create trigger home_ads_touch before update on public.home_ads for each row execute function public.home_ads_touch();

alter table public.home_ads enable row level security;
grant select on public.home_ads to anon;
grant select, insert, update, delete on public.home_ads to authenticated;
grant all on public.home_ads to service_role;
drop policy if exists "anyone reads live home ads" on public.home_ads;
create policy "anyone reads live home ads" on public.home_ads for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists "staff reads (home_ads)" on public.home_ads;
create policy "staff reads (home_ads)" on public.home_ads for select to authenticated using (public.staff_can('home_ads', 'view'));
drop policy if exists "staff edits (home_ads)" on public.home_ads;
create policy "staff edits (home_ads)" on public.home_ads for all to authenticated
  using (public.staff_can('home_ads', 'edit')) with check (public.staff_can('home_ads', 'edit'));

-- Every change to an ad is traceable in «سجل التدقيق».
drop trigger if exists zz_audit on public.home_ads;
create trigger zz_audit after insert or update or delete on public.home_ads for each row execute function public.audit_row();

commit;
