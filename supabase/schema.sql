-- ============================================================
--  KIWARI POS · Supabase Schema
--  Tempel SELURUH file ini ke Supabase: Dashboard > SQL Editor > New query > Run
--  (jalankan sekali saat pertama kali setup)
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. PROFILES — akun kasir/owner (otomatis dibuat dari auth.users)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null default 'Kasir',
  role       text not null default 'kasir' check (role in ('owner','kasir')),
  created_at timestamptz not null default now()
);

-- Trigger: setiap user baru (signUp) otomatis dapat baris profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    'kasir'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- 2. CATEGORIES
-- ------------------------------------------------------------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  sort       int not null default 0,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3. PRODUCTS
-- ------------------------------------------------------------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  price       numeric(12,0) not null default 0,
  category_id uuid references public.categories(id) on delete set null,
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 4. ORDERS (header transaksi)
-- ------------------------------------------------------------
create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  total            numeric(12,0) not null default 0,
  paid             numeric(12,0) not null default 0,
  change           numeric(12,0) not null default 0,
  payment_method   text not null default 'cash' check (payment_method in ('cash','qris','debit')),
  cashier_id       uuid references public.profiles(id) on delete set null,
  cashier_name     text not null default '',
  status           text not null default 'paid' check (status in ('paid','void','pending')),
  source           text not null default 'pos' check (source in ('pos','web')),
  customer_name    text,
  customer_phone   text,
  customer_address text,
  customer_note    text,
  customer_payment text,
  created_at       timestamptz not null default now()
);

create index if not exists idx_orders_created_at on public.orders(created_at);
create index if not exists idx_orders_status     on public.orders(status);
create index if not exists idx_orders_source     on public.orders(source);

-- ------------------------------------------------------------
-- 5. ORDER_ITEMS (detail transaksi)
-- ------------------------------------------------------------
create table if not exists public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name       text not null,
  price      numeric(12,0) not null default 0,
  qty        int not null default 1,
  subtotal   numeric(12,0) not null default 0,
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id on public.order_items(order_id);

-- ------------------------------------------------------------
-- 6. RPC: buat order + item secara atomik (1 transaksi)
-- ------------------------------------------------------------
create or replace function public.create_order(
  p_code           text,
  p_total          numeric,
  p_paid           numeric,
  p_change         numeric,
  p_payment_method text,
  p_cashier_id     uuid,
  p_cashier_name   text,
  p_items          jsonb
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_order_id uuid;
  v_item     jsonb;
begin
  insert into public.orders (code, total, paid, change, payment_method, cashier_id, cashier_name, status)
  values (p_code, p_total, p_paid, p_change, p_payment_method, p_cashier_id, p_cashier_name, 'paid')
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (order_id, product_id, name, price, qty, subtotal, note)
    values (
      v_order_id,
      nullif(v_item->>'product_id','')::uuid,
      v_item->>'name',
      coalesce((v_item->>'price')::numeric, 0),
      coalesce((v_item->>'qty')::int, 1),
      coalesce((v_item->>'subtotal')::numeric, 0),
      nullif(v_item->>'note','')
    );
  end loop;

  return v_order_id;
end;
$$;

-- ------------------------------------------------------------
-- 6b. RPC: terima pesanan dari web storefront (tanpa login / anon)
-- ------------------------------------------------------------
create or replace function public.create_web_order(
  p_customer_name    text,
  p_customer_phone   text,
  p_customer_address text,
  p_customer_note    text,
  p_customer_payment text,
  p_total            numeric,
  p_items            jsonb
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_order_id uuid;
  v_code     text;
  v_item     jsonb;
begin
  v_code := 'KW-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-'
            || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));

  insert into public.orders (
    code, total, paid, change, payment_method, cashier_id, cashier_name,
    status, source, customer_name, customer_phone, customer_address, customer_note, customer_payment
  )
  values (
    v_code, coalesce(p_total, 0), 0, 0, 'cash', null, '',
    'pending', 'web', p_customer_name, p_customer_phone, p_customer_address, p_customer_note, p_customer_payment
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (order_id, name, price, qty, subtotal, note)
    values (
      v_order_id,
      v_item->>'name',
      coalesce((v_item->>'price')::numeric, 0),
      coalesce((v_item->>'qty')::int, 1),
      coalesce((v_item->>'subtotal')::numeric, 0),
      nullif(v_item->>'note','')
    );
  end loop;

  return v_order_id;
end;
$$;

-- Izinkan anon (pelanggan) memanggil create_web_order saja.
grant execute on function public.create_web_order(text, text, text, text, text, numeric, jsonb) to anon, authenticated;

-- ------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (MVP: semua user login boleh akses)
--    Pembatasan owner vs kasir dijalankan di antarmuka (UI).
--    Bisa diperketat nanti kalau butuh pemisahan hak yang lebih keras.
-- ------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.categories  enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- Privileges dasar (WAJIB — tanpa ini policy saja tidak cukup)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema public to anon;

create policy "auth_all_profiles"    on public.profiles    for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth_all_categories"  on public.categories  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth_all_products"    on public.products    for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth_all_orders"      on public.orders      for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth_all_order_items" on public.order_items for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- 8. SEED DATA — menu asli Kiwari Coffee (sinkron kiwaricoffee.vercel.app)
--    Idempoten: aman dijalankan ulang (on conflict do nothing).
-- ------------------------------------------------------------
insert into public.categories (name, sort) values
  ('Cup', 0),
  ('Bottle 250 ml', 1),
  ('Bottle 500 ml', 2),
  ('Bottle 1 Liter', 3)
on conflict (name) do nothing;

with c(id, name) as (
  select id, name from public.categories
),
v(name, price, cat, sort) as (values
  -- Cup series (18)
  ('Kiwaren',               16000, 'Cup', 0),
  ('Kiwarabica',            17000, 'Cup', 1),
  ('Americano Blend',       14000, 'Cup', 2),
  ('Kilatte',               14000, 'Cup', 3),
  ('Milk Tea',              18000, 'Cup', 4),
  ('Pandan',                16000, 'Cup', 5),
  ('Hazelnut',              16000, 'Cup', 6),
  ('Butterscotch',          16000, 'Cup', 7),
  ('Coffee Matcha',         16000, 'Cup', 8),
  ('Caramel',               16000, 'Cup', 9),
  ('Salted Caramel',        16000, 'Cup', 10),
  ('Mocha',                 16000, 'Cup', 11),
  ('Vanilla',               16000, 'Cup', 12),
  ('Spanish',               16000, 'Cup', 13),
  ('Matcha Latte Stevi',    20000, 'Cup', 14),
  ('Dark Choco Latte',      20000, 'Cup', 15),
  ('Vanilla Milkshake',     17000, 'Cup', 16),
  ('Banana Cheese Milkshake',17000, 'Cup', 17),

  -- Bottle 250 ml (18)
  ('Kiwaren 250 ml',            20000, 'Bottle 250 ml', 0),
  ('Kiwarabica 250 ml',         20000, 'Bottle 250 ml', 1),
  ('Salted Caramel 250 ml',     20000, 'Bottle 250 ml', 2),
  ('Coffee Matcha 250 ml',      20000, 'Bottle 250 ml', 3),
  ('Butterscotch 250 ml',       20000, 'Bottle 250 ml', 4),
  ('Hazelnut 250 ml',           20000, 'Bottle 250 ml', 5),
  ('Spanish 250 ml',            20000, 'Bottle 250 ml', 6),
  ('Caramel 250 ml',            20000, 'Bottle 250 ml', 7),
  ('Vanilla 250 ml',            20000, 'Bottle 250 ml', 8),
  ('Pandan 250 ml',             20000, 'Bottle 250 ml', 9),
  ('Mocha 250 ml',              20000, 'Bottle 250 ml', 10),
  ('Americano Blend 250 ml',    15000, 'Bottle 250 ml', 11),
  ('Kilatte 250 ml',            18000, 'Bottle 250 ml', 12),
  ('Milk Tea 250 ml',           18000, 'Bottle 250 ml', 13),
  ('Banana Cheese 250 ml',      21000, 'Bottle 250 ml', 14),
  ('Vanilla Shake 250 ml',      21000, 'Bottle 250 ml', 15),
  ('Matcha Latte Stevi 250 ml', 23000, 'Bottle 250 ml', 16),
  ('Dark Choco Latte 250 ml',   23000, 'Bottle 250 ml', 17),

  -- Bottle 500 ml (18)
  ('Kiwaren 500 ml',            40000, 'Bottle 500 ml', 0),
  ('Kiwarabica 500 ml',         40000, 'Bottle 500 ml', 1),
  ('Salted Caramel 500 ml',     40000, 'Bottle 500 ml', 2),
  ('Coffee Matcha 500 ml',      40000, 'Bottle 500 ml', 3),
  ('Butterscotch 500 ml',       40000, 'Bottle 500 ml', 4),
  ('Hazelnut 500 ml',           40000, 'Bottle 500 ml', 5),
  ('Spanish 500 ml',            40000, 'Bottle 500 ml', 6),
  ('Caramel 500 ml',            40000, 'Bottle 500 ml', 7),
  ('Vanilla 500 ml',            40000, 'Bottle 500 ml', 8),
  ('Pandan 500 ml',             40000, 'Bottle 500 ml', 9),
  ('Mocha 500 ml',              40000, 'Bottle 500 ml', 10),
  ('Americano Blend 500 ml',    30000, 'Bottle 500 ml', 11),
  ('Kilatte 500 ml',            36000, 'Bottle 500 ml', 12),
  ('Milk Tea 500 ml',           36000, 'Bottle 500 ml', 13),
  ('Banana Cheese 500 ml',      42000, 'Bottle 500 ml', 14),
  ('Vanilla Shake 500 ml',      42000, 'Bottle 500 ml', 15),
  ('Matcha Latte Stevi 500 ml', 46000, 'Bottle 500 ml', 16),
  ('Dark Choco Latte 500 ml',   46000, 'Bottle 500 ml', 17),

  -- Bottle 1 Liter (18)
  ('Kiwaren 1 Liter',            75000, 'Bottle 1 Liter', 0),
  ('Kiwarabica 1 Liter',         75000, 'Bottle 1 Liter', 1),
  ('Salted Caramel 1 Liter',     75000, 'Bottle 1 Liter', 2),
  ('Coffee Matcha 1 Liter',      75000, 'Bottle 1 Liter', 3),
  ('Butterscotch 1 Liter',       75000, 'Bottle 1 Liter', 4),
  ('Hazelnut 1 Liter',           75000, 'Bottle 1 Liter', 5),
  ('Spanish 1 Liter',            75000, 'Bottle 1 Liter', 6),
  ('Caramel 1 Liter',            75000, 'Bottle 1 Liter', 7),
  ('Vanilla 1 Liter',            75000, 'Bottle 1 Liter', 8),
  ('Pandan 1 Liter',             75000, 'Bottle 1 Liter', 9),
  ('Mocha 1 Liter',              75000, 'Bottle 1 Liter', 10),
  ('Americano Blend 1 Liter',    55000, 'Bottle 1 Liter', 11),
  ('Kilatte 1 Liter',            68000, 'Bottle 1 Liter', 12),
  ('Milk Tea 1 Liter',           68000, 'Bottle 1 Liter', 13),
  ('Banana Cheese 1 Liter',      78000, 'Bottle 1 Liter', 14),
  ('Vanilla Shake 1 Liter',      78000, 'Bottle 1 Liter', 15),
  ('Matcha Latte Stevi 1 Liter', 88000, 'Bottle 1 Liter', 16),
  ('Dark Choco Latte 1 Liter',   88000, 'Bottle 1 Liter', 17)
)
insert into public.products (name, price, category_id, sort)
select v.name, v.price, c.id, v.sort
from v join c on c.name = v.cat
on conflict (name) do nothing;
