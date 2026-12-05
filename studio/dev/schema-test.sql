-- Run: psql -d studio_test -v ON_ERROR_STOP=1 -f dev/schema-test.sql  (after stub + schema)
\set QUIET on
set client_min_messages = warning;
insert into auth.users (id, email, encrypted_password) values
  ('11111111-1111-1111-1111-111111111111','owner@test','x'),
  ('22222222-2222-2222-2222-222222222222','stranger@test','x') on conflict do nothing;

-- 1. anon sees nothing
set role anon;
do $$ begin
  begin perform public.lookups(); raise exception 'FAIL anon could call lookups';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.clients; raise exception 'FAIL anon read clients';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2. first login claims, stranger cannot
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
select public.claim_studio() ->> 'member' as owner_member;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', false);
select public.claim_studio() ->> 'member' as stranger_member;
do $$ begin
  begin perform public.lookups(); raise exception 'FAIL stranger called lookups';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.clients) <> 0 then raise exception 'FAIL'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);

-- 3. client + phone normalisation
do $$
declare c jsonb; p jsonb; o jsonb; oid uuid; t jsonb; d jsonb; cat int; exp int; svc int;
begin
  c := public.save_record('clients', '{"name":"  Parul Test ","phone":"098765 43210","email":" A@B.COM "}');
  assert c->>'phone' = '+919876543210', 'phone ' || (c->>'phone');
  assert c->>'name' = 'Parul Test';
  assert c->>'email' = 'a@b.com';
  assert c->>'code' like 'CL-0%', c->>'code';

  -- 4. project + stages
  p := public.save_project(jsonb_build_object('name','Cafe mugs','client_id', c->>'id','deadline','2027-01-31'),
        '[{"position":1,"planned_date":"2026-11-01"},{"position":2,"planned_date":"2026-12-20"}]');
  assert jsonb_array_length(p->'stages') = 8, 'stages';
  assert (p->'stages'->0->>'planned_date') = '2026-11-01';
  assert (p->'project'->>'overdue_stages')::int = 1, 'overdue ' || (p->'project'->>'overdue_stages');
  assert (p->'project'->>'is_delayed')::boolean, 'delayed';
  perform public.save_record('project_stages', jsonb_build_object('id', p->'stages'->0->>'id', 'status','completed'));
  d := public.project_detail((p->'project'->>'id')::uuid);
  assert d->'stages'->0->>'completed_at' is not null, 'completed_at stamped';
  assert (d->'project'->>'progress')::int = 13, 'progress ' || (d->'project'->>'progress');
  assert d->'project'->>'current_stage' = 'Reference Images';
  assert (d->'project'->>'late_stages')::int = 1, 'late';
  perform public.save_record('project_stages', jsonb_build_object('id', p->'stages'->0->>'id', 'status','in_progress'));
  d := public.project_detail((p->'project'->>'id')::uuid);
  assert d->'stages'->0->>'completed_at' is null, 'reopen clears';

  -- 5/10/11. order with items + two payments
  o := public.save_order(jsonb_build_object('client_id', c->>'id', 'project_id', p->'project'->>'id', 'name','12 mugs','total_value','5400.50'),
       '[{"name":"Mug","product_type":"Mug","quantity":4,"size":"Small"},{"name":"Mug","quantity":4,"size":"Medium"},{"name":"Mug","quantity":4,"size":"Large","unit_price":"450"}]');
  oid := (o->>'id')::uuid;
  assert (o->>'pieces')::int = 12, 'pieces';
  assert jsonb_array_length(o->'items') = 3;
  t := public.save_record('transactions', jsonb_build_object('direction','in','amount','2000','order_id', oid, 'method','upi','occurred_on','2026-12-01'));
  assert t->>'client_id' = c->>'id', 'client from order';
  assert t->>'project_id' = p->'project'->>'id', 'project from order';
  assert t->>'person_name' = 'Parul Test';
  perform public.save_record('transactions', jsonb_build_object('direction','in','amount','1000.25','order_id', oid, 'method','cash'));
  o := public.order_detail(oid);
  assert (o->>'paid')::numeric = 3000.25, 'paid ' || (o->>'paid');
  assert (o->>'outstanding')::numeric = 2400.25, 'outstanding ' || (o->>'outstanding');
  assert jsonb_array_length(o->'payments') = 2;
  -- edit items: keep first two, drop third, add one
  o := public.save_order(jsonb_build_object('id', oid), jsonb_build_array(o->'items'->0, o->'items'->1, '{"name":"Plate","quantity":2}'::jsonb));
  assert jsonb_array_length(o->'items') = 3 and o->'items'->2->>'name' = 'Plate', 'items replace';

  -- 12. service transaction
  select id into svc from public.categories where name = 'Glaze Firing';
  perform public.save_record('transactions', jsonb_build_object('direction','in','amount','2000','client_id', c->>'id','category_id', svc,'method','upi'));
  d := public.client_detail((c->>'id')::uuid);
  assert (d->'totals'->>'services')::numeric = 2000, 'services';
  assert (d->'totals'->>'received')::numeric = 5000.25, 'received ' || (d->'totals'->>'received');
  assert (d->'totals'->>'outstanding')::numeric = 2400.25;
  assert jsonb_array_length(d->'orders') = 1 and jsonb_array_length(d->'projects') = 1;

  -- 9. expense; wrong category rejected
  select id into exp from public.categories where kind='expense' and name = 'Clay';
  perform public.save_record('transactions', jsonb_build_object('direction','out','amount','850','category_id', exp,'person_name','Clay supplier','method','cash'));
  begin
    perform public.save_record('transactions', jsonb_build_object('direction','out','amount','10','category_id', svc));
    raise exception 'FAIL category mismatch allowed';
  exception when check_violation then null; end;
  begin
    perform public.save_record('transactions', jsonb_build_object('direction','in','amount','-5'));
    raise exception 'FAIL negative allowed';
  exception when check_violation then null; end;

  -- soft delete & restore payment
  perform public.delete_record('transactions', t->>'id');
  o := public.order_detail(oid);
  assert (o->>'outstanding')::numeric = 4400.25, 'after delete';
  perform public.restore_record('transactions', t->>'id');
  o := public.order_detail(oid);
  assert (o->>'outstanding')::numeric = 2400.25, 'after restore';

  -- archive client keeps money
  perform public.delete_record('clients', c->>'id');
  assert (select count(*) from public.transactions where client_id = (c->>'id')::uuid) = 3;
  assert jsonb_array_length(public.client_list()) = 0;
  perform public.restore_record('clients', c->>'id');

  -- products/media/gallery
  d := public.save_record('products', '{"name":"Black Small Planter","product_type_id":3,"size_class":"small","colour":"Black","width_cm":"","clay_amount":"1.25"}');
  perform public.save_record('media', jsonb_build_object('product_id', d->>'id', 'path','product/x.webp','thumb_path','product/x_t.webp'));
  assert jsonb_array_length(public.gallery()) = 1;
  assert (public.product_list()->0->>'image_count')::int = 1;
  -- inventory: selling, deleting a sale, delivering an order
  d := public.save_record('products', '{"name":"Test mug","pieces":5,"in_stock":5,"price":"450","status":"for_sale"}');
  t := public.sell_piece((d->>'id')::uuid, 2, 450, 'cash', null, 'Walk-in', null);
  assert (t->>'amount')::numeric = 900 and (t->>'quantity')::int = 2, 'sale amount';
  assert (select in_stock from public.products where id = (d->>'id')::uuid) = 3, 'stock after sale';
  begin perform public.sell_piece((d->>'id')::uuid, 4, 450); raise exception 'FAIL oversell';
  exception when check_violation then null; end;
  perform public.delete_record('transactions', t->>'id');
  assert (select in_stock from public.products where id = (d->>'id')::uuid) = 5, 'stock back after delete';
  perform public.restore_record('transactions', t->>'id');
  assert (select in_stock from public.products where id = (d->>'id')::uuid) = 3, 'stock after restore';
  o := public.save_order(jsonb_build_object('client_id', c->>'id', 'name','mugs from stock','total_value','1350'), jsonb_build_array(jsonb_build_object('name','Test mug','product_id', d->>'id','quantity',3)));
  perform public.save_order(jsonb_build_object('id', o->>'id', 'status','delivered'));
  assert (select in_stock from public.products where id = (d->>'id')::uuid) = 0, 'stock after delivery';
  assert (select status from public.products where id = (d->>'id')::uuid) = 'sold', 'sold when stock runs out';
  perform public.save_order(jsonb_build_object('id', o->>'id', 'status','ready'));
  assert (select in_stock from public.products where id = (d->>'id')::uuid) = 3 and (select status from public.products where id = (d->>'id')::uuid) = 'for_sale', 'undo delivery';
  assert jsonb_array_length(public.product_detail((d->>'id')::uuid)->'sales') = 1, 'sales on piece';
  perform public.dashboard();
  perform public.lookups();
  perform public.export_all();
  raise warning 'ALL DB TESTS PASSED';
end $$;
reset role;
