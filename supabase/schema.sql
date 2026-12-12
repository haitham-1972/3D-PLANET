-- 3D PLANET database (Supabase / Postgres). Run in the Supabase SQL editor.
create table if not exists orders (
  id text primary key,                         -- 3DP-YYMMDD-####
  created_at timestamptz default now(),
  items jsonb not null,
  subtotal numeric not null, delivery numeric not null, total numeric not null, vat numeric not null,
  zone text not null,
  payment_method text check (payment_method in ('apple_pay','google_pay','card')),  -- no COD
  customer jsonb not null,
  status text not null default 'pending_payment'
);
create table if not exists print_jobs (
  id bigserial primary key,
  order_id text references orders(id),
  file_url text, material text, colour text,
  quality text not null default 'High 0.12mm' check (quality = 'High 0.12mm'),
  grams int, est_minutes int,
  printer text, state text default 'queued', progress int default 0, layer int default 0, total_layers int, remaining_min int,
  file_error text, reprint_of bigint references print_jobs(id),
  updated_at timestamptz default now()
);
create table if not exists scan_jobs (
  id bigserial primary key, created_at timestamptz default now(),
  phone text, frames int, stage text, holes int default 0,
  stl_url text, preview_url text, size_before_mb numeric, size_after_mb numeric, tris_before int, tris_after int
);
create table if not exists printer_orders (
  order_id text primary key references orders(id),
  model text, installation text check (installation in ('none','company','home')),
  supplier_ordered_at timestamptz, delivered_at timestamptz,
  refund_due_at timestamptz generated always as (supplier_ordered_at + interval '14 days') stored
);
create table if not exists filament_stock (
  material text, colour text, hex text, spools int default 0, price numeric, primary key (material, colour)
);
create table if not exists admins (user_id uuid primary key references auth.users(id));

alter table orders enable row level security;
alter table print_jobs enable row level security;
alter table scan_jobs enable row level security;
alter table printer_orders enable row level security;
alter table filament_stock enable row level security;

-- Customers may create an order and read one by its id (tracking page). Admins see everything.
create policy "insert orders" on orders for insert with check (status = 'new');
create policy "read own order by id" on orders for select using (true);  -- tighten: require phone match via RPC in production
create policy "admin all orders" on orders for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "admin jobs" on print_jobs for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "admin scans" on scan_jobs for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "admin printers" on printer_orders for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "public stock read" on filament_stock for select using (true);
create policy "admin stock" on filament_stock for all using (exists (select 1 from admins where user_id = auth.uid()));

-- ---------- Admin-controlled catalog (prices update on the site instantly) ----------
create table if not exists products (
  id text primary key default gen_random_uuid()::text,
  name text not null default '',            -- English
  name_ar text not null default '',
  category text not null check (category in ('Filament','Keychain','Lamp','Gear Knob','Wall Art','Printer','Decor','Car Mods')),
  description text default '', description_ar text default '',
  price_single numeric not null,
  price_two numeric,                         -- null = no Two Colors option
  image_url text,                            -- main photo (= images[1])
  images text[] default '{}',                -- up to 5
  stock text not null default 'in_stock' check (stock in ('in_stock','on_order')),
  visible boolean not null default true,
  featured boolean not null default false,
  art text,                                  -- built-in drawing when no photo
  sort int default 0
);
-- filament prices/availability, printer prices, delivery time, installation, print rates
create table if not exists site_settings (key text primary key, value jsonb not null);

alter table products enable row level security;
alter table site_settings enable row level security;
create policy "public read products" on products for select using (visible or exists (select 1 from admins where user_id = auth.uid()));
create policy "admin write products" on products for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "public read settings" on site_settings for select using (true);
create policy "admin write settings" on site_settings for all using (exists (select 1 from admins where user_id = auth.uid()));
create policy "admin update orders" on orders for update using (exists (select 1 from admins where user_id = auth.uid()));

-- live updates on the website
alter publication supabase_realtime add table products, site_settings;

-- photos: public bucket, only admins upload
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict do nothing;
create policy "admin upload images" on storage.objects for insert with check (bucket_id = 'product-images' and exists (select 1 from admins where user_id = auth.uid()));
create policy "admin delete images" on storage.objects for delete using (bucket_id = 'product-images' and exists (select 1 from admins where user_id = auth.uid()));

-- orders status: New -> Printing -> Ready -> Delivered
alter table orders alter column status set default 'new';
