-- =====================================================================
-- Parul Sao Studio Manager – database schema (version 1)
--
-- Run this whole file once in Supabase → SQL Editor → New query → Run.
-- It is safe to run again: it only creates what is missing and replaces
-- functions/views/policies with their current versions. It never deletes data.
--
-- Money is stored as numeric(12,2) in INR (exact decimal, never floating point).
-- Every table is locked by row-level security: only logged-in users listed in
-- public.members can read or write anything. The first person to log in to the
-- app claims the studio (becomes its owner); after that nobody else can join
-- unless the owner adds them (see "Adding another login" in studio/README.md).
-- =====================================================================

set client_min_messages = warning;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public.studio_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------- members
create table if not exists public.members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text,
  role       text not null default 'owner' check (role in ('owner','staff')),
  created_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid())
$$;

create or replace function public.assert_member() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member() then
    raise exception 'You are not authorised to use this studio.' using errcode = '42501';
  end if;
end $$;

-- First login claims an empty studio. Returns whether the caller is a member.
create or replace function public.claim_studio() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(424242);
  if not exists (select 1 from public.members) then
    insert into public.members (user_id, role) values (auth.uid(), 'owner');
  end if;
  return jsonb_build_object('member', public.is_member());
end $$;

-- ---------------------------------------------------------------- lookups
create table if not exists public.product_types (
  id        serial primary key,
  name      text not null unique,
  position  int not null default 100,
  archived  boolean not null default false
);

create table if not exists public.categories (
  id         serial primary key,
  kind       text not null check (kind in ('income','expense')),
  name       text not null,
  is_service boolean not null default false,
  position   int not null default 100,
  archived   boolean not null default false,
  unique (kind, name)
);

-- ---------------------------------------------------------------- codes
create sequence if not exists public.client_code_seq;
create sequence if not exists public.project_code_seq;
create sequence if not exists public.order_code_seq;
create sequence if not exists public.product_code_seq;
create sequence if not exists public.transaction_code_seq;

-- ---------------------------------------------------------------- clients
create table if not exists public.clients (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique default ('CL-' || lpad(nextval('public.client_code_seq')::text, 4, '0')),
  name        text not null check (btrim(name) <> ''),
  phone       text,
  email       text,
  address     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

-- Indian numbers are stored as +91XXXXXXXXXX whatever way they were typed.
create or replace function public.normalize_client() returns trigger
language plpgsql set search_path = public as $$
declare d text;
begin
  new.name := btrim(new.name);
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  if new.phone is not null then
    d := regexp_replace(new.phone, '\D', '', 'g');
    if d = '' then new.phone := null;
    elsif length(d) = 10 then new.phone := '+91' || d;
    elsif length(d) = 11 and left(d, 1) = '0' then new.phone := '+91' || right(d, 10);
    elsif length(d) = 12 and left(d, 2) = '91' then new.phone := '+' || d;
    elsif left(btrim(new.phone), 1) = '+' then new.phone := '+' || d;
    else new.phone := d;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- projects
create table if not exists public.projects (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique default ('PR-' || lpad(nextval('public.project_code_seq')::text, 3, '0')),
  client_id      uuid references public.clients(id) on delete restrict,
  name           text not null check (btrim(name) <> ''),
  description    text,
  start_date     date default public.studio_today(),
  deadline       date,
  status         text not null default 'active' check (status in ('active','on_hold','completed','cancelled')),
  expected_order text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  archived_at    timestamptz
);
-- v3: what the client was quoted; payments linked to the project count against it.
alter table public.projects add column if not exists quoted numeric(12,2) check (quoted is null or quoted >= 0);
-- v19: what kind of project it is, so the list can be read and filtered at a glance. No start date = not started yet.
alter table public.projects add column if not exists category text check (category in ('small','bulk','art'));
-- v23: the final order agreed with the client: each piece, how many, and its price
create table if not exists public.project_order_items (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  position   int not null default 0,
  piece      text not null check (btrim(piece) <> ''),
  quantity   numeric(10,2) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) check (unit_price is null or unit_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_order_items_project on public.project_order_items (project_id, position);

create table if not exists public.project_stages (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  position      smallint not null,
  name          text not null,
  status        text not null default 'not_started' check (status in ('not_started','in_progress','completed','on_hold')),
  planned_date  date,
  completed_at  timestamptz,
  notes         text,
  updated_at    timestamptz not null default now(),
  unique (project_id, position)
);
-- v9: a stage can be skipped (kept, greyed out) when a project doesn't need it.
alter table public.project_stages drop constraint if exists project_stages_status_check;
alter table public.project_stages add constraint project_stages_status_check
  check (status in ('not_started','in_progress','completed','on_hold','skipped'));

-- v31: a project can sync its stages with another (a small project riding along with a bulk one, to fill the kiln).
alter table public.projects add column if not exists follows_project_id uuid references public.projects(id) on delete set null;
alter table public.project_stages add column if not exists follows_stage_id uuid references public.project_stages(id) on delete set null;
create index if not exists projects_follows_idx on public.projects (follows_project_id) where follows_project_id is not null;
create index if not exists stages_follows_idx on public.project_stages (follows_stage_id) where follows_stage_id is not null;

create or replace function public.create_project_stages() returns trigger
language plpgsql set search_path = public as $$
begin
  insert into public.project_stages (project_id, position, name)
  select new.id, s.pos, s.name
  from unnest(array['Ready to dispatch'])   -- v19: one stage to start with; Parul adds any others herself
       with ordinality as s(name, pos);
  return new;
end $$;

-- Completing a stage stamps the date and time; reopening it clears the stamp.
create or replace function public.stamp_stage() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- inventory
create table if not exists public.products (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique default ('PD-' || lpad(nextval('public.product_code_seq')::text, 4, '0')),
  name             text not null check (btrim(name) <> ''),
  product_type_id  int references public.product_types(id) on delete set null,
  pieces           int not null default 1 check (pieces >= 0),
  made_on          date default public.studio_today(),
  size_class       text check (size_class in ('small','medium','large')),
  clay_type        text,
  clay_amount      numeric(10,3) check (clay_amount >= 0),
  clay_unit        text default 'kg',
  size_before      text,
  size_after       text,
  width_cm         numeric(8,2) check (width_cm >= 0),
  height_cm        numeric(8,2) check (height_cm >= 0),
  length_cm        numeric(8,2) check (length_cm >= 0),
  volume_ml        numeric(10,2) check (volume_ml >= 0),
  glaze            text,
  colour           text,
  finish           text,
  notes            text,
  primary_media_id uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);

-- ---------------------------------------------------------------- orders
create table if not exists public.orders (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique default ('OR-' || lpad(nextval('public.order_code_seq')::text, 4, '0')),
  client_id            uuid not null references public.clients(id) on delete restrict,
  project_id           uuid references public.projects(id) on delete set null,
  name                 text not null check (btrim(name) <> ''),
  placed_on            date not null default public.studio_today(),
  expected_on          date,
  delivered_on         date,
  status               text not null default 'placed' check (status in ('placed','in_progress','ready','delivered','cancelled')),
  total_value          numeric(12,2) not null default 0 check (total_value >= 0),
  special_instructions text,
  delivery_notes       text,
  notes                text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz
);

create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_id    uuid references public.products(id) on delete set null,
  position      int not null default 0,
  name          text not null check (btrim(name) <> ''),
  product_type  text,
  quantity      int not null default 1 check (quantity > 0),
  size          text,
  dimensions    text,
  specs         text,
  instructions  text,
  unit_price    numeric(12,2) check (unit_price >= 0),
  notes         text,
  created_at    timestamptz not null default now()
);

create or replace function public.prepare_order() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.client_id is null and new.project_id is not null then
    select client_id into new.client_id from public.projects where id = new.project_id;
  end if;
  if new.status = 'delivered' and new.delivered_on is null then
    new.delivered_on := public.studio_today();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- finance
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique default ('TX-' || lpad(nextval('public.transaction_code_seq')::text, 5, '0')),
  direction    text not null check (direction in ('in','out')),
  amount       numeric(12,2) not null check (amount > 0),
  occurred_on  date not null default public.studio_today(),
  method       text not null default 'upi' check (method in ('upi','cash','card','bank')),
  person_name  text,
  client_id    uuid references public.clients(id) on delete restrict,
  project_id   uuid references public.projects(id) on delete restrict,
  order_id     uuid references public.orders(id) on delete restrict,
  category_id  int references public.categories(id) on delete set null,
  description  text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

-- One transaction, linked everywhere: an order fills in its client and project,
-- a project fills in its client, a client fills in the person's name.
create or replace function public.prepare_transaction() returns trigger
language plpgsql set search_path = public as $$
declare o record; ckind text;
begin
  if new.order_id is not null then
    select client_id, project_id into o from public.orders where id = new.order_id;
    new.client_id := coalesce(new.client_id, o.client_id);
    new.project_id := coalesce(new.project_id, o.project_id);
    if new.category_id is null and new.direction = 'in' then
      select id into new.category_id from public.categories where kind = 'income' and name = 'Order payment';
    end if;
  end if;
  if new.project_id is not null and new.client_id is null then
    select client_id into new.client_id from public.projects where id = new.project_id;
  end if;
  if (new.person_name is null or btrim(new.person_name) = '') and new.client_id is not null then
    select name into new.person_name from public.clients where id = new.client_id;
  end if;
  if new.category_id is not null then
    select kind into ckind from public.categories where id = new.category_id;
    if ckind is distinct from (case new.direction when 'in' then 'income' else 'expense' end) then
      raise exception 'That category is for % entries.', case ckind when 'income' then 'money received' else 'money sent' end
        using errcode = '23514';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- media (images + attachments)
-- Files live in the private Storage bucket "studio"; rows here only hold their paths.
-- The same row is what Inventory and Gallery both show (no duplicate images).
create table if not exists public.media (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'product' check (kind in ('product','reference','proof','stage','gallery')),
  path            text not null,
  thumb_path      text,
  mime            text,
  width           int,
  height          int,
  bytes           int,
  caption         text,
  position        int not null default 0,
  product_id      uuid references public.products(id) on delete cascade,
  project_id      uuid references public.projects(id) on delete cascade,
  stage_id        uuid references public.project_stages(id) on delete cascade,
  order_id        uuid references public.orders(id) on delete cascade,
  transaction_id  uuid references public.transactions(id) on delete cascade,
  created_at      timestamptz not null default now()
);

-- v19: project photos are sorted as reference, work in progress or final piece.  v34: and photos in notes.
alter table public.media drop constraint if exists media_kind_check;
alter table public.media add constraint media_kind_check check (kind in ('product','reference','proof','stage','gallery','wip','final','note'));

-- v34: notes on Me – a title, free text and photos, shown as a Pinterest-style grid.
create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  title       text,
  body        text,
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
alter table public.media add column if not exists note_id uuid references public.notes(id) on delete cascade;
create index if not exists media_note_idx on public.media (note_id) where note_id is not null;
drop trigger if exists notes_touch on public.notes;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_primary_media_fk') then
    alter table public.products add constraint products_primary_media_fk
      foreign key (primary_media_id) references public.media(id) on delete set null;
  end if;
end $$;

-- ---------------------------------------------------------------- indexes
create index if not exists projects_client_idx      on public.projects(client_id);
create index if not exists stages_project_idx       on public.project_stages(project_id);
create index if not exists orders_client_idx        on public.orders(client_id);
create index if not exists orders_project_idx       on public.orders(project_id);
create index if not exists order_items_order_idx    on public.order_items(order_id);
create index if not exists order_items_product_idx  on public.order_items(product_id);
create index if not exists tx_client_idx            on public.transactions(client_id);
create index if not exists tx_project_idx           on public.transactions(project_id);
create index if not exists tx_order_idx             on public.transactions(order_id);
create index if not exists tx_date_idx              on public.transactions(occurred_on);
create index if not exists media_product_idx        on public.media(product_id);
create index if not exists media_project_idx        on public.media(project_id);
create index if not exists media_stage_idx          on public.media(stage_id);
create index if not exists media_order_idx          on public.media(order_id);
create index if not exists media_tx_idx             on public.media(transaction_id);

-- ---------------------------------------------------------------- v12: an order is a sample or a commission
alter table public.orders add column if not exists kind text not null default 'commission';
alter table public.orders drop constraint if exists orders_kind_check;
alter table public.orders add constraint orders_kind_check check (kind in ('sample','commission'));

-- ---------------------------------------------------------------- v14: capacity in ml on an order item (optional)
alter table public.order_items add column if not exists capacity_ml int check (capacity_ml > 0);

-- ---------------------------------------------------------------- v13: quantity on an order item is optional
alter table public.order_items alter column quantity drop not null;
alter table public.order_items alter column quantity drop default;

-- ---------------------------------------------------------------- v11: a piece can belong to a project
-- (commission samples and finished pieces added to the Gallery from a project's photos)
alter table public.products add column if not exists project_id uuid references public.projects(id) on delete set null;
create index if not exists products_project_idx on public.products (project_id);

-- ---------------------------------------------------------------- version 2: gallery vs inventory
-- Every piece stays in the Gallery for good. Its status says where it stands, and
-- in_stock counts how many are still in the studio to sell (the Inventory).
alter table public.products add column if not exists status text not null default 'for_sale';
alter table public.products add column if not exists in_stock int;
alter table public.products add column if not exists price numeric(12,2);
update public.products set in_stock = pieces where in_stock is null;
alter table public.products alter column in_stock set default 0;
alter table public.products alter column in_stock set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_status_check') then
    alter table public.products add constraint products_status_check check (status in ('for_sale','sold','not_for_sale','commission'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_in_stock_check') then
    alter table public.products add constraint products_in_stock_check check (in_stock >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_price_check') then
    alter table public.products add constraint products_price_check check (price >= 0);
  end if;
end $$;
-- A sale can name the piece and how many were sold, so stock can follow it.
alter table public.transactions add column if not exists product_id uuid references public.products(id) on delete set null;
alter table public.transactions add column if not exists quantity int check (quantity > 0);
create index if not exists tx_product_idx on public.transactions(product_id);

-- ---------------------------------------------------------------- triggers
drop trigger if exists clients_normalize on public.clients;
create trigger clients_normalize before insert or update on public.clients
  for each row execute function public.normalize_client();
drop trigger if exists clients_touch on public.clients;
create trigger clients_touch before update on public.clients
  for each row execute function public.touch_updated_at();

drop trigger if exists projects_stages on public.projects;
create trigger projects_stages after insert on public.projects
  for each row execute function public.create_project_stages();
drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

drop trigger if exists stages_stamp on public.project_stages;
create trigger stages_stamp before insert or update on public.project_stages
  for each row execute function public.stamp_stage();

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

drop trigger if exists orders_prepare on public.orders;
create trigger orders_prepare before insert or update on public.orders
  for each row execute function public.prepare_order();
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

drop trigger if exists transactions_prepare on public.transactions;
create trigger transactions_prepare before insert or update on public.transactions
  for each row execute function public.prepare_transaction();

-- Stock follows sales: deleting a sale puts the pieces back; restoring it takes them out again.
create or replace function public.sale_stock() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.product_id is null or coalesce(new.quantity, 0) = 0 or new.direction <> 'in' then return new; end if;
  if old.deleted_at is null and new.deleted_at is not null then
    update public.products set in_stock = in_stock + new.quantity,
      status = case when status = 'sold' then 'for_sale' else status end where id = new.product_id;
  elsif old.deleted_at is not null and new.deleted_at is null then
    update public.products set in_stock = greatest(in_stock - new.quantity, 0),
      status = case when status = 'for_sale' and in_stock - new.quantity <= 0 then 'sold' else status end where id = new.product_id;
  end if;
  return new;
end $$;
drop trigger if exists transactions_sale_stock on public.transactions;
create trigger transactions_sale_stock after update of deleted_at on public.transactions
  for each row execute function public.sale_stock();

-- Delivering an order takes its inventory pieces out of stock (and puts them back if undone).
create or replace function public.order_stock() returns trigger
language plpgsql set search_path = public as $$
declare sign int;
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then sign := -1;
  elsif old.status = 'delivered' and new.status <> 'delivered' then sign := 1;
  else return new; end if;
  update public.products p set
    in_stock = greatest(p.in_stock + sign * x.qty, 0),
    status = case when sign < 0 and p.status = 'for_sale' and p.in_stock - x.qty <= 0 then 'sold'
                  when sign > 0 and p.status = 'sold' then 'for_sale' else p.status end
  from (select product_id, sum(quantity) as qty from public.order_items where order_id = new.id and product_id is not null group by product_id) x
  where p.id = x.product_id and p.status in ('for_sale', 'sold');
  return new;
end $$;
drop trigger if exists orders_stock on public.orders;
create trigger orders_stock after update of status on public.orders
  for each row execute function public.order_stock();

-- ---------------------------------------------------------------- seed lookups
insert into public.product_types (name, position) values
  ('Cup',1),('Mug',2),('Planter',3),('Small Plate',4),('Large Plate',5),('Serving Tray',6),
  ('Vase',7),('Sculpture',8),('Teapot',9),('Glass',10),('Bowl',11),('Other',99)
on conflict (name) do nothing;

insert into public.categories (kind, name, is_service, position) values
  ('income','Bisque Firing',true,1),('income','Glaze Firing',true,2),('income','Glazing',true,3),
  ('income','Open Studio',true,4),('income','Order payment',false,5),('income','Product sale',false,6),
  ('income','Workshop',false,7),('income','Other',false,99),
  ('expense','Clay',false,1),('expense','Glazes',false,2),('expense','Oxides & materials',false,3),
  ('expense','Tools & supplies',false,4),('expense','Production potter',false,5),
  ('expense','Kiln & electricity',false,6),('expense','Rent',false,7),('expense','Packaging',false,8),
  ('expense','Shipping & transport',false,9),('expense','Marketing & website',false,10),
  ('expense','Repairs',false,11),('expense','Other',false,99)
on conflict (kind, name) do nothing;

-- ---------------------------------------------------------------- views (respect RLS)
-- Dropped and recreated each run so they pick up new columns (functions that use them are recreated below).
drop view if exists public.v_orders, public.v_projects, public.v_transactions, public.v_products cascade;

create or replace view public.v_orders with (security_invoker = true) as
select o.*,
       c.name as client_name, c.phone as client_phone,
       p.name as project_name, p.code as project_code,
       coalesce(pay.paid, 0)::numeric(12,2) as paid,
       (o.total_value - coalesce(pay.paid, 0))::numeric(12,2) as outstanding,
       pay.last_paid_on,
       coalesce(it.item_count, 0) as item_count,
       coalesce(it.pieces, 0) as pieces,
       coalesce(it.items_value, 0)::numeric(12,2) as items_value
from public.orders o
join public.clients c on c.id = o.client_id
left join public.projects p on p.id = o.project_id
left join lateral (
  select sum(t.amount) as paid, max(t.occurred_on) as last_paid_on
  from public.transactions t
  where t.order_id = o.id and t.direction = 'in' and t.deleted_at is null
) pay on true
left join lateral (
  select count(*) as item_count, sum(i.quantity) as pieces,
         sum(coalesce(i.quantity, 1) * coalesce(i.unit_price, 0)) as items_value
  from public.order_items i where i.order_id = o.id
) it on true;

create or replace view public.v_projects with (security_invoker = true) as
select p.*,
       c.name as client_name, c.phone as client_phone,
       st.total_stages, st.done_stages,
       case when st.total_stages > 0 then round(100.0 * st.done_stages / st.total_stages) else 0 end::int as progress,
       st.current_stage, st.current_stage_status, st.next_due,
       st.overdue_stages, st.late_stages,
       (p.status in ('active','on_hold') and (st.overdue_stages > 0 or (p.deadline is not null and p.deadline < public.studio_today()))) as is_delayed,
       coalesce(pay.received, 0)::numeric(12,2) as received,
       (case when p.quoted is not null and p.status <> 'cancelled' then greatest(p.quoted - coalesce(pay.received, 0), 0) else 0 end)::numeric(12,2) as due,
       cur.id as current_stage_id, cur.planned_date as current_stage_due, cur.position as current_stage_position,
       coalesce((select max((s3.completed_at at time zone 'Asia/Kolkata')::date) from public.project_stages s3
                 where s3.project_id = p.id and s3.position < cur.position and s3.status = 'completed'), p.start_date) as current_stage_started
from public.projects p
left join public.clients c on c.id = p.client_id
left join lateral (
  select sum(t.amount) as received from public.transactions t
  where t.project_id = p.id and t.direction = 'in' and t.deleted_at is null
) pay on true
left join lateral (
  select count(*) filter (where s.status <> 'skipped') as total_stages,
         count(*) filter (where s.status = 'completed') as done_stages,
         (select s2.name from public.project_stages s2 where s2.project_id = p.id and s2.status not in ('completed','skipped') order by s2.position limit 1) as current_stage,
         (select s2.status from public.project_stages s2 where s2.project_id = p.id and s2.status not in ('completed','skipped') order by s2.position limit 1) as current_stage_status,
         min(s.planned_date) filter (where s.status not in ('completed','skipped') and s.planned_date >= public.studio_today()) as next_due,
         count(*) filter (where s.status not in ('completed','skipped') and s.planned_date < public.studio_today()) as overdue_stages,
         count(*) filter (where s.status = 'completed' and s.planned_date is not null and (s.completed_at at time zone 'Asia/Kolkata')::date > s.planned_date) as late_stages
  from public.project_stages s where s.project_id = p.id
) st on true
left join lateral (
  select s2.id, s2.planned_date, s2.position from public.project_stages s2
  where s2.project_id = p.id and s2.status not in ('completed','skipped') order by s2.position limit 1
) cur on true;

create or replace view public.v_transactions with (security_invoker = true) as
select t.*,
       c.name as client_name,
       p.name as project_name, p.code as project_code,
       o.name as order_name, o.code as order_code,
       cat.name as category_name, coalesce(cat.is_service, false) as is_service,
       coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'thumb_path', m.thumb_path, 'mime', m.mime) order by m.position, m.created_at)
                 from public.media m where m.transaction_id = t.id), '[]'::jsonb) as attachments
from public.transactions t
left join public.clients c on c.id = t.client_id
left join public.projects p on p.id = t.project_id
left join public.orders o on o.id = t.order_id
left join public.categories cat on cat.id = t.category_id;

create or replace view public.v_products with (security_invoker = true) as
select pr.*,
       pt.name as product_type,
       pm.path as image_path, pm.thumb_path as image_thumb,
       (select count(*) from public.media m where m.product_id = pr.id) as image_count,
       (select count(*) from public.order_items i where i.product_id = pr.id) as order_uses
from public.products pr
left join public.product_types pt on pt.id = pr.product_type_id
left join lateral (
  select m.path, m.thumb_path from public.media m
  where m.product_id = pr.id
  order by (m.id = pr.primary_media_id) desc, m.position, m.created_at
  limit 1
) pm on true;

-- ---------------------------------------------------------------- v15: tips Parul hearts on Today
create table if not exists public.saved_tips (
  id         uuid primary key default gen_random_uuid(),
  text       text not null unique check (btrim(text) <> ''),
  subject    text,
  created_at timestamptz not null default now()
);
create or replace function public.tip_heart(tip text, subj text default null, hearted boolean default true) returns jsonb
language plpgsql security invoker set search_path = public as $$
begin
  perform public.assert_member();
  if hearted then
    insert into public.saved_tips (text, subject) values (btrim(tip), subj) on conflict (text) do nothing;
  else
    delete from public.saved_tips where text = btrim(tip);
  end if;
  return jsonb_build_object('hearted', hearted);
end $$;
create or replace function public.saved_tip_list() returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('text', text, 'subject', subject, 'saved_at', created_at) order by created_at desc), '[]') from public.saved_tips;
$$;

-- ---------------------------------------------------------------- generic save / delete
-- save_record('clients', {"name": "…"}) inserts; with "id" it updates only the keys given.
create or replace function public.save_record(tbl text, rec jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  allowed text[] := array['clients','projects','project_stages','orders','order_items','project_order_items','products',
                          'media','transactions','product_types','categories','firings','invoices','todos','notes'];
  protected text[] := array['id','code','created_at','updated_at','archived_at','deleted_at'];
  -- an invoice's money fields only change through invoice_status()
  inv_protected text[] := array['total','transaction_id','status','paid_on','paid_method'];
  todo_protected text[] := array['done_at','link_prev'];
  tx_protected text[] := array['reverses_id','firing_id'];
  firing_protected text[] := array['transaction_id'];
  k text; v jsonb; typ text; clean jsonb := '{}'::jsonb; cols text[] := '{}'; collist text;
  rid text := nullif(rec ->> 'id', ''); result jsonb;
begin
  perform public.assert_member();
  if not (tbl = any(allowed)) then raise exception 'Unknown record type %', tbl; end if;
  for k, v in select * from jsonb_each(coalesce(rec, '{}'::jsonb)) loop
    select format_type(a.atttypid, a.atttypmod) into typ
    from pg_attribute a
    where a.attrelid = ('public.' || quote_ident(tbl))::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped;
    continue when typ is null or k = any(protected) or (tbl = 'invoices' and k = any(inv_protected)) or (tbl = 'todos' and k = any(todo_protected)) or (tbl = 'transactions' and k = any(tx_protected)) or (tbl = 'firings' and k = any(firing_protected));
    if jsonb_typeof(v) = 'string' then
      if btrim(v #>> '{}') = '' then v := 'null'::jsonb;
      elsif typ = 'text' then v := to_jsonb(btrim(v #>> '{}'));
      end if;
    end if;
    clean := clean || jsonb_build_object(k, v);
    cols := cols || k;
  end loop;
  select string_agg(quote_ident(c), ', ') into collist from unnest(cols) c;

  if rid is not null then
    if collist is null then
      execute format('select to_jsonb(t) from public.%I t where t.id::text = $1', tbl) into result using rid;
    else
      execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where t.id::text = $2 returning to_jsonb(t)',
                     tbl, collist, collist, tbl) into result using clean, rid;
    end if;
    if result is null then raise exception 'That record no longer exists.' using errcode = 'P0002'; end if;
  else
    if collist is null then
      execute format('insert into public.%I default values returning to_jsonb(%I.*)', tbl, tbl) into result;
    else
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning to_jsonb(%I.*)',
                     tbl, collist, collist, tbl, tbl) into result using clean;
    end if;
  end if;
  return result;
end $$;

-- Deleting never destroys money history: transactions are moved to "deleted" (restorable),
-- clients/projects/products/orders are archived. Images and order lines are really deleted.
create or replace function public.delete_record(tbl text, rid text) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare result jsonb;
begin
  perform public.assert_member();
  if tbl = 'transactions' then
    update public.transactions set deleted_at = now() where id::text = rid returning to_jsonb(transactions) into result;
  elsif tbl = 'firings' then
    update public.firings set deleted_at = now() where id::text = rid returning to_jsonb(firings) into result;
  elsif tbl = 'todos' then
    update public.todos set deleted_at = now() where id::text = rid returning to_jsonb(todos) into result;
  elsif tbl = 'notes' then
    update public.notes set deleted_at = now() where id::text = rid returning to_jsonb(notes) into result;
  elsif tbl = 'invoices' then
    -- money received stays in Finance: deleting the bill doesn't undo the payment
    update public.invoices set deleted_at = now() where id::text = rid returning to_jsonb(invoices) into result;
  elsif tbl in ('clients','projects','products','orders') then
    execute format('update public.%I t set archived_at = now() where t.id::text = $1 returning to_jsonb(t)', tbl) into result using rid;
  elsif tbl in ('media','order_items','project_order_items') then
    execute format('delete from public.%I t where t.id::text = $1 returning to_jsonb(t)', tbl) into result using rid;
  elsif tbl in ('product_types','categories') then
    execute format('update public.%I t set archived = true where t.id::text = $1 returning to_jsonb(t)', tbl) into result using rid;
  else
    raise exception 'Cannot delete %', tbl;
  end if;
  if result is null then raise exception 'That record no longer exists.' using errcode = 'P0002'; end if;
  return result;
end $$;

create or replace function public.restore_record(tbl text, rid text) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare result jsonb;
begin
  perform public.assert_member();
  if tbl = 'transactions' then
    update public.transactions set deleted_at = null where id::text = rid returning to_jsonb(transactions) into result;
  elsif tbl = 'firings' then
    update public.firings set deleted_at = null where id::text = rid returning to_jsonb(firings) into result;
  elsif tbl = 'todos' then
    update public.todos set deleted_at = null where id::text = rid returning to_jsonb(todos) into result;
  elsif tbl = 'notes' then
    update public.notes set deleted_at = null where id::text = rid returning to_jsonb(notes) into result;
  elsif tbl = 'invoices' then
    update public.invoices set deleted_at = null where id::text = rid returning to_jsonb(invoices) into result;
  elsif tbl in ('clients','projects','products','orders') then
    execute format('update public.%I t set archived_at = null where t.id::text = $1 returning to_jsonb(t)', tbl) into result using rid;
  else
    raise exception 'Cannot restore %', tbl;
  end if;
  return result;
end $$;

-- ---------------------------------------------------------------- reads
create or replace function public.lookups() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return jsonb_build_object(
    'product_types', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position, x.name), '[]') from public.product_types x where not x.archived),
    -- for linking to-dos: stages still to do in live projects, and invoices not yet paid
    'open_stages',   (select coalesce(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'status', st.status, 'project_id', p.id, 'project_name', p.name, 'client_id', p.client_id)
                        order by (st.status = 'in_progress') desc, p.created_at desc, st.position), '[]')
                      from public.project_stages st join public.projects p on p.id = st.project_id
                      where st.status not in ('completed','skipped') and p.archived_at is null and p.status in ('active','on_hold')),
    'open_invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'bill_name', i.bill_name, 'status', i.status, 'total', i.total, 'client_id', i.client_id)
                        order by i.issued_on desc), '[]')
                      from public.invoices i where i.deleted_at is null and i.status <> 'paid'),
    'categories',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.kind, x.position, x.name), '[]') from public.categories x where not x.archived),
    'clients',       (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'phone', c.phone) order by lower(c.name)), '[]')
                      from public.clients c where c.archived_at is null),
    'projects',      (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'client_id', p.client_id, 'status', p.status) order by p.created_at desc), '[]')
                      from public.projects p where p.archived_at is null),
    'orders',        (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'client_id', o.client_id,
                        'project_id', o.project_id, 'status', o.status, 'outstanding', o.outstanding) order by o.placed_on desc, o.created_at desc), '[]')
                      from public.v_orders o where o.archived_at is null),
    'products',      (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'product_type', p.product_type,
                        'size_class', p.size_class, 'colour', p.colour, 'image_thumb', p.image_thumb) order by lower(p.name)), '[]')
                      from public.v_products p where p.archived_at is null)
  );
end $$;

create or replace function public.order_json(o public.v_orders) returns jsonb
language sql stable security invoker set search_path = public as $$
  select to_jsonb(o) || jsonb_build_object(
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('product_code', pr.code, 'product_name', pr.name, 'image_thumb', pr.image_thumb)
                order by i.position, i.created_at), '[]')
              from public.order_items i left join public.v_products pr on pr.id = i.product_id where i.order_id = o.id),
    'payments', (select coalesce(jsonb_agg(to_jsonb(t) order by t.occurred_on, t.created_at), '[]')
                 from public.v_transactions t where t.order_id = o.id and t.deleted_at is null),
    'references', (select coalesce(jsonb_agg(to_jsonb(m) order by m.position, m.created_at), '[]')
                   from public.media m where m.order_id = o.id)
  )
$$;

create or replace function public.client_list(include_archived boolean default false) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (
    select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object(
      -- open work for the client: orders not yet delivered, plus projects still running (projects are where orders live now)
      'active_orders', (select count(*) from public.orders o where o.client_id = c.id and o.archived_at is null and o.status not in ('delivered','cancelled'))
                     + (select count(*) from public.projects p where p.client_id = c.id and p.archived_at is null and p.status in ('active','on_hold')),
      'outstanding',   public.client_due(c.id),
      'received',      (select coalesce(sum(t.amount), 0) from public.transactions t where t.client_id = c.id and t.direction = 'in' and t.deleted_at is null),
      'project_names', (select coalesce(jsonb_agg(p.name || ' ' || p.code), '[]') from public.projects p where p.client_id = c.id and p.archived_at is null),
      'order_codes',   (select coalesce(jsonb_agg(o.code || ' ' || o.name), '[]') from public.orders o where o.client_id = c.id and o.archived_at is null),
      'last_activity', greatest(c.created_at::date,
                         (select max(t.occurred_on) from public.transactions t where t.client_id = c.id and t.deleted_at is null),
                         (select max(o.placed_on) from public.orders o where o.client_id = c.id))
    ) order by lower(c.name)), '[]')
    from public.clients c
    where include_archived or c.archived_at is null
  );
end $$;

create or replace function public.client_detail(cid uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare c public.clients;
begin
  perform public.assert_member();
  select * into c from public.clients where id = cid;
  if c.id is null then raise exception 'Client not found.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'client', to_jsonb(c),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc), '[]') from public.v_projects p where p.client_id = cid and p.archived_at is null),
    'orders', (select coalesce(jsonb_agg(public.order_json(o) order by o.placed_on desc, o.created_at desc), '[]') from public.v_orders o where o.client_id = cid and o.archived_at is null),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.occurred_on desc, t.created_at desc), '[]') from public.v_transactions t where t.client_id = cid and t.deleted_at is null),
    'products', (select coalesce(jsonb_agg(distinct jsonb_build_object('id', pr.id, 'code', pr.code, 'name', pr.name, 'product_type', pr.product_type, 'image_thumb', pr.image_thumb)), '[]')
                 from public.order_items i join public.orders o on o.id = i.order_id join public.v_products pr on pr.id = i.product_id
                 where o.client_id = cid and o.archived_at is null),
    'totals', jsonb_build_object(
      'received', (select coalesce(sum(amount), 0) from public.transactions where client_id = cid and direction = 'in' and deleted_at is null),
      'sent',     (select coalesce(sum(amount), 0) from public.transactions where client_id = cid and direction = 'out' and deleted_at is null),
      'order_value', (select coalesce(sum(total_value), 0) from public.orders where client_id = cid and archived_at is null and status <> 'cancelled'),
      'outstanding', public.client_due(cid),
      'billed', public.client_billed(cid),
      'paid_toward', public.client_paid_toward(cid),
      'services', (select coalesce(sum(amount), 0) from public.v_transactions where client_id = cid and is_service and direction = 'in' and deleted_at is null)
    )
  );
end $$;

create or replace function public.project_list(include_archived boolean default false) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object(
            'cover', (select m.thumb_path from public.media m where m.project_id = p.id order by m.position, m.created_at limit 1),
          'final_order', (select coalesce(jsonb_agg(jsonb_build_object('piece', i.piece, 'quantity', i.quantity, 'unit_price', i.unit_price)
                            order by i.position, i.created_at), '[]') from public.project_order_items i where i.project_id = p.id))
          order by (p.status in ('completed','cancelled')), p.deadline nulls last, p.created_at desc), '[]')
          from public.v_projects p where include_archived or p.archived_at is null);
end $$;

create or replace function public.project_detail(pid uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare p public.v_projects;
begin
  perform public.assert_member();
  select * into p from public.v_projects where id = pid;
  if p.id is null then raise exception 'Project not found.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'project', to_jsonb(p),
    'synced_with', (select jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'client_name', lc.name)
                      from public.projects l left join public.clients lc on lc.id = l.client_id where l.id = p.follows_project_id),
    'synced_here', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.created_at), '[]')
                      from public.projects f where f.follows_project_id = pid and f.archived_at is null),
    'stages', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(
                  'media', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('in_gallery',
                              exists (select 1 from public.media x join public.products xp on xp.id = x.product_id
                                      where x.path = m.path and xp.archived_at is null)) order by m.position, m.created_at), '[]')
                            from public.media m where m.stage_id = s.id))
                order by s.position), '[]') from public.project_stages s where s.project_id = pid),
    'references', (select coalesce(jsonb_agg(to_jsonb(m) order by m.position, m.created_at), '[]') from public.media m where m.project_id = pid and m.stage_id is null),
    'final_order', (select coalesce(jsonb_agg(to_jsonb(i) order by i.position, i.created_at), '[]') from public.project_order_items i where i.project_id = pid),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'status', i.status, 'total', i.total, 'issued_on', i.issued_on)
                   order by i.issued_on desc, i.created_at desc), '[]') from public.invoices i where i.project_id = pid and i.deleted_at is null),
    'pieces', (select coalesce(jsonb_agg(jsonb_build_object('id', vp.id, 'name', vp.name, 'status', vp.status, 'image_path', vp.image_path, 'image_thumb', vp.image_thumb)
                 order by vp.created_at), '[]') from public.v_products vp where vp.project_id = pid and vp.archived_at is null),
    'orders', (select coalesce(jsonb_agg(public.order_json(o) order by o.placed_on, o.created_at), '[]') from public.v_orders o where o.project_id = pid and o.archived_at is null),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.occurred_on desc, t.created_at desc), '[]') from public.v_transactions t where t.project_id = pid and t.deleted_at is null),
    'totals', jsonb_build_object(
      'received', (select coalesce(sum(amount), 0) from public.transactions where project_id = pid and direction = 'in' and deleted_at is null),
      'sent',     (select coalesce(sum(amount), 0) from public.transactions where project_id = pid and direction = 'out' and deleted_at is null),
      'order_value', (select coalesce(sum(total_value), 0) from public.orders where project_id = pid and archived_at is null and status <> 'cancelled'),
      'quoted', p.quoted,
      'outstanding', (select coalesce(sum(greatest(outstanding, 0)), 0) from public.v_orders where project_id = pid and archived_at is null and status <> 'cancelled') + p.due
    )
  );
end $$;

create or replace function public.order_detail(oid uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare o public.v_orders;
begin
  perform public.assert_member();
  select * into o from public.v_orders where id = oid;
  if o.id is null then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  return public.order_json(o);
end $$;

create or replace function public.product_list(include_archived boolean default false) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(p) order by p.made_on desc nulls last, p.created_at desc), '[]')
          from public.v_products p where include_archived or p.archived_at is null);
end $$;

create or replace function public.product_detail(pid uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare p public.v_products;
begin
  perform public.assert_member();
  select * into p from public.v_products where id = pid;
  if p.id is null then raise exception 'Product not found.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'product', to_jsonb(p) || jsonb_build_object('project_name', (select name from public.projects where id = p.project_id)),
    'media', (select coalesce(jsonb_agg(to_jsonb(m) order by (m.id = p.primary_media_id) desc, m.position, m.created_at), '[]') from public.media m where m.product_id = pid),
    'uses', (select coalesce(jsonb_agg(jsonb_build_object('item_id', i.id, 'quantity', i.quantity, 'size', i.size,
               'order_id', o.id, 'order_code', o.code, 'order_name', o.name, 'status', o.status, 'placed_on', o.placed_on,
               'client_id', c.id, 'client_name', c.name, 'project_id', pj.id, 'project_name', pj.name) order by o.placed_on desc), '[]')
             from public.order_items i join public.orders o on o.id = i.order_id join public.clients c on c.id = o.client_id
             left join public.projects pj on pj.id = o.project_id
             where i.product_id = pid and o.archived_at is null),
    'sales', (select coalesce(jsonb_agg(to_jsonb(t) order by t.occurred_on desc, t.created_at desc), '[]') from public.v_transactions t where t.product_id = pid and t.deleted_at is null),
    'client_prices', (select coalesce(jsonb_agg(jsonb_build_object('client_id', c.id, 'client_name', c.name, 'price', x.price) order by c.name), '[]')
                      from public.product_client_prices x join public.clients c on c.id = x.client_id where x.product_id = pid)
  );
end $$;

create or replace function public.gallery() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', m.id, 'path', m.path, 'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height, 'caption', m.caption,
            'is_primary', m.id = p.primary_media_id, 'product', to_jsonb(p) - 'notes')
          order by p.made_on desc nulls last, p.created_at desc, (m.id = p.primary_media_id) desc, m.position, m.created_at), '[]')
          from public.media m join public.v_products p on p.id = m.product_id
          where p.archived_at is null);
end $$;

create or replace function public.transaction_list(include_deleted boolean default false) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.occurred_on desc, t.created_at desc), '[]')
          from public.v_transactions t where include_deleted or t.deleted_at is null);
end $$;

create or replace function public.transaction_get(tid uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select to_jsonb(t) from public.v_transactions t where t.id = tid);
end $$;

create or replace function public.dashboard() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare today date := public.studio_today(); m0 date := date_trunc('month', public.studio_today())::date;
begin
  perform public.assert_member();
  return jsonb_build_object(
    'today', today,
    'month', jsonb_build_object(
      'income',  (select coalesce(sum(amount), 0) from public.transactions where direction = 'in'  and deleted_at is null and occurred_on >= m0 and occurred_on <= today),
      'expense', (select coalesce(sum(amount), 0) from public.transactions where direction = 'out' and deleted_at is null and occurred_on >= m0 and occurred_on <= today),
      'prev_income',  (select coalesce(sum(amount), 0) from public.transactions where direction = 'in'  and deleted_at is null and occurred_on >= (m0 - interval '1 month')::date and occurred_on < m0),
      'prev_expense', (select coalesce(sum(amount), 0) from public.transactions where direction = 'out' and deleted_at is null and occurred_on >= (m0 - interval '1 month')::date and occurred_on < m0)),
    'outstanding', (select coalesce(sum(greatest(outstanding, 0)), 0) from public.v_orders where archived_at is null and status <> 'cancelled')
                   + (select coalesce(sum(due), 0) from public.v_projects where archived_at is null),
    'outstanding_count', (select count(*) from public.v_orders where archived_at is null and status <> 'cancelled' and outstanding > 0)
                       + (select count(*) from public.v_projects where archived_at is null and due > 0),
    'outstanding_orders', (select coalesce(jsonb_agg(x order by x.outstanding desc), '[]') from (
        select * from (
          select o.id, o.code, o.name, o.client_id, o.client_name, o.outstanding, o.total_value, o.status, 'order' as kind
          from public.v_orders o where o.archived_at is null and o.status <> 'cancelled' and o.outstanding > 0
          union all
          select p.id, p.code, p.name, p.client_id, p.client_name, p.due, p.quoted, p.status, 'project'
          from public.v_projects p where p.archived_at is null and p.due > 0) u
        order by outstanding desc limit 5) x),
    'active_projects', (select coalesce(jsonb_agg(x), '[]') from (
        select p.id, p.code, p.name, p.client_name, p.progress, p.current_stage, p.deadline, p.next_due, p.is_delayed, p.overdue_stages,
               p.current_stage_due, p.current_stage_started, p.updated_at, p.category, p.start_date,
               (select m.thumb_path from public.media m where m.project_id = p.id order by m.position, m.created_at limit 1) as cover
        from public.v_projects p where p.archived_at is null and p.status in ('active','on_hold')
        order by (p.current_stage_due < today) desc nulls last, p.current_stage_due nulls last, p.updated_at desc limit 6) x),
    'active_project_count', (select count(*) from public.projects where archived_at is null and status in ('active','on_hold')),
    'upcoming', (select coalesce(jsonb_agg(x order by x.planned_date), '[]') from (
        select s.id, s.name, s.planned_date, s.status, p.id as project_id, p.name as project_name, p.code as project_code
        from public.project_stages s join public.projects p on p.id = s.project_id
        where p.archived_at is null and p.status in ('active','on_hold') and s.status not in ('completed','skipped')
          and s.planned_date between today and today + 14
        order by s.planned_date limit 8) x),
    'overdue', (select coalesce(jsonb_agg(x order by x.planned_date), '[]') from (
        select s.id, s.name, s.planned_date, s.status, p.id as project_id, p.name as project_name, p.code as project_code
        from public.project_stages s join public.projects p on p.id = s.project_id
        where p.archived_at is null and p.status in ('active','on_hold') and s.status not in ('completed','skipped') and s.planned_date < today
        order by s.planned_date limit 8) x),
    'recent_transactions', (select coalesce(jsonb_agg(x), '[]') from (
        select t.id, t.code, t.direction, t.amount, t.occurred_on, t.method, t.person_name, t.client_name, t.category_name, t.description, t.project_name, t.order_code,
               t.invoice_id, t.reverses_id, i.number as invoice_number   -- an invoice payment is a row per service; Today adds them back up
        from public.v_transactions t left join public.invoices i on i.id = t.invoice_id
        where t.deleted_at is null order by t.occurred_on desc, t.created_at desc limit 12) x),
    'recent_orders', (select coalesce(jsonb_agg(x), '[]') from (
        select o.id, o.code, o.name, o.client_id, o.client_name, o.status, o.total_value, o.outstanding, o.placed_on, o.expected_on, o.pieces
        from public.v_orders o where o.archived_at is null order by o.placed_on desc, o.created_at desc limit 5) x),
    'inventory', jsonb_build_object(
      'products', (select count(*) from public.products where archived_at is null),
      'for_sale', (select count(*) from public.products where archived_at is null and status = 'for_sale' and in_stock > 0),
      'in_stock', (select coalesce(sum(in_stock), 0) from public.products where archived_at is null and status = 'for_sale'),
      'stock_value', (select coalesce(sum(in_stock * price), 0) from public.products where archived_at is null and status = 'for_sale'),
      'pieces',   (select coalesce(sum(pieces), 0) from public.products where archived_at is null),
      'images',   (select count(*) from public.media m join public.products p on p.id = m.product_id where p.archived_at is null),
      'recent',   (select coalesce(jsonb_agg(x), '[]') from (
                     select p.id, p.name, p.product_type, p.colour, p.image_thumb from public.v_products p
                     where p.archived_at is null order by p.created_at desc limit 6) x))
  );
end $$;

-- ---------------------------------------------------------------- multi-row saves (atomic)
-- Saves an order and replaces its item list in one go. Items without "id" are added;
-- existing items left out of the list are removed.
create or replace function public.save_order(o jsonb, items jsonb default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare saved jsonb; oid uuid; keep uuid[] := '{}'; it jsonb; pos int := 0; r jsonb;
begin
  perform public.assert_member();
  saved := public.save_record('orders', o);
  oid := (saved ->> 'id')::uuid;
  if items is not null then
    for it in select * from jsonb_array_elements(items) loop
      pos := pos + 1;
      r := public.save_record('order_items', it || jsonb_build_object('order_id', oid, 'position', pos));
      keep := keep || (r ->> 'id')::uuid;
    end loop;
    delete from public.order_items where order_id = oid and not (id = any(keep));
  end if;
  return public.order_detail(oid);
end $$;

-- Saves a project and, optionally, its stages (matched by id or by position 1–8).
create or replace function public.save_project(p jsonb, stages jsonb default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare saved jsonb; pid uuid; s jsonb; sid uuid;
begin
  perform public.assert_member();
  saved := public.save_record('projects', p);
  pid := (saved ->> 'id')::uuid;
  if stages is not null then
    for s in select * from jsonb_array_elements(stages) loop
      sid := nullif(s ->> 'id', '')::uuid;
      if sid is null then
        select id into sid from public.project_stages where project_id = pid and position = (s ->> 'position')::int;
      end if;
      continue when sid is null;
      perform public.save_record('project_stages', (s - 'project_id' - 'position') || jsonb_build_object('id', sid));
    end loop;
  end if;
  return public.project_detail(pid);
end $$;

-- v9: stages are not set in stone. Add one after another, move it up or down, or remove it.
-- Positions stay 1..n with no gaps (shifted through a high range to respect the unique index).
create or replace function public.stage_add(after_id uuid, stage_name text, planned date default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare a public.project_stages; nid uuid;
begin
  perform public.assert_member();
  if btrim(coalesce(stage_name, '')) = '' then raise exception 'Give the stage a name.' using errcode = '22023'; end if;
  select * into a from public.project_stages where id = after_id for update;
  if not found then raise exception 'That stage no longer exists.' using errcode = 'P0002'; end if;
  perform 1 from public.project_stages where project_id = a.project_id for update;
  update public.project_stages set position = position + 10000 where project_id = a.project_id and position > a.position;
  update public.project_stages set position = position - 9999 where project_id = a.project_id and position > 10000;
  insert into public.project_stages (project_id, position, name, planned_date)
  values (a.project_id, a.position + 1, btrim(stage_name), planned) returning id into nid;
  return jsonb_build_object('id', nid, 'project_id', a.project_id);
end $$;

create or replace function public.stage_move(sid uuid, step int) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare a public.project_stages; b public.project_stages;
begin
  perform public.assert_member();
  select * into a from public.project_stages where id = sid for update;
  if not found then raise exception 'That stage no longer exists.' using errcode = 'P0002'; end if;
  select * into b from public.project_stages where project_id = a.project_id and position = a.position + sign(step)::int for update;
  if not found then return jsonb_build_object('moved', false); end if;
  update public.project_stages set position = -1 where id = a.id;
  update public.project_stages set position = a.position where id = b.id;
  update public.project_stages set position = b.position where id = a.id;
  return jsonb_build_object('moved', true);
end $$;

-- Removing a stage keeps its photos and notes: they move to the stage before it (or after, for the first).
create or replace function public.stage_remove(sid uuid) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare a public.project_stages; keep uuid; n int;
begin
  perform public.assert_member();
  select * into a from public.project_stages where id = sid for update;
  if not found then raise exception 'That stage no longer exists.' using errcode = 'P0002'; end if;
  select count(*) into n from public.project_stages where project_id = a.project_id;
  if n <= 1 then raise exception 'A project needs at least one stage.' using errcode = '22023'; end if;
  select id into keep from public.project_stages where project_id = a.project_id and position < a.position order by position desc limit 1;
  if keep is null then
    select id into keep from public.project_stages where project_id = a.project_id and position > a.position order by position limit 1;
  end if;
  update public.media set stage_id = keep where stage_id = a.id;
  if nullif(btrim(coalesce(a.notes, '')), '') is not null then
    update public.project_stages set notes = concat_ws(E'\n\n', nullif(btrim(coalesce(notes, '')), ''), a.name || ': ' || a.notes) where id = keep;
  end if;
  delete from public.project_stages where id = a.id;
  update public.project_stages set position = position + 10000 where project_id = a.project_id and position > a.position;
  update public.project_stages set position = position - 10001 where project_id = a.project_id and position > 10000;
  return jsonb_build_object('removed', true, 'moved_to', keep);
end $$;

-- v11: turn a project's photos into Gallery pieces with status Commission, linked to the project.
-- one_each: one piece per photo; otherwise one piece with all the photos. The photos are shared, not copied:
-- the new media rows point at the same files.
create or replace function public.pieces_from_photos(pid uuid, media_ids uuid[], one_each boolean default true, label text default 'sample')
returns jsonb language plpgsql security invoker set search_path = public as $$
declare pj public.projects; m public.media; prod uuid; first_media uuid; n int; made int := 0; ids uuid[] := '{}';
begin
  perform public.assert_member();
  select * into pj from public.projects where id = pid;
  if not found then raise exception 'Project not found.' using errcode = 'P0002'; end if;
  if coalesce(array_length(media_ids, 1), 0) = 0 then raise exception 'Choose at least one photo.' using errcode = '22023'; end if;
  select count(*) into n from public.products where project_id = pid;
  for m in select x.* from public.media x left join public.project_stages st on st.id = x.stage_id
           where x.id = any(media_ids) and x.project_id = pid order by st.position nulls last, x.position, x.created_at loop
    if prod is null or one_each then
      n := n + 1;
      insert into public.products (name, status, in_stock, pieces, project_id, made_on)
      values (format('%s – %s %s', pj.name, coalesce(nullif(btrim(label), ''), 'piece'), n), 'commission', 0, 1, pid, public.studio_today())
      returning id into prod;
      ids := ids || prod; made := made + 1; first_media := null;
    end if;
    insert into public.media (kind, path, thumb_path, width, height, mime, product_id, position)
    values ('product', m.path, m.thumb_path, m.width, m.height, m.mime, prod, (select count(*) from public.media where product_id = prod))
    returning id into first_media;
    update public.products set primary_media_id = coalesce(primary_media_id, first_media) where id = prod;
  end loop;
  return jsonb_build_object('count', made, 'ids', to_jsonb(ids));
end $$;

-- Photos can be shared (a stage photo that is also a Gallery piece). Before deleting files, ask which are still used.
create or replace function public.paths_in_use(paths text[]) returns text[]
language sql stable security invoker set search_path = public as $$
  select coalesce(array_agg(distinct p), '{}') from unnest(paths) p
  where exists (select 1 from public.media m where m.path = p or m.thumb_path = p);
$$;

-- Records a sale from Inventory in one step: the payment in Finance and the stock change.
create or replace function public.sell_piece(pid uuid, qty int, unit_price numeric, method text default 'upi',
  client uuid default null, person text default null, sold_on date default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare p public.products; t jsonb; cat int;
begin
  perform public.assert_member();
  select * into p from public.products where id = pid for update;
  if p.id is null then raise exception 'Piece not found.' using errcode = 'P0002'; end if;
  if qty is null or qty < 1 then raise exception 'Sell at least one piece.' using errcode = '23514'; end if;
  if qty > p.in_stock then raise exception 'Only % in the studio.', p.in_stock using errcode = '23514'; end if;
  if unit_price is null or unit_price <= 0 then raise exception 'Enter the price.' using errcode = '23514'; end if;
  select id into cat from public.categories where kind = 'income' and name = 'Product sale';
  t := public.save_record('transactions', jsonb_build_object('direction', 'in', 'amount', (qty * unit_price)::text,
        'occurred_on', coalesce(sold_on, public.studio_today()), 'method', coalesce(method, 'upi'), 'client_id', client,
        'person_name', person, 'category_id', cat, 'product_id', pid, 'quantity', qty,
        'description', qty || ' × ' || p.name));
  update public.products set in_stock = in_stock - qty, status = case when in_stock - qty = 0 then 'sold' else status end where id = pid;
  return t;
end $$;

-- Full export of every table (Settings → Download backup).
create or replace function public.export_all() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return jsonb_build_object(
    'exported_at', now(), 'version', 1,
    'clients', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.clients x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.projects x),
    'project_stages', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_stages x),
    'orders', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.orders x),
    'order_items', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.order_items x),
    'products', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.products x),
    'media', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.media x),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.transactions x),
    'product_types', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.product_types x),
    'categories', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.categories x),
    'firings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.firings x),
    'invoices', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.invoices x),
    'todos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.todos x),
    'saved_tips', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.saved_tips x),
    'saved_pieces', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.saved_pieces x),
    'project_order_items', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_order_items x),
    'product_client_prices', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.product_client_prices x)
  );
end $$;


-- ================================================================ v4: Me tab
-- Kiln firing log and invoices. Re-runnable like the rest of this file.

create table if not exists public.firings (
  id          uuid primary key default gen_random_uuid(),
  fired_on    date not null default public.studio_today(),
  firing_no   text,
  firing_type text not null check (firing_type in ('bisque','glaze','on_glaze')),
  cone        text,
  speed       text check (speed in ('fast','medium','medium_slow','slow')),
  preheat_min int check (preheat_min is null or preheat_min >= 0),
  hold_min    int check (hold_min is null or hold_min >= 0),
  firing_min  int check (firing_min is null or firing_min >= 0),
  earned      numeric(12,2) check (earned is null or earned >= 0),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index if not exists firings_date on public.firings (fired_on desc) where deleted_at is null;
drop trigger if exists firings_touch on public.firings;
create trigger firings_touch before update on public.firings for each row execute function public.touch_updated_at();

create table if not exists public.invoices (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique check (btrim(number) <> ''),
  kind           text not null default 'services' check (kind in ('products','services')),
  client_id      uuid references public.clients(id) on delete set null,
  bill_name      text not null check (btrim(bill_name) <> ''),
  bill_lines     text,
  issued_on      date not null default public.studio_today(),
  created_on     date not null default public.studio_today(),
  sent_on        date,
  status         text not null default 'created' check (status in ('created','sent','paid')),
  paid_on        date,
  paid_method    text check (paid_method in ('upi','cash','card','bank')),
  sections       jsonb not null default '[]',
  charges        jsonb not null default '[]',
  note           text,
  total          numeric(12,2) not null default 0,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists invoices_issued on public.invoices (issued_on desc) where deleted_at is null;
alter table public.transactions add column if not exists invoice_id uuid references public.invoices(id) on delete set null;

-- line amount = flat amount if given, else qty × rate (to the paisa)
create or replace function public.invoice_total(sections jsonb, charges jsonb) returns numeric
language sql immutable set search_path = public as $$
  select coalesce((select sum(coalesce(nullif(it ->> 'amount', '')::numeric,
                                        round(coalesce(nullif(it ->> 'qty', '')::numeric, 0) * coalesce(nullif(it ->> 'rate', '')::numeric, 0), 2)))
                   from jsonb_array_elements(coalesce(sections, '[]')) sec, jsonb_array_elements(coalesce(sec -> 'items', '[]')) it), 0)
       + coalesce((select sum(coalesce(nullif(c ->> 'amount', '')::numeric, 0)) from jsonb_array_elements(coalesce(charges, '[]')) c), 0)
$$;

create or replace function public.invoice_prepare() returns trigger
language plpgsql set search_path = public as $$
begin
  new.number := upper(btrim(new.number));
  new.total := public.invoice_total(new.sections, new.charges);
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists invoices_prepare on public.invoices;
create trigger invoices_prepare before insert or update on public.invoices for each row execute function public.invoice_prepare();

-- Editing an invoice keeps its payments' name and client in step. The amounts, dates and methods of
-- money already received are facts and never change because the bill was edited.
create or replace function public.invoice_sync_payment() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.client_id, new.bill_name, new.number) is distinct from (old.client_id, old.bill_name, old.number) then
    update public.transactions set client_id = new.client_id, person_name = new.bill_name, description = 'Invoice ' || new.number
    where invoice_id = new.id and reverses_id is null and deleted_at is null;
  end if;
  if new.total is distinct from old.total then perform public.invoice_refresh(new.id); end if;
  return null;
end $$;
drop trigger if exists invoices_sync on public.invoices;
create trigger invoices_sync after update on public.invoices for each row execute function public.invoice_sync_payment();

-- Created → Sent → Part paid → Paid. Moving to Paid records the amount still due as a payment.
-- Moving back reverses the payments with visible reversal entries; nothing is deleted.
create or replace function public.invoice_status(iid uuid, new_status text, on_date date default null, pay_method text default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare inv public.invoices; d date := coalesce(on_date, public.studio_today()); due numeric; t record;
begin
  perform public.assert_member();
  select * into inv from public.invoices where id = iid and deleted_at is null for update;
  if not found then raise exception 'That invoice no longer exists.' using errcode = 'P0002'; end if;
  if new_status not in ('created','sent','paid') then raise exception 'Unknown status %', new_status; end if;

  if new_status = 'paid' then
    due := inv.total - public.invoice_received(iid);
    if due > 0 then perform public.invoice_payment(iid, due, d, pay_method); end if;
    update public.invoices set sent_on = coalesce(sent_on, d) where id = iid;
  else
    -- reverse every payment that still stands
    for t in select x.id from public.transactions x
             where x.invoice_id = iid and x.deleted_at is null and x.reverses_id is null
               and not exists (select 1 from public.transactions r where r.reverses_id = x.id and r.deleted_at is null) loop
      perform public.reverse_transaction(t.id, 'Invoice moved back to ' || case new_status when 'sent' then 'Sent' else 'Created' end);
    end loop;
    update public.invoices set
      sent_on = case when new_status = 'sent' then coalesce(on_date, sent_on, d) else null end
    where id = iid;
  end if;
  perform public.invoice_refresh(iid);
  return (select to_jsonb(i) from public.invoices i where id = iid);
end $$;

create or replace function public.me_data() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return jsonb_build_object(
    'firings', (select coalesce(jsonb_agg(to_jsonb(f) order by f.fired_on desc, f.created_at desc), '[]') from public.firings f where f.deleted_at is null),
    'invoices', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('client_name', c.name) order by i.issued_on desc, i.number desc), '[]')
                 from public.invoices i left join public.clients c on c.id = i.client_id where i.deleted_at is null),
    'numbers', (select coalesce(jsonb_agg(number), '[]') from public.invoices)
  );
end $$;


-- ================================================================ v5: to-do list
-- A to-do can be linked to something it finishes: a project stage, sending an
-- invoice, an invoice's payment, or a kiln firing. Ticking it makes that change;
-- making the change elsewhere ticks it.

create table if not exists public.todos (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (btrim(title) <> ''),
  notes            text,
  due_on           date,
  done_at          timestamptz,
  link_kind        text check (link_kind in ('stage','invoice_sent','invoice_paid','firing')),
  project_stage_id uuid references public.project_stages(id) on delete set null,
  invoice_id       uuid references public.invoices(id) on delete set null,
  firing_type      text check (firing_type in ('bisque','glaze','on_glaze')),
  client_id        uuid references public.clients(id) on delete set null,
  link_prev        jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index if not exists todos_open on public.todos (due_on nulls last, created_at) where deleted_at is null and done_at is null;
drop trigger if exists todos_touch on public.todos;
create trigger todos_touch before update on public.todos for each row execute function public.touch_updated_at();

create or replace function public.todo_list() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(q.x order by q.done, q.due_on nulls last, q.created_at), '[]') from (
    select to_jsonb(t) || jsonb_build_object(
             'done', t.done_at is not null,
             'stage_name', st.name, 'stage_status', st.status, 'project_id', st.project_id, 'project_name', pr.name,
             'invoice_number', i.number, 'invoice_status', i.status, 'invoice_total', i.total, 'invoice_bill_name', i.bill_name,
             'client_name', c.name) as x,
           t.done_at is not null as done, t.due_on, t.created_at
    from public.todos t
    left join public.project_stages st on st.id = t.project_stage_id
    left join public.projects pr on pr.id = st.project_id
    left join public.invoices i on i.id = t.invoice_id
    left join public.clients c on c.id = t.client_id
    where t.deleted_at is null and (t.done_at is null or t.done_at > now() - interval '30 days')) q);
end $$;

-- Tick or untick. Ticking applies the linked change and remembers what it was before,
-- so unticking (or Undo) puts it back. A payment brings its date and method.
create or replace function public.todo_check(tid uuid, done boolean, on_date date default null, pay_method text default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare t public.todos; st public.project_stages; inv public.invoices; changed text; prev jsonb; nid uuid;
begin
  perform public.assert_member();
  select * into t from public.todos where id = tid and deleted_at is null for update;
  if not found then raise exception 'That to-do no longer exists.' using errcode = 'P0002'; end if;

  if done then
    if t.link_kind = 'stage' and t.project_stage_id is not null then
      select * into st from public.project_stages where id = t.project_stage_id;
      if found and st.status <> 'completed' then
        prev := jsonb_build_object('stage_status', st.status);
        update public.project_stages set status = 'completed' where id = st.id;
        -- the next stage starts, as it does on the project page
        update public.project_stages set status = 'in_progress'
          where id = (select x.id from public.project_stages x where x.project_id = st.project_id and x.position > st.position
                        and x.status not in ('completed','skipped') order by x.position limit 1) and status = 'not_started'
          returning id into nid;
        if nid is not null then prev := prev || jsonb_build_object('next_id', nid); end if;
        changed := format('%s marked done in %s', st.name, (select name from public.projects where id = st.project_id))
          || coalesce('; ' || (select x.name from public.project_stages x where x.id = nid) || ' started', '');
      end if;
    elsif t.link_kind in ('invoice_sent','invoice_paid') and t.invoice_id is not null then
      select * into inv from public.invoices where id = t.invoice_id and deleted_at is null;
      if found then
        prev := jsonb_build_object('invoice_status', inv.status, 'sent_on', inv.sent_on);
        if t.link_kind = 'invoice_sent' and inv.status = 'created' then
          perform public.invoice_status(inv.id, 'sent', on_date);
          changed := format('%s marked as sent', inv.number);
        elsif t.link_kind = 'invoice_paid' and inv.status <> 'paid' then
          perform public.invoice_status(inv.id, 'paid', on_date, pay_method);
          changed := format('%s paid; added to Finance', inv.number);
        else prev := null;
        end if;
      end if;
    end if;
    update public.todos set done_at = now(), link_prev = prev where id = tid;
  else
    prev := t.link_prev;
    if prev ? 'stage_status' then
      select * into st from public.project_stages where id = t.project_stage_id;
      if found then
        if prev ? 'next_id' then
          update public.project_stages set status = 'not_started' where id = (prev ->> 'next_id')::uuid and status = 'in_progress';
        elsif prev ? 'next_started' then
          update public.project_stages set status = 'not_started'
            where project_id = st.project_id and position = st.position + 1 and status = 'in_progress';
        end if;
        update public.project_stages set status = prev ->> 'stage_status' where id = st.id;
        changed := format('%s reopened', st.name);
      end if;
    elsif prev ? 'invoice_status' then
      select * into inv from public.invoices where id = t.invoice_id;
      if found then
        perform public.invoice_status(inv.id, prev ->> 'invoice_status');
        update public.invoices set sent_on = (prev ->> 'sent_on')::date where id = inv.id;
        changed := format('%s back to %s', inv.number, case prev ->> 'invoice_status' when 'created' then 'created' else 'sent' end);
      end if;
    end if;
    update public.todos set done_at = null, link_prev = null where id = tid;
  end if;
  return jsonb_build_object('changed', changed);
end $$;

-- The other direction: finishing the stage or sending/paying the invoice anywhere ticks the to-do.
create or replace function public.todos_follow_stage() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.todos set done_at = now() where project_stage_id = new.id and link_kind = 'stage' and done_at is null and deleted_at is null;
  end if;
  return null;
end $$;
drop trigger if exists stages_todos on public.project_stages;
create trigger stages_todos after update on public.project_stages for each row execute function public.todos_follow_stage();

create or replace function public.todos_follow_invoice() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('sent','paid') then
    update public.todos set done_at = now()
    where invoice_id = new.id and done_at is null and deleted_at is null
      and (link_kind = 'invoice_sent' or (link_kind = 'invoice_paid' and new.status = 'paid'));
  end if;
  return null;
end $$;
drop trigger if exists invoices_todos on public.invoices;
create trigger invoices_todos after update on public.invoices for each row execute function public.todos_follow_invoice();

-- ---------------------------------------------------------------- v6: kiln cones are 04, 06, 6 and 018
alter table public.firings drop constraint if exists firings_cone_check;
update public.firings set cone = '04' where cone = '4';   -- cone 4 was never one of the studio's cones
alter table public.firings add constraint firings_cone_check check (cone in ('04','06','6','018'));

-- ---------------------------------------------------------------- v6: payments from people who aren't clients yet
-- Money received from a typed name becomes that client's payment: linked to the client with the
-- same name, or a new client made with just the name. Runs on every schema run; safe to repeat.
do $$
declare r record; cid uuid;
begin
  for r in select distinct on (lower(btrim(person_name))) btrim(person_name) as nm
           from public.transactions
           where direction = 'in' and client_id is null and deleted_at is null and coalesce(btrim(person_name), '') <> ''
  loop
    select id into cid from public.clients where lower(btrim(name)) = lower(r.nm) and archived_at is null order by created_at limit 1;
    if cid is null then insert into public.clients (name) values (r.nm) returning id into cid; end if;
    update public.transactions set client_id = cid
      where direction = 'in' and client_id is null and deleted_at is null and lower(btrim(person_name)) = lower(r.nm);
  end loop;
end $$;

-- ================================================================ v7: dependable money, numbering, backups
-- Safe to re-run. Nothing here deletes or rewrites existing records.

-- ---- schema version: the app checks this and asks for an update if the database is older than it needs
create table if not exists public.schema_info (
  id         int primary key default 1 check (id = 1),
  version    int not null,
  applied_at timestamptz not null default now()
);
insert into public.schema_info (id, version) values (1, 15)
on conflict (id) do update set version = greatest(public.schema_info.version, excluded.version), applied_at = now();
create or replace function public.schema_version() returns int
language sql stable security invoker set search_path = public as $$ select version from public.schema_info where id = 1 $$;

-- ---- reversals: money is corrected by a visible opposite entry, never by deleting it
alter table public.transactions add column if not exists reverses_id uuid references public.transactions(id) on delete restrict;
alter table public.transactions drop constraint if exists transactions_amount_check;
alter table public.transactions add constraint transactions_amount_check
  check (amount > 0 or (amount < 0 and reverses_id is not null));
create unique index if not exists transactions_one_reversal on public.transactions (reverses_id) where reverses_id is not null and deleted_at is null;

create or replace function public.reverse_transaction(tid uuid, reason text default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare t public.transactions; r public.transactions;
begin
  perform public.assert_member();
  select * into t from public.transactions where id = tid and deleted_at is null for update;
  if not found then raise exception 'That transaction no longer exists.' using errcode = 'P0002'; end if;
  if t.reverses_id is not null then raise exception 'This is already a reversal.'; end if;
  if exists (select 1 from public.transactions x where x.reverses_id = tid and x.deleted_at is null) then
    raise exception 'This transaction has already been reversed.';
  end if;
  insert into public.transactions (direction, amount, occurred_on, method, person_name, client_id, project_id, order_id,
                                   category_id, description, notes, invoice_id, reverses_id)
  values (t.direction, -t.amount, public.studio_today(), t.method, t.person_name, t.client_id, t.project_id, t.order_id,
          t.category_id, 'Reversal of ' || t.code || coalesce(' · ' || t.description, ''), reason, t.invoice_id, t.id)
  returning * into r;
  return to_jsonb(r);
end $$;

-- ---- invoices take several payments: advance, instalments, balance
alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices add constraint invoices_status_check check (status in ('created','sent','part_paid','paid'));

create or replace function public.invoice_received(iid uuid) returns numeric
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(amount), 0) from public.transactions where invoice_id = iid and direction = 'in' and deleted_at is null
$$;

-- Works out status, paid date and method from the payments themselves.
create or replace function public.invoice_refresh(iid uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare inv public.invoices; got numeric; last public.transactions; st text;
begin
  select * into inv from public.invoices where id = iid;
  if not found then return; end if;
  got := public.invoice_received(iid);
  select * into last from public.transactions where invoice_id = iid and direction = 'in' and deleted_at is null and amount > 0
    and not exists (select 1 from public.transactions r where r.reverses_id = transactions.id and r.deleted_at is null)
    order by occurred_on desc, created_at desc limit 1;
  st := case when inv.total > 0 and got >= inv.total then 'paid'
             when got > 0 then 'part_paid'
             when inv.sent_on is not null then 'sent' else 'created' end;
  update public.invoices set status = st,
    paid_on = case when st = 'paid' then last.occurred_on end,
    paid_method = case when st in ('paid','part_paid') then last.method end,
    transaction_id = last.id
  where id = iid and (status, paid_on, paid_method, transaction_id)
    is distinct from (st, case when st = 'paid' then last.occurred_on end, case when st in ('paid','part_paid') then last.method end, last.id);
end $$;

-- Any change to an invoice's payments, made anywhere in the app, updates the invoice.
create or replace function public.transactions_follow_invoice() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') and old.invoice_id is not null then perform public.invoice_refresh(old.invoice_id); end if;
  if tg_op in ('INSERT','UPDATE') and new.invoice_id is not null and new.invoice_id is distinct from old.invoice_id then perform public.invoice_refresh(new.invoice_id); end if;
  if tg_op = 'INSERT' and new.invoice_id is not null then perform public.invoice_refresh(new.invoice_id); end if;
  return null;
end $$;
drop trigger if exists transactions_invoice on public.transactions;
create trigger transactions_invoice after insert or update or delete on public.transactions
  for each row execute function public.transactions_follow_invoice();

-- Record a payment against an invoice. Refuses more than is still due.
create or replace function public.invoice_payment(iid uuid, amount numeric, on_date date default null, pay_method text default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare inv public.invoices; due numeric; t public.transactions;
begin
  perform public.assert_member();
  select * into inv from public.invoices where id = iid and deleted_at is null for update;   -- one payment at a time per invoice
  if not found then raise exception 'That invoice no longer exists.' using errcode = 'P0002'; end if;
  if amount is null or amount <= 0 then raise exception 'Enter an amount above zero.'; end if;
  due := inv.total - public.invoice_received(iid);
  if amount > due + 0.005 then raise exception 'Only % is still due on %.', to_char(due, 'FM99,99,99,990.00'), inv.number; end if;
  insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id)
  values ('in', round(amount, 2), coalesce(on_date, public.studio_today()), coalesce(pay_method, 'upi'), inv.client_id, inv.bill_name,
          'Invoice ' || inv.number, iid)
  returning * into t;
  update public.invoices set sent_on = coalesce(sent_on, t.occurred_on) where id = iid;
  perform public.invoice_refresh(iid);
  return (select to_jsonb(i) || jsonb_build_object('received', public.invoice_received(iid)) from public.invoices i where id = iid);
end $$;

-- ---- invoice numbers are handed out by the database: PS-YYMM-NNN, counting through the financial year
create table if not exists public.invoice_number_floor (fy int primary key, last_no int not null);
insert into public.invoice_number_floor values (2026, 5) on conflict (fy) do nothing;   -- PS-2611-005 was issued before the app

create or replace function public.next_invoice_number(on_date date default null) returns text
language plpgsql stable security invoker set search_path = public as $$
declare d date := coalesce(on_date, public.studio_today());
        v_fy int := case when extract(month from d) >= 4 then extract(year from d)::int else extract(year from d)::int - 1 end;
        n int;
begin
  select greatest(coalesce(max(substring(number from '^PS-\d{4}-(\d+)$')::int), 0),
                  coalesce((select f.last_no from public.invoice_number_floor f where f.fy = v_fy), 0))
    into n
  from public.invoices
  where number ~ '^PS-\d{4}-\d+$'
    and (case when substring(number from 6 for 2)::int >= 4 then 2000 + substring(number from 4 for 2)::int
              else 1999 + substring(number from 4 for 2)::int end) = v_fy;
  return 'PS-' || to_char(d, 'YYMM') || '-' || lpad((n + 1)::text, 3, '0');
end $$;

-- An invoice saved without a number gets the next one, under a lock so two saves can't take the same number.
create or replace function public.invoice_prepare() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.number is null or btrim(new.number) = '' or upper(btrim(new.number)) = 'AUTO' then
    perform pg_advisory_xact_lock(hashtext('invoice_number'));
    new.number := public.next_invoice_number(new.issued_on);
  end if;
  new.number := upper(btrim(new.number));
  new.total := public.invoice_total(new.sections, new.charges);
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
alter table public.invoices alter column number drop not null;   -- blank on the way in; the trigger fills it
alter table public.invoices drop constraint if exists invoices_number_check;
alter table public.invoices add constraint invoices_number_check check (number is not null and btrim(number) <> '');

-- me_data: how much each invoice has received, and the next number
create or replace function public.me_data() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return jsonb_build_object(
    'firings', (select coalesce(jsonb_agg(to_jsonb(f) order by f.fired_on desc, f.created_at desc), '[]') from public.firings f where f.deleted_at is null),
    'invoices', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('client_name', c.name, 'received', public.invoice_received(i.id))
                   order by i.issued_on desc, i.number desc), '[]')
                 from public.invoices i left join public.clients c on c.id = i.client_id where i.deleted_at is null),
    'numbers', (select coalesce(jsonb_agg(number), '[]') from public.invoices),
    'next_number', public.next_invoice_number()
  );
end $$;

-- existing invoices: work out their status from their payments once
do $$ declare r record; begin
  for r in select id from public.invoices loop perform public.invoice_refresh(r.id); end loop;
end $$;

-- ---- firings that earned money show up in Finance (v8)
-- A firing with an amount earned gets its own money-received entry, kept in step with the firing.
-- Taking the amount off, or unticking "Add to Finance", reverses that entry (it stays visible).
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'firings' and column_name = 'to_finance') then
    alter table public.firings add column to_finance boolean not null default true;
    update public.firings set to_finance = false;   -- firings logged before this: their money may already be in Finance by hand
  end if;
end $$;
alter table public.firings add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.firings add column if not exists person_name text;
alter table public.firings add column if not exists pay_method text;
alter table public.firings add column if not exists transaction_id uuid references public.transactions(id) on delete set null;
alter table public.transactions add column if not exists firing_id uuid references public.firings(id) on delete set null;

create or replace function public.firing_finance() returns trigger
language plpgsql set search_path = public as $$
declare t public.transactions; cat bigint; what text;
begin
  if pg_trigger_depth() > 1 then return null; end if;       -- our own update of transaction_id below
  what := case new.firing_type when 'bisque' then 'Bisque firing' when 'glaze' then 'Glaze firing' else 'On-glaze firing' end;
  if new.transaction_id is not null then
    select * into t from public.transactions where id = new.transaction_id and deleted_at is null
      and not exists (select 1 from public.transactions x where x.reverses_id = transactions.id and x.deleted_at is null);
  end if;

  if new.deleted_at is null and new.to_finance and coalesce(new.earned, 0) > 0 then
    if t.id is null then
      select id into cat from public.categories where kind = 'income' and lower(name) = lower(case new.firing_type when 'bisque' then 'Bisque Firing' else 'Glaze Firing' end);
      insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, category_id, description, firing_id)
      values ('in', new.earned, new.fired_on, coalesce(new.pay_method, 'upi'), new.client_id, new.person_name, cat,
              what || coalesce(' no. ' || nullif(btrim(new.firing_no), ''), ''), new.id)
      returning * into t;
      update public.firings set transaction_id = t.id where id = new.id;
    elsif (t.amount, t.occurred_on, t.method, t.client_id, t.person_name) is distinct from
          (new.earned, new.fired_on, coalesce(new.pay_method, t.method), new.client_id, new.person_name) then
      update public.transactions set amount = new.earned, occurred_on = new.fired_on, method = coalesce(new.pay_method, method),
        client_id = new.client_id, person_name = new.person_name
      where id = t.id;
    end if;
  elsif t.id is not null and (not new.to_finance or coalesce(new.earned, 0) = 0) then
    perform public.reverse_transaction(t.id, 'Firing amount removed');
    update public.firings set transaction_id = null where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists firings_finance on public.firings;

-- ---- v10: firing earnings stay in Kiln firings only; nothing goes to Finance.
-- The money-received entries made from firings (and any reversals of them) are removed from Finance.
alter table public.firings alter column to_finance set default false;
do $$ begin
  update public.transactions set deleted_at = now()
   where deleted_at is null
     and (firing_id is not null or reverses_id in (select x.id from public.transactions x where x.firing_id is not null));
  update public.firings set transaction_id = null, to_finance = false where transaction_id is not null or to_finance;
end $$;

-- ================================================================ v16: pieces from parulsao.com
-- A daily job (.github/workflows/studio-website-sync.yml) reads Parul's website and keeps one row per
-- product here (only what the app's piece fields hold: name, type, size, clay, colour, price, stock), with its photos copied into the private "studio" bucket under website/<slug>/.
-- Nothing is added to the inventory on its own: the app shows these pieces in the Gallery and suggests
-- the unsold ones in Inventory, where one tap turns a suggestion into a real piece.
create table if not exists public.website_pieces (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  url           text not null,
  name          text not null check (btrim(name) <> ''),
  product_type  text,
  pieces        int not null default 1 check (pieces >= 1),
  width_cm      numeric(8,2),
  height_cm     numeric(8,2),
  length_cm     numeric(8,2),
  volume_ml     numeric(10,2),
  clay_type     text,
  colour        text,
  price         numeric(12,2) check (price >= 0),
  sale_price    numeric(12,2) check (sale_price >= 0),
  availability  text not null default 'in_stock' check (availability in ('in_stock','sold_out','pre_order')),
  stock_qty     int check (stock_qty >= 0),
  images        jsonb not null default '[]',   -- [{path, thumb_path, width, height, src}]
  first_seen    timestamptz not null default now(),
  last_seen     timestamptz not null default now(),
  removed_at    timestamptz,                    -- gone from the website
  product_id    uuid references public.products(id) on delete set null,   -- added to the inventory as this piece
  dismissed_at  timestamptz,                    -- "not for the inventory"
  updated_at    timestamptz not null default now()
);
create index if not exists website_pieces_product_idx on public.website_pieces(product_id);

-- The sync job's only way in (service key). Updates what the website says; never touches
-- product_id or dismissed_at, which are Parul's choices. full = the whole site was read, so
-- anything missing has been taken off the website.
create or replace function public.website_sync(items jsonb, full_run boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare it jsonb; n_new int := 0; n_upd int := 0; n_gone int := 0; seen text[] := '{}'; was boolean;
begin
  for it in select * from jsonb_array_elements(coalesce(items, '[]')) loop
    continue when coalesce(btrim(it ->> 'slug'), '') = '' or coalesce(btrim(it ->> 'name'), '') = '';
    seen := seen || (it ->> 'slug');
    select true into was from public.website_pieces where slug = it ->> 'slug';
    insert into public.website_pieces as w (slug, url, name, product_type, pieces,
      width_cm, height_cm, length_cm, volume_ml, clay_type, colour, price, sale_price, availability, stock_qty, images)
    values (it ->> 'slug', it ->> 'url', btrim(it ->> 'name'), nullif(it ->> 'product_type', ''),
      greatest(coalesce((it ->> 'pieces')::int, 1), 1),
      (it ->> 'width_cm')::numeric, (it ->> 'height_cm')::numeric, (it ->> 'length_cm')::numeric, (it ->> 'volume_ml')::numeric,
      nullif(it ->> 'clay_type', ''), nullif(it ->> 'colour', ''), (it ->> 'price')::numeric, (it ->> 'sale_price')::numeric,
      coalesce(nullif(it ->> 'availability', ''), 'in_stock'), (it ->> 'stock_qty')::int,
      case when jsonb_typeof(it -> 'images') = 'array' then it -> 'images' else '[]'::jsonb end)
    on conflict (slug) do update set url = excluded.url, name = excluded.name,
      product_type = excluded.product_type, pieces = excluded.pieces,
      width_cm = excluded.width_cm, height_cm = excluded.height_cm, length_cm = excluded.length_cm,
      volume_ml = excluded.volume_ml, clay_type = excluded.clay_type, colour = excluded.colour, price = excluded.price,
      sale_price = excluded.sale_price, availability = excluded.availability, stock_qty = excluded.stock_qty,
      -- keep the photos already copied if this run couldn't fetch any
      images = case when jsonb_array_length(excluded.images) > 0 then excluded.images else w.images end,
      last_seen = now(), removed_at = null, updated_at = now();
    if coalesce(was, false) then n_upd := n_upd + 1; else n_new := n_new + 1; end if;
    was := null;
  end loop;
  if full_run and array_length(seen, 1) > 0 then
    update public.website_pieces set removed_at = now(), updated_at = now()
    where removed_at is null and not (slug = any(seen));
    get diagnostics n_gone = row_count;
  end if;
  return jsonb_build_object('new', n_new, 'updated', n_upd, 'removed', n_gone);
end $$;

-- The photos already copied for each page, so the sync job doesn't download them again (service key only).
create or replace function public.website_known() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(slug, images), '{}'::jsonb) from public.website_pieces
$$;

-- What the app shows. in_studio: already in the inventory (added from here, or a piece with the same name).
create or replace function public.website_list() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(w) || jsonb_build_object(
            'in_studio', coalesce(case when lp.archived_at is null then lp.id end,
                                  (select p.id from public.products p
                                   where p.archived_at is null and lower(btrim(p.name)) = lower(btrim(w.name))
                                   order by p.created_at limit 1)))
          order by w.first_seen desc, w.name), '[]')
          from public.website_pieces w
          left join public.products lp on lp.id = w.product_id
          where w.removed_at is null);
end $$;

-- One tap: the suggestion becomes a real piece, with the website's photos (shared, not copied).
create or replace function public.website_add(wid uuid, rec jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path = public as $$
declare w public.website_pieces; p jsonb; img jsonb; mid uuid; first_mid uuid; pos int := 0;
begin
  perform public.assert_member();
  select * into w from public.website_pieces where id = wid for update;
  if w.id is null then raise exception 'That website piece is no longer there.' using errcode = 'P0002'; end if;
  if w.product_id is not null and exists (select 1 from public.products where id = w.product_id and archived_at is null) then
    raise exception '% is already in the inventory.', w.name using errcode = '23505';
  end if;
  p := public.save_record('products', coalesce(rec, '{}'::jsonb) - 'id');
  for img in select * from jsonb_array_elements(w.images) loop
    continue when coalesce(img ->> 'path', '') = '';
    insert into public.media (kind, path, thumb_path, mime, width, height, position, product_id, caption)
    values ('product', img ->> 'path', nullif(img ->> 'thumb_path', ''), coalesce(nullif(img ->> 'mime', ''), 'image/jpeg'),
            (img ->> 'width')::int, (img ->> 'height')::int, pos, (p ->> 'id')::uuid, null)
    returning id into mid;
    first_mid := coalesce(first_mid, mid); pos := pos + 1;
  end loop;
  if first_mid is not null then
    update public.products set primary_media_id = first_mid where id = (p ->> 'id')::uuid;
  end if;
  update public.website_pieces set product_id = (p ->> 'id')::uuid, dismissed_at = null, updated_at = now() where id = wid;
  return (select to_jsonb(v) from public.v_products v where v.id = (p ->> 'id')::uuid);
end $$;

-- "Not for the inventory" (and its undo). The piece stays in the Gallery.
create or replace function public.website_dismiss(wid uuid, dismissed boolean default true) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare r jsonb;
begin
  perform public.assert_member();
  update public.website_pieces set dismissed_at = case when dismissed then now() else null end, updated_at = now()
  where id = wid returning to_jsonb(website_pieces) into r;
  if r is null then raise exception 'That website piece is no longer there.' using errcode = 'P0002'; end if;
  return r;
end $$;

-- website photos count as "in use" too, so deleting a piece's photo never removes the website copy
create or replace function public.paths_in_use(paths text[]) returns text[]
language sql stable security invoker set search_path = public as $$
  select coalesce(array_agg(distinct p), '{}') from unnest(paths) p
  where exists (select 1 from public.media m where m.path = p or m.thumb_path = p)
     or exists (select 1 from public.website_pieces w, jsonb_array_elements(w.images) i
                where i ->> 'path' = p or i ->> 'thumb_path' = p);
$$;

-- v17: Parul can delete a website piece from the Gallery. It stays hidden even when the nightly sync sees it again.
alter table public.website_pieces add column if not exists hidden_at timestamptz;
create or replace function public.website_hide(wid uuid, hidden boolean default true) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare r jsonb;
begin
  perform public.assert_member();
  update public.website_pieces set hidden_at = case when hidden then now() else null end, updated_at = now()
  where id = wid returning to_jsonb(website_pieces) into r;
  if r is null then raise exception 'That website piece is no longer there.' using errcode = 'P0002'; end if;
  return r;
end $$;
-- the list leaves out deleted ones (redefined here so it can see hidden_at)
create or replace function public.website_list() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(w) || jsonb_build_object(
            'in_studio', coalesce(case when lp.archived_at is null then lp.id end,
                                  (select p.id from public.products p
                                   where p.archived_at is null and lower(btrim(p.name)) = lower(btrim(w.name))
                                   order by p.created_at limit 1)))
          order by w.first_seen desc, w.name), '[]')
          from public.website_pieces w
          left join public.products lp on lp.id = w.product_id
          where w.removed_at is null and w.hidden_at is null);
end $$;

-- ---------------------------------------------------------------- v18: inspiration pieces Parul hearts on Today
create table if not exists public.saved_pieces (
  id         uuid primary key default gen_random_uuid(),
  object_id  text not null unique check (btrim(object_id) <> ''),   -- V&A object number
  title      text,
  artist     text,
  year       text,
  image      text,
  url        text,
  created_at timestamptz not null default now()
);
create or replace function public.piece_heart(piece jsonb, hearted boolean default true) returns jsonb
language plpgsql security invoker set search_path = public as $$
begin
  perform public.assert_member();
  if hearted then
    insert into public.saved_pieces (object_id, title, artist, year, image, url)
    values (btrim(piece->>'id'), piece->>'title', piece->>'artist', piece->>'year', piece->>'image', piece->>'url')
    on conflict (object_id) do nothing;
  else
    delete from public.saved_pieces where object_id = btrim(piece->>'id');
  end if;
  return jsonb_build_object('hearted', hearted);
end $$;
create or replace function public.saved_piece_list() returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', object_id, 'title', title, 'artist', artist, 'year', year,
    'image', image, 'url', url, 'saved_at', created_at) order by created_at desc), '[]') from public.saved_pieces;
$$;

-- ---------------------------------------------------------------- v20: invoice payments land in the right Finance category
insert into public.categories (kind, name, is_service, position) values ('income','Clay sale',false,8)
on conflict (kind, name) do nothing;

-- Which income category one invoice line belongs to, from its section and wording.
create or replace function public.invoice_line_category(sec jsonb, it jsonb) returns text
language sql immutable set search_path = public as $$
  -- the section's type when it has one (invoices made in the app), otherwise its title (older invoices)
  select case
    when k = 'clay' or (k = '' and (t ~* 'clay' or d ~* '\mclay\M')) then 'Clay sale'
    when k = 'products' or (k = '' and t ~* 'product') then 'Product sale'
    when k = 'open_studio' or (k = '' and (t ~* 'open studio' or d ~* 'open studio')) then 'Open Studio'
    -- before v20 "Glazing by studio" lines sat inside the Glaze usage section, so the line's own words decide first
    when k = 'glazing' or d ~* 'glazing' then 'Glazing'
    when k = 'glaze' or (k = '' and (t ~* 'glaze usage' or d ~* 'glaze usage')) then 'Glaze usage'
    when k = '' and t ~* 'glazing' then 'Glazing'
    when (k = 'firings' or (k = '' and (t ~* 'firing' or d ~* 'firing|kiln|preheat'))) and d ~* 'bisque' then 'Bisque Firing'
    when k = 'firings' or (k = '' and (t ~* 'firing' or d ~* 'firing|kiln|preheat')) then 'Glaze Firing'
    when d ~* 'workshop' or t ~* 'workshop' then 'Workshop'
    else 'Other' end
  from (select coalesce(sec->>'type','') as k, coalesce(sec->>'title','') as t, coalesce(it->>'description','') as d) x
$$;

-- Each category's share of an invoice: line totals, plus extra charges (shipping and the like) under Other.
create or replace function public.invoice_category_shares(iid uuid)
returns table (category_id int, share numeric)
language sql stable security invoker set search_path = public as $$
  with lines as (
    select public.invoice_line_category(sec, it) as cat,
           coalesce(nullif(it->>'amount','')::numeric,
                    round(coalesce(nullif(it->>'qty','')::numeric,0) * coalesce(nullif(it->>'rate','')::numeric,0), 2)) as amt
    from public.invoices i, jsonb_array_elements(coalesce(i.sections,'[]')) sec, jsonb_array_elements(coalesce(sec->'items','[]')) it
    where i.id = iid
    union all
    select 'Other', coalesce(nullif(c->>'amount','')::numeric, 0)
    from public.invoices i, jsonb_array_elements(coalesce(i.charges,'[]')) c where i.id = iid)
  select k.id, sum(l.amt) from lines l join public.categories k on k.kind = 'income' and k.name = l.cat
  group by k.id having sum(l.amt) > 0 order by sum(l.amt) desc
$$;

-- A payment on an invoice is split across those categories in proportion, so Finance shows what was earned
-- from firings, glazing, clay and so on. The last part takes any paisa left over from rounding.
create or replace function public.invoice_payment(iid uuid, amount numeric, on_date date default null, pay_method text default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare inv public.invoices; due numeric; d date; whole numeric; left_ numeric; part numeric; r record; n int; k int := 0;
begin
  perform public.assert_member();
  select * into inv from public.invoices where id = iid and deleted_at is null for update;   -- one payment at a time per invoice
  if not found then raise exception 'That invoice no longer exists.' using errcode = 'P0002'; end if;
  if amount is null or amount <= 0 then raise exception 'Enter an amount above zero.'; end if;
  due := inv.total - public.invoice_received(iid);
  if amount > due + 0.005 then raise exception 'Only % is still due on %.', to_char(due, 'FM99,99,99,990.00'), inv.number; end if;
  d := coalesce(on_date, public.studio_today());
  left_ := round(amount, 2);
  select sum(share), count(*) into whole, n from public.invoice_category_shares(iid);
  if coalesce(whole, 0) <= 0 then
    insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id, project_id)
    values ('in', left_, d, coalesce(pay_method, 'upi'), inv.client_id, inv.bill_name, 'Invoice ' || inv.number, iid, inv.project_id);
  else
    for r in select * from public.invoice_category_shares(iid) loop
      k := k + 1;
      part := case when k = n then left_ else round(round(amount, 2) * r.share / whole, 2) end;
      left_ := left_ - part;
      if part > 0 then
        insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id, category_id, project_id)
        values ('in', part, d, coalesce(pay_method, 'upi'), inv.client_id, inv.bill_name, 'Invoice ' || inv.number, iid, r.category_id, inv.project_id);
      end if;
    end loop;
  end if;
  update public.invoices set sent_on = coalesce(sent_on, d) where id = iid;
  perform public.invoice_refresh(iid);
  return (select to_jsonb(i) || jsonb_build_object('received', public.invoice_received(iid), 'amount', round(amount, 2)) from public.invoices i where id = iid);
end $$;

-- ---------------------------------------------------------------- v21: glaze usage is its own income, apart from glazing by studio
insert into public.categories (kind, name, is_service, position) values ('income','Glaze usage',true,5)
on conflict (kind, name) do nothing;

-- Invoice payments already filed under Glazing are re-shared between Glaze usage and Glazing by what the invoice
-- billed. A payment that has a Glaze usage line beside it was already done, so running this again changes nothing.
do $$
declare x record; gu numeric; gz numeric; part numeric; gu_id int; gz_id int;
begin
  select id into gu_id from public.categories where kind = 'income' and name = 'Glaze usage';
  select id into gz_id from public.categories where kind = 'income' and name = 'Glazing';
  for x in
    select t.* from public.transactions t
    where t.category_id = gz_id and t.invoice_id is not null and t.direction = 'in' and t.deleted_at is null and t.reverses_id is null
      and not exists (select 1 from public.transactions v where v.reverses_id = t.id and v.deleted_at is null)
      and not exists (select 1 from public.transactions o where o.invoice_id = t.invoice_id and o.occurred_on = t.occurred_on
                        and o.method = t.method and o.category_id = gu_id and o.deleted_at is null)
  loop
    select coalesce(sum(share) filter (where category_id = gu_id), 0), coalesce(sum(share) filter (where category_id = gz_id), 0)
      into gu, gz from public.invoice_category_shares(x.invoice_id);
    if gu <= 0 then continue; end if;
    if gz <= 0 then
      update public.transactions set category_id = gu_id where id = x.id;
    else
      part := round(x.amount * gu / (gu + gz), 2);
      update public.transactions set amount = x.amount - part where id = x.id;
      insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id, category_id)
      values ('in', part, x.occurred_on, x.method, x.client_id, x.person_name, x.description, x.invoice_id, gu_id);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- v22: put Glazing by studio back where it belongs
-- v21 filed "Glazing by studio" lines from older invoices as Glaze usage. For every invoice payment, re-share what
-- sits under Glaze usage and Glazing between the two by what the invoice billed. Same total; safe to run again.
do $$
declare g record; gu_id int; gz_id int; gu numeric; gz numeric; want_gu numeric; ids uuid[]; first_id uuid; second_id uuid;
begin
  select id into gu_id from public.categories where kind = 'income' and name = 'Glaze usage';
  select id into gz_id from public.categories where kind = 'income' and name = 'Glazing';
  for g in
    select t.invoice_id, t.occurred_on, t.method, sum(t.amount) as total,
           array_agg(t.id order by (t.category_id = gu_id) desc, t.created_at) as ids,
           (array_agg(t.client_id))[1] as client_id, (array_agg(t.person_name))[1] as person_name, (array_agg(t.description))[1] as description
    from public.transactions t
    where t.invoice_id is not null and t.category_id in (gu_id, gz_id) and t.direction = 'in' and t.deleted_at is null and t.reverses_id is null
      and not exists (select 1 from public.transactions v where v.reverses_id = t.id and v.deleted_at is null)
    group by t.invoice_id, t.occurred_on, t.method
  loop
    select coalesce(sum(share) filter (where category_id = gu_id), 0), coalesce(sum(share) filter (where category_id = gz_id), 0)
      into gu, gz from public.invoice_category_shares(g.invoice_id);
    if gu + gz <= 0 then continue; end if;
    want_gu := round(g.total * gu / (gu + gz), 2);
    first_id := g.ids[1]; second_id := g.ids[2];
    if want_gu > 0 and g.total - want_gu > 0 then
      update public.transactions set category_id = gu_id, amount = want_gu where id = first_id;
      if second_id is null then
        insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id, category_id)
        values ('in', g.total - want_gu, g.occurred_on, g.method, g.client_id, g.person_name, g.description, g.invoice_id, gz_id);
      else
        update public.transactions set category_id = gz_id, amount = g.total - want_gu where id = second_id;
      end if;
    else
      update public.transactions set category_id = case when want_gu > 0 then gu_id else gz_id end, amount = g.total where id = first_id;
      if second_id is not null then update public.transactions set deleted_at = now() where id = second_id; end if;
    end if;
    if array_length(g.ids, 1) > 2 then update public.transactions set deleted_at = now() where id = any(g.ids[3:]); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- v23: the project's final order sets what it's worth
-- The agreed total becomes the project's quoted value, so "₹X of ₹Y paid" and what's still due follow the order.
create or replace function public.project_order_total() returns trigger
language plpgsql security invoker set search_path = public as $$
declare pid uuid := coalesce(new.project_id, old.project_id); tot numeric;
begin
  select sum(quantity * coalesce(unit_price, 0)) into tot from public.project_order_items where project_id = pid;
  update public.projects set quoted = tot where id = pid;   -- v24: removing the last piece clears the value too
  return null;
end $$;
drop trigger if exists project_order_total on public.project_order_items;
create trigger project_order_total after insert or update or delete on public.project_order_items
  for each row execute function public.project_order_total();
drop trigger if exists touch_project_order_items on public.project_order_items;
create trigger touch_project_order_items before update on public.project_order_items
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- v24: an empty final order means nothing is owed
-- Projects made since v19 only get a value from their final order, so one with no pieces left has none.
update public.projects p set quoted = null
where p.quoted is not null and p.created_at >= '2026-12-13'
  and not exists (select 1 from public.project_order_items i where i.project_id = p.id);

-- ---------------------------------------------------------------- v25: client prices, and final photos straight to the Gallery
alter table public.products add column if not exists from_final boolean not null default false;   -- the project's Gallery piece
-- v25: a piece can have its own price for each client
create table if not exists public.product_client_prices (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  client_id  uuid not null references public.clients(id) on delete cascade,
  price      numeric(12,2) not null check (price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, client_id)
);

-- Replace a piece's client prices with the list given: [{client_id, price}].
create or replace function public.save_client_prices(pid uuid, rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
begin
  perform public.assert_member();
  delete from public.product_client_prices where product_id = pid
    and client_id not in (select (r->>'client_id')::uuid from jsonb_array_elements(coalesce(rows, '[]')) r where r->>'client_id' is not null);
  insert into public.product_client_prices (product_id, client_id, price)
  select pid, (r->>'client_id')::uuid, (r->>'price')::numeric from jsonb_array_elements(coalesce(rows, '[]')) r
  where r->>'client_id' is not null and nullif(r->>'price', '') is not null
  on conflict (product_id, client_id) do update set price = excluded.price, updated_at = now();
  return public.product_detail(pid);
end $$;

-- The project's client pays the agreed total; keep that as the Gallery piece's price for them.
create or replace function public.sync_final_piece_price(pid uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare pj public.projects; prod uuid;
begin
  select * into pj from public.projects where id = pid;
  select id into prod from public.products where project_id = pid and from_final limit 1;
  if prod is null or pj.client_id is null then return; end if;
  if pj.quoted is null then delete from public.product_client_prices where product_id = prod and client_id = pj.client_id;
  else
    insert into public.product_client_prices (product_id, client_id, price) values (prod, pj.client_id, pj.quoted)
    on conflict (product_id, client_id) do update set price = excluded.price, updated_at = now();
  end if;
end $$;

-- A final-piece photo on a project shows in the Gallery at once: one Gallery piece per project collects them.
create or replace function public.final_photo_to_gallery() returns trigger
language plpgsql security invoker set search_path = public as $$
declare pj public.projects; prod uuid; mid uuid;
begin
  if tg_op = 'INSERT' then
    if new.kind <> 'final' or new.project_id is null or new.stage_id is not null then return null; end if;
    select * into pj from public.projects where id = new.project_id;
    select id into prod from public.products where project_id = pj.id and from_final limit 1;
    if prod is null then
      insert into public.products (name, status, in_stock, pieces, project_id, made_on, from_final)
      values (pj.name, 'commission', 0, 1, pj.id, public.studio_today(), true) returning id into prod;
    end if;
    insert into public.media (kind, path, thumb_path, width, height, mime, product_id, position)
    values ('product', new.path, new.thumb_path, new.width, new.height, new.mime, prod, (select count(*) from public.media where product_id = prod))
    returning id into mid;
    update public.products set primary_media_id = coalesce(primary_media_id, mid) where id = prod;
    perform public.sync_final_piece_price(pj.id);
  else
    if old.kind <> 'final' or old.project_id is null then return null; end if;
    select id into prod from public.products where project_id = old.project_id and from_final limit 1;
    if prod is null then return null; end if;
    delete from public.media where product_id = prod and path = old.path;
    if not exists (select 1 from public.media where product_id = prod)
       and not exists (select 1 from public.transactions where product_id = prod) then
      delete from public.products where id = prod;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists final_photo_to_gallery on public.media;
create trigger final_photo_to_gallery after insert or delete on public.media
  for each row execute function public.final_photo_to_gallery();

-- The final order total also updates the Gallery piece's price for the client.
create or replace function public.project_order_total() returns trigger
language plpgsql security invoker set search_path = public as $$
declare pid uuid := coalesce(new.project_id, old.project_id); tot numeric;
begin
  select sum(quantity * coalesce(unit_price, 0)) into tot from public.project_order_items where project_id = pid;
  update public.projects set quoted = tot where id = pid;   -- removing the last piece clears the value too
  perform public.sync_final_piece_price(pid);
  return null;
end $$;

-- Final photos already on projects go to the Gallery now.
do $$
declare m record; prod uuid; pj public.projects; mid uuid;
begin
  for m in select x.* from public.media x where x.kind = 'final' and x.project_id is not null and x.stage_id is null
           and not exists (select 1 from public.products pr join public.media y on y.product_id = pr.id
                           where pr.project_id = x.project_id and pr.from_final and y.path = x.path)
           order by x.created_at loop
    select * into pj from public.projects where id = m.project_id;
    select id into prod from public.products where project_id = pj.id and from_final limit 1;
    if prod is null then
      insert into public.products (name, status, in_stock, pieces, project_id, made_on, from_final)
      values (pj.name, 'commission', 0, 1, pj.id, public.studio_today(), true) returning id into prod;
    end if;
    insert into public.media (kind, path, thumb_path, width, height, mime, product_id, position)
    values ('product', m.path, m.thumb_path, m.width, m.height, m.mime, prod, (select count(*) from public.media where product_id = prod))
    returning id into mid;
    update public.products set primary_media_id = coalesce(primary_media_id, mid) where id = prod;
    perform public.sync_final_piece_price(pj.id);
  end loop;
end $$;

-- ---------------------------------------------------------------- v26: invoices from a project; one running balance per client
alter table public.invoices add column if not exists project_id uuid references public.projects(id) on delete set null;

-- What a client has been billed: orders, invoices, and projects not invoiced yet (an invoiced project counts once, by its invoice).
create or replace function public.client_billed(cid uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'on' desc), '[]') from (
    select jsonb_build_object('kind', 'order', 'id', o.id, 'name', o.name, 'amount', o.total_value, 'on', o.placed_on) x
    from public.orders o where o.client_id = cid and o.archived_at is null and o.status <> 'cancelled' and o.total_value > 0
    union all
    select jsonb_build_object('kind', 'project', 'id', p.id, 'name', p.name, 'amount', p.quoted, 'on', p.start_date)
    from public.projects p where p.client_id = cid and p.archived_at is null and p.status <> 'cancelled' and p.quoted > 0
      and not exists (select 1 from public.invoices i where i.project_id = p.id and i.deleted_at is null)
    union all
    select jsonb_build_object('kind', 'invoice', 'id', i.id, 'name', 'Invoice ' || i.number, 'amount', i.total, 'on', i.issued_on, 'project_id', i.project_id)
    from public.invoices i where i.client_id = cid and i.deleted_at is null and i.total > 0) b(x)
$$;

-- Money from a client that goes toward what they owe: anything tied to an invoice, order or project, and any
-- other payment from them, except a studio service or a piece sold and paid for on the spot.
create or replace function public.client_paid_toward(cid uuid) returns numeric
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(t.amount), 0) from public.transactions t left join public.categories k on k.id = t.category_id
  where t.client_id = cid and t.direction = 'in' and t.deleted_at is null
    and (t.invoice_id is not null or t.order_id is not null or t.project_id is not null
         or (t.product_id is null and coalesce(k.is_service, false) = false))
$$;

-- Still due from a client: everything billed, less what they've paid toward it, however it was recorded.
create or replace function public.client_due(cid uuid) returns numeric
language sql stable security invoker set search_path = public as $$
  select greatest(
    coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(public.client_billed(cid)) x), 0)
    - public.client_paid_toward(cid), 0)::numeric(12,2)
$$;

-- The transactions view again, now that every column exists (on a first install some are added after the views).
drop view if exists public.v_transactions;
create or replace view public.v_transactions with (security_invoker = true) as
select t.*,
       c.name as client_name,
       p.name as project_name, p.code as project_code,
       o.name as order_name, o.code as order_code,
       cat.name as category_name, coalesce(cat.is_service, false) as is_service,
       coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'thumb_path', m.thumb_path, 'mime', m.mime) order by m.position, m.created_at)
                 from public.media m where m.transaction_id = t.id), '[]'::jsonb) as attachments
from public.transactions t
left join public.clients c on c.id = t.client_id
left join public.projects p on p.id = t.project_id
left join public.orders o on o.id = t.order_id
left join public.categories cat on cat.id = t.category_id;
grant select on public.v_transactions to authenticated;

-- ---------------------------------------------------------------- v27: tag clients on a to-do
-- Just a note of who the work is for ("5 mugs for Asha and Nidhi"); it doesn't touch projects or balances.
alter table public.todos add column if not exists tag_client_ids uuid[] not null default '{}';
create or replace function public.todo_list() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(q.x order by q.done, q.due_on nulls last, q.created_at), '[]') from (
    select to_jsonb(t) || jsonb_build_object(
             'done', t.done_at is not null,
             'stage_name', st.name, 'stage_status', st.status, 'project_id', st.project_id, 'project_name', pr.name,
             'invoice_number', i.number, 'invoice_status', i.status, 'invoice_total', i.total, 'invoice_bill_name', i.bill_name,
             'client_name', c.name,
             'tag_clients', coalesce((select jsonb_agg(jsonb_build_object('id', tc.id, 'name', tc.name) order by array_position(t.tag_client_ids, tc.id))
                                      from public.clients tc where tc.id = any(t.tag_client_ids)), '[]'::jsonb)) as x,
           t.done_at is not null as done, t.due_on, t.created_at
    from public.todos t
    left join public.project_stages st on st.id = t.project_stage_id
    left join public.projects pr on pr.id = st.project_id
    left join public.invoices i on i.id = t.invoice_id
    left join public.clients c on c.id = t.client_id
    where t.deleted_at is null and (t.done_at is null or t.done_at > now() - interval '30 days')) q);
end $$;

-- ---------------------------------------------------------------- v28: to-dos no longer finish other things
-- Older to-dos were linked to a project stage or invoice, so ticking them finished that too. That's gone:
-- each open link's client becomes a tag, and the link is cleared.
do $$ begin
  if (select version from public.schema_info where id = 1) < 28 then
    update public.todos t set tag_client_ids = case when t.client_id is null or t.client_id = any(t.tag_client_ids) then t.tag_client_ids else t.tag_client_ids || t.client_id end,
                              link_kind = null, project_stage_id = null, invoice_id = null, firing_type = null, client_id = null
    where t.done_at is null and t.deleted_at is null and t.link_kind is not null;
  end if;
end $$;

-- v29: Today's "Recent" shows a split invoice payment as one amount (dashboard() above now returns the invoice per row)
-- v30: a client's active orders include their running projects (client_list above)

-- ---------------------------------------------------------------- v31: sync a project's stages with another
-- The synced project's stages are copies of the other project's, kept the same: names, order and deadlines
-- always; and when a stage there is marked done (or reopened, skipped), the same happens here.
-- Its own notes and photos stay its own. Stopping the sync keeps the stages as they are.
create or replace function public.resync_followers(leader uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare f record; ls record; keep uuid; fs public.project_stages;
begin
  if not exists (select 1 from public.projects where id = leader) then return; end if;   -- being deleted
  for f in select id from public.projects where follows_project_id = leader loop
    -- stages whose original is gone: photos and notes move to a neighbour, then the stage goes
    for fs in select x.* from public.project_stages x where x.project_id = f.id
               and (x.follows_stage_id is null or not exists (select 1 from public.project_stages l where l.id = x.follows_stage_id and l.project_id = leader)) loop
      if (select count(*) from public.project_stages where project_id = f.id) <= 1 then exit; end if;
      select id into keep from public.project_stages where project_id = f.id and id <> fs.id
        order by abs(position - fs.position), position limit 1;
      update public.media set stage_id = keep where stage_id = fs.id;
      if nullif(btrim(coalesce(fs.notes, '')), '') is not null then
        update public.project_stages set notes = concat_ws(E'\n\n', nullif(btrim(coalesce(notes, '')), ''), fs.name || ': ' || fs.notes) where id = keep;
      end if;
      delete from public.project_stages where id = fs.id;
    end loop;
    -- add any new stages, then match names, deadlines and order
    update public.project_stages set position = position + 20000 where project_id = f.id;   -- out of the way (the other project may sit at +10000 mid-move)
    for ls in select * from public.project_stages where project_id = leader order by position loop
      if exists (select 1 from public.project_stages where project_id = f.id and follows_stage_id = ls.id) then
        update public.project_stages set name = ls.name, planned_date = ls.planned_date, position = ls.position
        where project_id = f.id and follows_stage_id = ls.id;
      else
        insert into public.project_stages (project_id, position, name, planned_date, status, completed_at, follows_stage_id)
        values (f.id, ls.position, ls.name, ls.planned_date, ls.status, ls.completed_at, ls.id);
      end if;
    end loop;
    -- a leftover first stage (the only one, kept above) takes the next free place
    update public.project_stages set position = (select coalesce(max(position), 0) + 1 from public.project_stages where project_id = f.id and position < 20000)
    where project_id = f.id and position >= 20000;
  end loop;
end $$;

create or replace function public.stages_sync_followers() returns trigger
language plpgsql security invoker set search_path = public as $$
declare pid uuid := coalesce(new.project_id, old.project_id);
begin
  if pg_trigger_depth() > 1 then return null; end if;          -- our own copies changing
  if not exists (select 1 from public.projects where follows_project_id = pid) then return null; end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    update public.project_stages set status = new.status, completed_at = new.completed_at where follows_stage_id = new.id;
  end if;
  perform public.resync_followers(pid);
  return null;
end $$;
drop trigger if exists stages_sync_followers on public.project_stages;
create trigger stages_sync_followers after insert or update or delete on public.project_stages
  for each row execute function public.stages_sync_followers();

-- Start or stop syncing. Starting replaces this project's stages with copies of the other's
-- (its photos and notes move onto the matching stage, by name, or the first one).
create or replace function public.project_sync(pid uuid, leader uuid default null) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare me public.projects; l public.projects; fs public.project_stages; ls record; target uuid;
begin
  perform public.assert_member();
  select * into me from public.projects where id = pid for update;
  if not found then raise exception 'Project not found.' using errcode = 'P0002'; end if;
  if leader is null then
    update public.projects set follows_project_id = null, updated_at = now() where id = pid;
    update public.project_stages set follows_stage_id = null where project_id = pid;
    return jsonb_build_object('synced', false);
  end if;
  select * into l from public.projects where id = leader;
  if not found or l.archived_at is not null then raise exception 'That project is no longer available.' using errcode = 'P0002'; end if;
  if leader = pid then raise exception 'A project can’t sync with itself.' using errcode = '22023'; end if;
  if l.follows_project_id is not null then raise exception '% is itself synced with another project. Pick that one instead.', l.name using errcode = '22023'; end if;
  if exists (select 1 from public.projects where follows_project_id = pid) then
    raise exception 'Other projects sync with this one, so it can’t follow another.' using errcode = '22023';
  end if;
  -- the copies go in first, after the existing stages
  update public.project_stages set position = position + 10000 where project_id = pid;
  for ls in select * from public.project_stages where project_id = leader order by position loop
    insert into public.project_stages (project_id, position, name, planned_date, status, completed_at, follows_stage_id)
    values (pid, ls.position, ls.name, ls.planned_date, ls.status, ls.completed_at, ls.id);
  end loop;
  -- the old stages hand their photos and notes over, then go
  for fs in select * from public.project_stages where project_id = pid and follows_stage_id is null loop
    select id into target from public.project_stages where project_id = pid and follows_stage_id is not null
      order by (lower(name) = lower(fs.name)) desc, position limit 1;
    update public.media set stage_id = target where stage_id = fs.id;
    if nullif(btrim(coalesce(fs.notes, '')), '') is not null then
      update public.project_stages set notes = concat_ws(E'\n\n', nullif(btrim(coalesce(notes, '')), ''), fs.notes) where id = target;
    end if;
    update public.todos set project_stage_id = target where project_stage_id = fs.id;
    delete from public.project_stages where id = fs.id;
  end loop;
  update public.projects set follows_project_id = leader, updated_at = now(),
         start_date = coalesce(start_date, l.start_date) where id = pid;
  return jsonb_build_object('synced', true, 'with', l.name);
end $$;
grant execute on function public.project_sync(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- v32: final pieces from projects are commissions
-- A Gallery piece made from a project's Final piece photos is a commission, not stock: put back any that
-- were switched to For sale or Not for sale (sold ones stay sold).
do $$ begin
  if (select version from public.schema_info where id = 1) < 32 then
    update public.products set status = 'commission', in_stock = 0, updated_at = now()
    where from_final and status in ('for_sale', 'not_for_sale');
  end if;
end $$;

-- ---------------------------------------------------------------- v33: people the studio only pays aren't clients
-- A payee (Razorpay's fee, a clay supplier) picked up as a client by mistake: if the studio has only ever paid
-- them, with no payment from them and no project, order or invoice, keep the name on their payments and
-- archive the client so it leaves the Clients list.
do $$ declare c record; begin
  if (select version from public.schema_info where id = 1) < 33 then
    for c in select cl.* from public.clients cl where cl.archived_at is null
      and exists (select 1 from public.transactions t where t.client_id = cl.id and t.direction = 'out')
      and not exists (select 1 from public.transactions t where t.client_id = cl.id and t.direction = 'in')
      and not exists (select 1 from public.projects p where p.client_id = cl.id)
      and not exists (select 1 from public.orders o where o.client_id = cl.id)
      and not exists (select 1 from public.invoices i where i.client_id = cl.id) loop
      update public.transactions set person_name = coalesce(nullif(btrim(person_name), ''), c.name), client_id = null where client_id = c.id;
      update public.clients set archived_at = now() where id = c.id;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------- v34: notes
create or replace function public.notes_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger notes_touch before update on public.notes for each row execute function public.notes_touch();

-- Every note with its photos, pinned first, then the most recently changed.
create or replace function public.note_list() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object('media',
            coalesce((select jsonb_agg(to_jsonb(m) order by m.position, m.created_at) from public.media m where m.note_id = n.id), '[]'::jsonb))
          order by n.pinned desc, n.updated_at desc), '[]')
          from public.notes n where n.deleted_at is null);
end $$;
grant execute on function public.note_list() to authenticated;
-- a note's photo changing counts as the note changing (so it moves up the grid)
create or replace function public.note_media_touch() returns trigger language plpgsql security invoker set search_path = public as $$
declare nid uuid;
begin
  if tg_op = 'INSERT' then nid := new.note_id; else nid := old.note_id; end if;
  if nid is not null then update public.notes set updated_at = now() where id = nid; end if;
  return null;
end $$;
drop trigger if exists note_media_touch on public.media;
create trigger note_media_touch after insert or delete on public.media for each row execute function public.note_media_touch();

-- v35: Studio tab on Pieces – photos of the studio uploaded there, plus every work-in-progress photo
-- from projects (project photos sorted as work in progress, and stage photos), newest first.
alter table public.media drop constraint if exists media_kind_check;
alter table public.media add constraint media_kind_check check (kind in ('product','reference','proof','stage','gallery','wip','final','note','studio'));
create or replace function public.studio_photos() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select m.id, m.kind, m.path, m.thumb_path, m.mime, m.width, m.height, m.caption, m.created_at,
           null::uuid as project_id, null::text as project_name, null::text as stage_name
      from public.media m where m.kind = 'studio'
    union all
    select m.id, m.kind, m.path, m.thumb_path, m.mime, m.width, m.height, m.caption, m.created_at,
           p.id, p.name, s.name
      from public.media m
      join public.projects p on p.id = coalesce(m.project_id, (select ps.project_id from public.project_stages ps where ps.id = m.stage_id))
      left join public.project_stages s on s.id = m.stage_id
     where m.kind in ('wip', 'stage') and coalesce(m.mime, 'image/') like 'image/%'
  ) x);
end $$;
grant execute on function public.studio_photos() to authenticated;

-- v36–v39: a firing stage marked done in a project logs the kiln firing by itself (Me > Kiln firings), dated
-- the day it was marked done; the app then asks when it was really fired (often the day before, as the kiln
-- is opened after cooling) and moves it there with stage_firing_date(). One kiln load is one firing: every firing stage of the same type done the same
-- day, in any project, joins that day's firing (projects_stages.firing_id). Cone, speed and times stay empty
-- for Parul to fill in. A firing she already typed in by hand for that day and type is joined, not repeated.
alter table public.firings add column if not exists auto_logged boolean not null default false;   -- made by a project stage, not typed in
alter table public.project_stages add column if not exists firing_id uuid references public.firings(id) on delete set null;
create index if not exists project_stages_firing_idx on public.project_stages (firing_id) where firing_id is not null;

-- v40: a firing logged by a stage starts with the studio's usual settings (bisque: cone 06, no preheat, no hold;
-- glaze: cone 6, no preheat, 10 min hold) and the next firing number. auto_no keeps the number it was given, so
-- a firing nobody has changed since is still recognised as untouched (and can go if its stage is undone).
alter table public.firings add column if not exists auto_no text;
create or replace function public.firing_preset(ft text, out cone text, out preheat_min int, out hold_min int)
language sql immutable as $$
  select case ft when 'bisque' then '06' when 'glaze' then '6' end,
         case when ft in ('bisque', 'glaze') then 0 end,
         case ft when 'bisque' then 0 when 'glaze' then 10 end
$$;
-- the studio's firing numbers count up (…, 261, 262): the next one
create or replace function public.next_firing_no() returns text
language sql stable set search_path = public as $$
  select (coalesce(max(nullif(left(regexp_replace(firing_no, '\D', '', 'g'), 9), '')::int), 0) + 1)::text
    from public.firings where deleted_at is null
$$;
create or replace function public.firing_next_no() returns text
language plpgsql stable security invoker set search_path = public as $$
begin perform public.assert_member(); return public.next_firing_no(); end $$;
grant execute on function public.firing_next_no() to authenticated;
-- logged by a stage and nothing changed since: only its presets and its own number
create or replace function public.firing_untouched(f public.firings) returns boolean
language sql stable set search_path = public as $$
  select f.auto_logged and f.speed is null and f.firing_min is null and f.earned is null and coalesce(f.notes, '') = ''
     and f.transaction_id is null and f.firing_no is not distinct from f.auto_no
     and (f.cone is null or f.cone is not distinct from (public.firing_preset(f.firing_type)).cone)
     and (f.preheat_min is null or f.preheat_min is not distinct from (public.firing_preset(f.firing_type)).preheat_min)
     and (f.hold_min is null or f.hold_min is not distinct from (public.firing_preset(f.firing_type)).hold_min)
$$;
create or replace function public.new_auto_firing(d date, ft text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pr record; n text; fid uuid;
begin
  select * into pr from public.firing_preset(ft);
  n := public.next_firing_no();
  insert into public.firings (fired_on, firing_type, to_finance, auto_logged, cone, preheat_min, hold_min, firing_no, auto_no)
  values (d, ft, false, true, pr.cone, pr.preheat_min, pr.hold_min, n, n) returning id into fid;
  return fid;
end $$;
revoke all on function public.new_auto_firing(date, text) from public, anon;

-- which firing a stage name means, if any ('Bisque firing', 'Glaze firing', 'On-glaze / lustre firing')
create or replace function public.stage_firing_type(n text) returns text
language sql immutable set search_path = public as $$
  select case
    when n ~* 'on[- ]?glaze|lustre|luster|decal' then 'on_glaze'
    when n ~* 'bisque|biscuit' then 'bisque'
    when n ~* 'glaze\s*fir|glost' then 'glaze'
  end
$$;

-- v36 kept the link on the firing (one firing per stage): move it onto the stage, then fold firings of the
-- same day and type into one (the one with details filled in, else the first)
do $$ declare r record; keep uuid; begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'firings' and column_name = 'project_stage_id') then
    execute 'update public.project_stages s set firing_id = f.id from public.firings f where f.project_stage_id = s.id and s.firing_id is null';
    execute 'drop index if exists public.firings_one_per_stage';
    execute 'alter table public.firings drop column project_stage_id';
  end if;
  for r in select f.fired_on, f.firing_type from public.firings f
            where f.deleted_at is null and exists (select 1 from public.project_stages s where s.firing_id = f.id)
            group by 1, 2 having count(*) > 1 loop
    select id into keep from public.firings
     where deleted_at is null and fired_on = r.fired_on and firing_type = r.firing_type
     order by (not auto_logged) desc, (cone is not null or speed is not null or earned is not null) desc, created_at limit 1;
    update public.project_stages set firing_id = keep
     where firing_id in (select id from public.firings where deleted_at is null and fired_on = r.fired_on and firing_type = r.firing_type and id <> keep);
    delete from public.firings
     where deleted_at is null and fired_on = r.fired_on and firing_type = r.firing_type and id <> keep and auto_logged
       and cone is null and speed is null and preheat_min is null and hold_min is null and firing_min is null
       and earned is null and coalesce(notes, '') = '' and firing_no is null and transaction_id is null;
  end loop;
end $$;

create or replace function public.stage_log_firing(sid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare s public.project_stages; ft text; d date; fid uuid;
begin
  select * into s from public.project_stages where id = sid;
  if not found or s.status <> 'completed' then return null; end if;
  if s.firing_id is not null then return null; end if;                 -- already in a firing (also if she deleted it since)
  ft := public.stage_firing_type(s.name);
  if ft is null then return null; end if;
  d := coalesce((s.completed_at at time zone 'Asia/Kolkata')::date, public.studio_today());   -- the app asks for the real day
  -- that day's firing of this type, whoever logged it: join it
  select id into fid from public.firings
   where deleted_at is null and firing_type = ft and fired_on = d
   order by (not auto_logged) desc, created_at limit 1;
  if fid is null then fid := public.new_auto_firing(d, ft); end if;
  update public.project_stages set firing_id = fid where id = sid;
  return fid;
end $$;
revoke all on function public.stage_log_firing(uuid) from public, anon;

create or replace function public.stage_firing_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare was uuid;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed' or old.name is distinct from new.name) then
    perform public.stage_log_firing(new.id);
  elsif tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' and new.firing_id is not null then
    -- marked not done again: leave that day's firing; it goes only when no project is left in it, it was
    -- logged by a stage and nothing has been filled in yet (doing the stage again logs it again)
    was := new.firing_id;
    update public.project_stages set firing_id = null where id = new.id;
    delete from public.firings f
     where f.id = was and not exists (select 1 from public.project_stages where firing_id = was) and public.firing_untouched(f);
  end if;
  return new;
end $$;
drop trigger if exists project_stages_firing on public.project_stages;
create trigger project_stages_firing after insert or update of status, name on public.project_stages
  for each row execute function public.stage_firing_trigger();   -- the link it writes (firing_id) doesn't set it off again

-- firing stages already done
do $$ declare r record; begin
  for r in select id from public.project_stages
            where status = 'completed' and firing_id is null and public.stage_firing_type(name) is not null order by completed_at loop
    perform public.stage_log_firing(r.id);
  end loop;
end $$;

-- Put a done firing stage (and any small project riding along in it) on the firing of day d: that day's
-- firing of its type, made if there's none. The firing it leaves goes if it was logged by a stage, nobody has
-- filled anything in and no project is left in it.
create or replace function public.stage_move_firing(sid uuid, d date) returns uuid
language plpgsql security definer set search_path = public as $$
declare ft text; fid uuid; cur uuid; r record;
begin
  select public.stage_firing_type(name), firing_id into ft, cur from public.project_stages where id = sid and status = 'completed';
  if ft is null or d is null then return null; end if;
  select id into fid from public.firings where deleted_at is null and firing_type = ft and fired_on = d
   order by (not auto_logged) desc, created_at limit 1;
  if fid is null then
    -- nothing on that day yet: if its own firing is untouched and only its projects are in it, the firing
    -- simply moves to that day (it keeps its number); otherwise a new one is made there
    if cur is not null and exists (select 1 from public.firings f where f.id = cur and f.deleted_at is null and f.firing_type = ft and public.firing_untouched(f))
       and not exists (select 1 from public.project_stages where firing_id = cur and id <> sid and follows_stage_id is distinct from sid) then
      update public.firings set fired_on = d where id = cur;
      return cur;
    end if;
    fid := public.new_auto_firing(d, ft);
  end if;
  for r in select id, firing_id from public.project_stages
            where (id = sid or (follows_stage_id = sid and status = 'completed')) and firing_id is distinct from fid loop
    update public.project_stages set firing_id = fid where id = r.id;
    if r.firing_id is not null then
      delete from public.firings f
       where f.id = r.firing_id and not exists (select 1 from public.project_stages where firing_id = f.id) and public.firing_untouched(f);
    end if;
  end loop;
  return fid;
end $$;
revoke all on function public.stage_move_firing(uuid, date) from public, anon;
-- what the app calls after asking "When was it fired?"
create or replace function public.stage_firing_date(sid uuid, d date) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_member();
  return public.stage_move_firing(sid, d);
end $$;
revoke all on function public.stage_firing_date(uuid, date) from public, anon;
grant execute on function public.stage_firing_date(uuid, date) to authenticated;

-- v39, once: undo v38's "a day before" for firings nobody has touched, and put Natalia's last firing on 24 Dec
do $$ declare v int := coalesce((select version from public.schema_info where id = 1), 0); st uuid; begin
  if v < 39 then
    if v = 38 then
      update public.firings f set fired_on = fired_on + 1
       where f.deleted_at is null and f.auto_logged
         and f.cone is null and f.speed is null and f.preheat_min is null and f.hold_min is null and f.firing_min is null
         and f.earned is null and coalesce(f.notes, '') = '' and f.firing_no is null and f.transaction_id is null;
    end if;
    select s.id into st from public.project_stages s join public.projects p on p.id = s.project_id
     where p.name ~* 'natalia' and p.name ~* 'december' and s.status = 'completed' and s.firing_id is not null
     order by s.completed_at desc nulls last limit 1;
    if st is not null then perform public.stage_move_firing(st, date '2026-12-24'); end if;
  end if;
end $$;

-- v40, once: firings already logged by stages and left blank get the usual settings and a number, oldest first
do $$ declare v int := coalesce((select version from public.schema_info where id = 1), 0); r record; pr record; n text; begin
  if v < 40 then
    for r in select id, firing_type from public.firings
              where deleted_at is null and auto_logged and firing_no is null and cone is null and preheat_min is null and hold_min is null
              order by fired_on, created_at loop
      select * into pr from public.firing_preset(r.firing_type);
      n := public.next_firing_no();
      update public.firings set cone = pr.cone, preheat_min = pr.preheat_min, hold_min = pr.hold_min, firing_no = n, auto_no = n where id = r.id;
    end loop;
  end if;
end $$;

-- the firings list says which projects were in each firing
create or replace function public.me_data() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  perform public.assert_member();
  return jsonb_build_object(
    'firings', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('projects',
                    (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'stage', s.name) order by p.name), '[]')
                       from public.project_stages s join public.projects p on p.id = s.project_id
                      where s.firing_id = f.id))
                  order by f.fired_on desc, f.created_at desc), '[]')
                from public.firings f where f.deleted_at is null),
    'invoices', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('client_name', c.name, 'received', public.invoice_received(i.id))
                   order by i.issued_on desc, i.number desc), '[]')
                 from public.invoices i left join public.clients c on c.id = i.client_id where i.deleted_at is null),
    'numbers', (select coalesce(jsonb_agg(number), '[]') from public.invoices),
    'next_number', public.next_invoice_number()
  );
end $$;

insert into public.schema_info (id, version) values (1, 40)
on conflict (id) do update set version = greatest(public.schema_info.version, excluded.version), applied_at = now();

-- ---- backups: everything, including deleted records and the list of photos. Only the backup job
-- (Supabase's service key, kept as a GitHub secret) can call this; the app and visitors cannot.
create or replace function public.backup_dump() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb := jsonb_build_object('exported_at', now(), 'schema_version', (select version from public.schema_info where id = 1));
        t text; part jsonb;
begin
  foreach t in array array['members','product_types','categories','clients','projects','project_stages','products','orders',
                           'order_items','invoices','transactions','media','firings','todos','invoice_number_floor','saved_tips',
                           'website_pieces','saved_pieces','project_order_items','product_client_prices','notes'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into part;
    out := out || jsonb_build_object(t, part);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'metadata', o.metadata, 'created_at', o.created_at) order by o.name), '[]')
    into part from storage.objects o where o.bucket_id = 'studio';
  return out || jsonb_build_object('storage', part);
end $$;

-- ---------------------------------------------------------------- security
do $$
declare t text;
begin
  foreach t in array array['members','clients','projects','project_stages','orders','order_items',
                           'products','media','transactions','product_types','categories','firings','invoices','todos',
                           'schema_info','invoice_number_floor','saved_tips','website_pieces','saved_pieces','project_order_items','product_client_prices','notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists studio_members on public.%I', t);
    if t = 'members' then
      execute 'create policy studio_members on public.members for select to authenticated using (public.is_member())';
    else
      execute format('create policy studio_members on public.%I for all to authenticated using (public.is_member()) with check (public.is_member())', t);
    end if;
  end loop;
end $$;

revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke execute on all functions in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.members from authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- ---------------------------------------------------------------- file storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio', 'studio', false, 15728640, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do update set public = false;

drop policy if exists studio_files_read   on storage.objects;
drop policy if exists studio_files_write  on storage.objects;
drop policy if exists studio_files_update on storage.objects;
drop policy if exists studio_files_delete on storage.objects;
create policy studio_files_read   on storage.objects for select to authenticated using (bucket_id = 'studio' and public.is_member());
create policy studio_files_write  on storage.objects for insert to authenticated with check (bucket_id = 'studio' and public.is_member());
create policy studio_files_update on storage.objects for update to authenticated using (bucket_id = 'studio' and public.is_member());
create policy studio_files_delete on storage.objects for delete to authenticated using (bucket_id = 'studio' and public.is_member());

-- ---------------------------------------------------------------- backup access
-- Only the backup job (service key) may read everything at once.
revoke all on function public.backup_dump() from public, anon, authenticated;
grant execute on function public.backup_dump() to service_role;
-- Only the website sync job (service key) may write website pieces in bulk.
revoke all on function public.website_sync(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.website_sync(jsonb, boolean) to service_role;
revoke all on function public.website_known() from public, anon, authenticated;
grant execute on function public.website_known() to service_role;
