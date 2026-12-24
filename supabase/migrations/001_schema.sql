-- PC Önerici — Supabase şeması
-- Supabase Dashboard → SQL Editor'e yapıştırıp çalıştır.

-- 1) Abonelik durumu (yalnızca Polar webhook fonksiyonu yazar)
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'none',            -- active | canceled | revoked | past_due | none
  polar_subscription_id text,
  product_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
drop policy if exists "kendi aboneliğini okur" on public.subscriptions;
create policy "kendi aboneliğini okur" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- 2) Uygulama içi bildirimler (ödeme alındı vb.)
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "kendi bildirimlerini okur" on public.notifications;
create policy "kendi bildirimlerini okur" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "kendi bildirimini okundu yapar" on public.notifications;
create policy "kendi bildirimini okundu yapar" on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke insert, update, delete on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;   -- yalnızca "read" sütunu değiştirilebilir

-- 3) Favoriler
create table if not exists public.favorites (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_key text not null,
  item jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, product_key)
);
alter table public.favorites enable row level security;
drop policy if exists "kendi favorileri" on public.favorites;
create policy "kendi favorileri" on public.favorites
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, delete on public.favorites to authenticated;

-- 4) Fiyat geçmişi (her ürün için günde bir kayıt; tüm kullanıcılar katkı verir)
create table if not exists public.price_history (
  product_key text not null,
  seen_on date not null default current_date,
  price numeric not null check (price > 0),
  title text,
  source text,
  url text,
  primary key (product_key, seen_on)
);
alter table public.price_history enable row level security;
drop policy if exists "fiyat geçmişini okur" on public.price_history;
create policy "fiyat geçmişini okur" on public.price_history for select to authenticated using (true);
drop policy if exists "fiyat kaydeder" on public.price_history;
create policy "fiyat kaydeder" on public.price_history for insert to authenticated with check (seen_on = current_date);
grant select, insert on public.price_history to authenticated;

-- 5) Ayrıştırma doğruluğu geri bildirimi (gerçek ilanlarla doğruluk ölçümü)
create table if not exists public.parse_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  parsed jsonb not null,
  correct boolean not null,
  created_at timestamptz not null default now()
);
alter table public.parse_feedback enable row level security;
drop policy if exists "kendi geri bildirimi" on public.parse_feedback;
create policy "kendi geri bildirimi" on public.parse_feedback
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert on public.parse_feedback to authenticated;

-- 6) İşlenmiş webhook'lar (aynı olay iki kez gelirse tekrar işlenmesin). Politika yok: sadece sunucu erişir.
create table if not exists public.webhook_events (
  id text primary key,
  type text,
  received_at timestamptz not null default now()
);
alter table public.webhook_events enable row level security;

-- 7) Realtime: abonelik ve bildirim değişiklikleri uygulamaya anında gitsin
do $$ begin
  begin alter publication supabase_realtime add table public.subscriptions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
end $$;
