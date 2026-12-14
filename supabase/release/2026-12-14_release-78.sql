-- فاليو عقار — إصدار 78: إعادة إعلانات الرئيسية تلقائيًا بعد عدد ثواني. إضافة بس، ينفع يتشغل تاني. بعد 77.
--   20261214120000_home-ads-replay.sql

begin;
-- Home page ads auto replay (release 78): the ad plays again (or the next ad plays) this many seconds after it finishes.
-- Replaces the «إعادة» button. Existing ads get 10 seconds. Additive only; re-runnable.

alter table public.home_ads add column if not exists replay_seconds integer not null default 10;
alter table public.home_ads drop constraint if exists home_ads_replay_seconds;
alter table public.home_ads add constraint home_ads_replay_seconds check (replay_seconds between 3 and 120);

commit;
