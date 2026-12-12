-- ============================================================
--  KIWARI POS · Migrasi 002 — Pesanan Online (web storefront)
--  Jalankan HANYA jika kamu sudah pernah menjalankan schema.sql lama.
--  Kalau baru setup, cukup jalankan supabase/schema.sql (sudah termasuk ini).
-- ============================================================

-- 1) Tambah kolom pesanan web ke tabel orders
alter table public.orders
  add column if not exists customer_name    text,
  add column if not exists customer_phone   text,
  add column if not exists customer_address text,
  add column if not exists customer_note    text,
  add column if not exists customer_payment text,
  add column if not exists source           text not null default 'pos';

-- 2) Perluas constraint status & source (hapus dulu yang lama kalau ada)
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('paid','void','pending'));
alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('pos','web'));

create index if not exists idx_orders_source on public.orders(source);

-- 3) RPC terima pesanan dari web storefront (anon)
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

grant execute on function public.create_web_order(text, text, text, text, text, numeric, jsonb) to anon, authenticated;
