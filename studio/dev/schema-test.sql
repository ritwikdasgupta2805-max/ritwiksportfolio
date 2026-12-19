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
  p := public.save_project(jsonb_build_object('name','Cafe mugs','client_id', c->>'id','deadline','2027-01-31','category','bulk'));
  assert jsonb_array_length(p->'stages') = 1 and p->'stages'->0->>'name' = 'Ready to dispatch', 'v19: one stage to start';
  assert p->'project'->>'category' = 'bulk', 'category kept';
  perform public.dev_old_stages((p->'project'->>'id')::uuid);
  p := public.save_project(jsonb_build_object('id', p->'project'->>'id'),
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
  -- v4: firings and invoices
  perform public.save_record('firings', '{"firing_type":"glaze","cone":"06","speed":"slow","firing_min":540,"earned":"2500"}');
  assert jsonb_array_length(public.me_data()->'firings') = 1, 'firing saved';
  d := public.save_record('invoices', jsonb_build_object('number','ps-2612-006','bill_name','Bharthi','client_id', c->>'id',
        'sections', '[{"title":"Firings","items":[{"description":"Bisque firing – full kiln","qty":1,"rate":1850},{"description":"Glaze – ¾ kiln","qty":0.75,"rate":2500},{"description":"Preheat","qty":3,"rate":100}]}]'::jsonb,
        'charges', '[{"label":"Transport","amount":200}]'::jsonb, 'total', '1', 'status', 'paid'));
  assert d->>'number' = 'PS-2612-006', 'number uppercased';
  assert (d->>'total')::numeric = 4225, 'invoice total computed, not taken from input';
  assert d->>'status' = 'created', 'status only via invoice_status';
  d := public.invoice_status((d->>'id')::uuid, 'sent', '2026-12-02');
  assert d->>'sent_on' = '2026-12-02';
  d := public.invoice_status((d->>'id')::uuid, 'paid', '2026-12-05', 'cash');
  assert public.invoice_received((d->>'id')::uuid) = 4225, 'payment in finance';
  -- v20: the payment is split by what was billed
  assert (select jsonb_object_agg(k.name, x.amount) from public.transactions x join public.categories k on k.id = x.category_id
          where x.invoice_id = (d->>'id')::uuid) = '{"Bisque Firing": 1850, "Glaze Firing": 2175, "Other": 200}'::jsonb, 'split by category';
  -- v7: money already received is never rewritten or deleted
  declare iid uuid := (d->>'id')::uuid; first_tx uuid := (d->>'transaction_id')::uuid; n numeric; iv2 jsonb; nums text[];
  begin
    assert (select status from public.invoices where id = iid) = 'paid';
    perform public.save_record('invoices', jsonb_build_object('id', iid, 'charges', '[]'::jsonb));          -- total 4225 -> 4025
    assert public.invoice_received(iid) = 4225, 'editing the bill does not rewrite the payment';
    assert (select status from public.invoices where id = iid) = 'paid', 'overpaid after edit still reads paid';
    perform public.save_record('invoices', jsonb_build_object('id', iid, 'charges', '[{"label":"Packing","amount":475}]'::jsonb));  -- 4500
    assert (select status from public.invoices where id = iid) = 'part_paid', 'a bigger bill leaves something due';
    perform public.invoice_payment(iid, 275, '2026-12-07', 'cash');
    assert (select status from public.invoices where id = iid) = 'paid' and public.invoice_received(iid) = 4500, 'balance paid';
    begin perform public.invoice_payment(iid, 1); raise exception 'FAIL overpayment allowed';
    exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
    -- moving back to Sent reverses payments with visible entries; nothing is deleted
    perform public.invoice_status(iid, 'sent');
    assert (select status from public.invoices where id = iid) = 'sent', 'unpaid';
    assert public.invoice_received(iid) = 0, 'reversals net to zero';
    assert (select count(*) from public.transactions where invoice_id = iid and deleted_at is not null) = 0, 'no payment deleted';
    assert (select count(*) from public.transactions where invoice_id = iid and reverses_id is not null)
         = (select count(*) from public.transactions where invoice_id = iid and reverses_id is null), 'one reversal per payment';
    begin perform public.reverse_transaction(first_tx); raise exception 'FAIL double reversal';
    exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
    -- part payments
    perform public.invoice_payment(iid, 2000, '2026-12-08', 'upi');
    assert (select status from public.invoices where id = iid) = 'part_paid', 'advance';
    perform public.invoice_status(iid, 'paid', '2026-12-09', 'bank');
    assert (select status from public.invoices where id = iid) = 'paid' and public.invoice_received(iid) = 4500, 'pays the remainder only';
    assert (select paid_method from public.invoices where id = iid) = 'bank';
    -- deleting a payment in Finance updates the invoice
    perform public.delete_record('transactions', x.id::text) from public.transactions x    -- the 2,500 remainder, split by category
      where x.invoice_id = iid and x.occurred_on = '2026-12-09' and x.reverses_id is null and x.deleted_at is null;
    assert (select status from public.invoices where id = iid) = 'part_paid', 'finance delete follows to invoice';
    -- deleting the invoice keeps the money it received
    n := (select count(*) from public.transactions where invoice_id = iid and deleted_at is null);
    perform public.delete_record('invoices', iid::text);
    assert (select count(*) from public.transactions where invoice_id = iid and deleted_at is null) = n, 'deleting a bill keeps its payments';
    perform public.restore_record('invoices', iid::text);
    -- reversals can't be faked through save_record
    iv2 := public.save_record('transactions', jsonb_build_object('direction','in','amount',10,'reverses_id', first_tx));
    assert iv2->>'reverses_id' is null, 'reverses_id is protected';
    begin perform public.save_record('transactions', jsonb_build_object('direction','in','amount',-10)); raise exception 'FAIL negative amount';
    exception when check_violation then null; end;
    -- numbering by the database
    assert public.next_invoice_number('2026-12-10') = 'PS-2612-007', 'next after 006';
    iv2 := public.save_record('invoices', jsonb_build_object('bill_name','Auto','issued_on','2026-12-10'));
    assert iv2->>'number' = 'PS-2612-007', 'blank number gets the next one';
    iv2 := public.save_record('invoices', jsonb_build_object('number','auto','bill_name','Auto2','issued_on','2027-01-02'));
    assert iv2->>'number' = 'PS-2701-008', 'counts on across months';
    assert public.next_invoice_number('2027-04-01') = 'PS-2704-001', 'restarts in April';
    assert public.next_invoice_number('2026-11-20') = 'PS-2611-009', 'same financial year keeps counting';
    assert public.schema_version() >= 7;
  end;
  begin perform public.save_record('invoices', '{"number":"PS-2612-006","bill_name":"x"}'); raise exception 'FAIL duplicate number';
  exception when unique_violation then null; end;
  -- v5: to-dos that finish things elsewhere
  declare pj jsonb; stg uuid; nxt uuid; td jsonb; iv jsonb; r jsonb;
  begin
    pj := public.save_record('projects', jsonb_build_object('name','Todo test project','client_id', c->>'id'));
    perform public.dev_old_stages((pj->>'id')::uuid);
    select id into stg from public.project_stages where project_id = (pj->>'id')::uuid order by position limit 1;
    select id into nxt from public.project_stages where project_id = (pj->>'id')::uuid order by position offset 1 limit 1;
    td := public.save_record('todos', jsonb_build_object('title','Finish first stage','link_kind','stage','project_stage_id', stg, 'done_at', now()));
    assert td->>'done_at' is null, 'done_at only via todo_check';
    r := public.todo_check((td->>'id')::uuid, true);
    assert (select status from public.project_stages where id = stg) = 'completed', 'ticking completes the stage';
    assert (select status from public.project_stages where id = nxt) = 'in_progress', 'next stage starts';
    assert r->>'changed' like '%marked done%';
    perform public.todo_check((td->>'id')::uuid, false);
    assert (select status from public.project_stages where id = stg) <> 'completed', 'unticking reopens the stage';
    assert (select status from public.project_stages where id = nxt) = 'not_started', 'and un-starts the next';
    -- the other direction
    perform public.save_record('project_stages', jsonb_build_object('id', stg, 'status', 'completed'));
    assert (select done_at is not null from public.todos where id = (td->>'id')::uuid), 'stage done elsewhere ticks the to-do';
    -- invoices
    iv := public.save_record('invoices', jsonb_build_object('number','PS-2612-090','bill_name','Todo client','sections','[{"title":"x","items":[{"description":"a","qty":1,"rate":500}]}]'::jsonb));
    td := public.save_record('todos', jsonb_build_object('title','Send invoice','link_kind','invoice_sent','invoice_id', iv->>'id'));
    perform public.todo_check((td->>'id')::uuid, true, '2026-12-03');
    assert (select status from public.invoices where id = (iv->>'id')::uuid) = 'sent', 'ticking sends the invoice';
    perform public.todo_check((td->>'id')::uuid, false);
    assert (select status from public.invoices where id = (iv->>'id')::uuid) = 'created' and (select sent_on from public.invoices where id = (iv->>'id')::uuid) is null, 'untick restores';
    td := public.save_record('todos', jsonb_build_object('title','Collect payment','link_kind','invoice_paid','invoice_id', iv->>'id'));
    perform public.invoice_status((iv->>'id')::uuid, 'paid', '2026-12-04', 'cash');
    assert (select done_at is not null from public.todos where id = (td->>'id')::uuid), 'paying elsewhere ticks the payment to-do';
    assert jsonb_array_length(public.todo_list()) >= 3;
    perform public.delete_record('todos', td->>'id'); perform public.restore_record('todos', td->>'id');
  end;
  perform public.dashboard();
  perform public.lookups();
  perform public.export_all();
  raise warning 'ALL DB TESTS PASSED';
end $$;
reset role;

-- ================================================================ security (v7)
-- Every money and data function refuses visitors and signed-in strangers; only the backup key can dump everything.
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
do $$ begin
  begin perform public.backup_dump(); raise exception 'FAIL anon backup_dump'; exception when insufficient_privilege then null; end;
  begin perform public.invoice_payment(gen_random_uuid(), 1); raise exception 'FAIL anon invoice_payment'; exception when insufficient_privilege then null; end;
  begin perform public.reverse_transaction(gen_random_uuid()); raise exception 'FAIL anon reverse'; exception when insufficient_privilege then null; end;
  begin perform public.save_record('clients', '{"name":"x"}'); raise exception 'FAIL anon save'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.schema_info; raise exception 'FAIL anon schema_info'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.transactions; raise exception 'FAIL anon transactions'; exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', false);   -- signed in, not a member
do $$ declare any_tx uuid; begin
  begin perform public.save_record('clients', '{"name":"x"}'); raise exception 'FAIL stranger save'; exception when insufficient_privilege then null; end;
  begin perform public.delete_record('clients', gen_random_uuid()::text); raise exception 'FAIL stranger delete'; exception when insufficient_privilege then null; end;
  begin perform public.invoice_payment(gen_random_uuid(), 1); raise exception 'FAIL stranger pay'; exception when insufficient_privilege then null; end;
  begin perform public.reverse_transaction(gen_random_uuid()); raise exception 'FAIL stranger reverse'; exception when insufficient_privilege then null; end;
  begin perform public.invoice_status(gen_random_uuid(), 'paid'); raise exception 'FAIL stranger status'; exception when insufficient_privilege then null; end;
  begin perform public.todo_check(gen_random_uuid(), true); raise exception 'FAIL stranger todo'; exception when insufficient_privilege then null; end;
  begin perform public.me_data(); raise exception 'FAIL stranger me_data'; exception when insufficient_privilege then null; end;
  begin perform public.backup_dump(); raise exception 'FAIL stranger backup'; exception when insufficient_privilege then null; end;
  begin insert into public.members (user_id, role) values ('22222222-2222-2222-2222-222222222222', 'owner'); raise exception 'FAIL stranger made themself a member';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.transactions) + (select count(*) from public.invoices) + (select count(*) from public.schema_info)
     + (select count(*) from storage.objects) <> 0 then raise exception 'FAIL stranger can read rows'; end if;
  begin update public.invoices set status = 'paid'; exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);   -- the owner
do $$ begin
  begin perform public.backup_dump(); raise exception 'FAIL the app itself can dump everything'; exception when insufficient_privilege then null; end;
  begin perform public.save_record('invoices', jsonb_build_object('id', (select id from public.invoices limit 1), 'status', 'paid', 'total', 1));
  end;
  if exists (select 1 from public.invoices where total = 1) then raise exception 'FAIL total editable'; end if;
end $$;
reset role;

set role service_role;
do $$ declare b jsonb := public.backup_dump(); begin
  if jsonb_array_length(b->'clients') = 0 or jsonb_array_length(b->'transactions') = 0 or b->>'schema_version' is null then
    raise exception 'FAIL backup missing data';
  end if;
  if not (b ? 'storage') then raise exception 'FAIL backup missing photo list'; end if;
end $$;
reset role;
select 'SECURITY TESTS PASSED' as result;

-- ================================================================ v10: firing earnings stay out of Finance
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
do $$ declare f jsonb; begin
  f := public.save_record('firings', jsonb_build_object('firing_type','glaze','fired_on','2026-12-07','firing_no','31','earned',2300));
  assert (select transaction_id from public.firings where id = (f->>'id')::uuid) is null, 'no Finance entry';
  f := public.save_record('firings', jsonb_build_object('firing_type','bisque','earned',500,'to_finance',true));
  assert (select count(*) from public.transactions where firing_id is not null) = 0, 'not even when asked';
  assert (select earned from public.firings where id = (f->>'id')::uuid) = 500, 'the amount stays on the firing';
end $$;
reset role;
select 'FIRING FINANCE TESTS PASSED' as result;

-- ================================================================ v9: flexible stages
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
do $$ declare pr jsonb; pid uuid; s1 uuid; s2 uuid; s3 uuid; nid uuid; v public.v_projects; tid uuid; begin
  pr := public.save_record('projects', '{"name":"Flexible","start_date":"2026-12-01"}');
  pid := (pr->>'id')::uuid;
  perform public.dev_old_stages(pid);
  assert (select count(*) from public.project_stages where project_id = pid) = 8;
  s1 := (select id from public.project_stages where project_id = pid and position = 1);
  s2 := (select id from public.project_stages where project_id = pid and position = 2);
  s3 := (select id from public.project_stages where project_id = pid and position = 3);
  -- add after stage 3
  nid := (public.stage_add(s3, 'Client visit', '2026-12-20')->>'id')::uuid;
  assert (select position from public.project_stages where id = nid) = 4;
  assert (select string_agg(position::text, ',' order by position) from public.project_stages where project_id = pid) = '1,2,3,4,5,6,7,8,9';
  assert (select name from public.project_stages where project_id = pid and position = 5) = 'Order Details';
  -- move it up, then down
  perform public.stage_move(nid, -1);
  assert (select position from public.project_stages where id = nid) = 3 and (select position from public.project_stages where id = s3) = 4;
  perform public.stage_move(nid, 1);
  assert (select position from public.project_stages where id = nid) = 4;
  assert (public.stage_move(s1, -1)->>'moved')::boolean = false, 'first stage cannot go up';
  -- skip stage 2; current stage is still stage 1, done 1 -> current passes over the skipped one
  perform public.save_record('project_stages', jsonb_build_object('id', s2, 'status', 'skipped'));
  perform public.save_record('project_stages', jsonb_build_object('id', s1, 'status', 'completed'));
  select * into v from public.v_projects where id = pid;
  assert v.current_stage = 'Sample', v.current_stage;
  assert v.total_stages = 8 and v.done_stages = 1;
  assert v.current_stage_started = (now() at time zone 'Asia/Kolkata')::date;
  -- a to-do on stage 3 starts the next waiting stage (the new one) when ticked
  tid := (public.save_record('todos', jsonb_build_object('title','Finish sample','link_kind','stage','project_stage_id', s3))->>'id')::uuid;
  perform public.todo_check(tid, true);
  assert (select status from public.project_stages where id = nid) = 'in_progress';
  perform public.todo_check(tid, false);
  assert (select status from public.project_stages where id = nid) = 'not_started';
  -- remove the new stage: its notes and photos go to the stage before it
  perform public.save_record('project_stages', jsonb_build_object('id', nid, 'notes', 'Loved the celadon'));
  insert into public.media (kind, path, stage_id, project_id) values ('stage', 'x/visit.jpg', nid, pid);
  perform public.stage_remove(nid);
  assert (select stage_id from public.media where path = 'x/visit.jpg') = s3;
  assert (select notes from public.project_stages where id = s3) like '%Client visit: Loved the celadon%';
  assert (select string_agg(position::text, ',' order by position) from public.project_stages where project_id = pid) = '1,2,3,4,5,6,7,8';
  assert public.schema_version() >= 10;
end $$;
reset role;
select 'STAGE TESTS PASSED' as result;

-- ================================================================ v11: pieces from a project's photos
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
do $$ declare pid uuid; sid uuid; m1 uuid; m2 uuid; m3 uuid; r jsonb; d jsonb; begin
  pid := (public.save_record('projects', '{"name":"Permanent objects"}')->>'id')::uuid;
  perform public.dev_old_stages(pid);
  sid := (select id from public.project_stages where project_id = pid and position = 3);
  insert into public.media (kind, path, thumb_path, stage_id, project_id) values ('stage', 'p/a.jpg', 'p/a_t.jpg', sid, pid) returning id into m1;
  insert into public.media (kind, path, stage_id, project_id) values ('stage', 'p/b.jpg', sid, pid) returning id into m2;
  insert into public.media (kind, path, stage_id, project_id) values ('stage', 'p/c.jpg', sid, pid) returning id into m3;
  r := public.pieces_from_photos(pid, array[m1, m2], true, 'sample');
  assert (r->>'count')::int = 2;
  assert (select string_agg(name, ' | ' order by name) from public.products where project_id = pid) = 'Permanent objects – sample 1 | Permanent objects – sample 2';
  assert (select count(*) from public.products where project_id = pid and status = 'commission' and primary_media_id is not null) = 2;
  r := public.pieces_from_photos(pid, array[m3, m1], false, 'piece');
  assert (r->>'count')::int = 1 and (select count(*) from public.media where product_id = (r->'ids'->>0)::uuid) = 2;
  assert (select name from public.products where id = (r->'ids'->>0)::uuid) = 'Permanent objects – piece 3';
  d := public.project_detail(pid);
  assert jsonb_array_length(d->'pieces') = 3;
  assert (select bool_and((x->>'in_gallery')::boolean) from jsonb_array_elements(d->'stages'->2->'media') x), 'stage photos marked as in the Gallery';
  -- a shared photo is still in use after one of its rows goes
  delete from public.media where id = m1;
  assert public.paths_in_use(array['p/a.jpg', 'p/zzz.jpg']) = array['p/a.jpg'];
  assert (public.product_detail((r->'ids'->>0)::uuid)->'product'->>'project_name') = 'Permanent objects';
  assert public.schema_version() >= 11;
end $$;
reset role;
select 'PIECES FROM PHOTOS TESTS PASSED' as result;

-- v28: an open linked to-do loses its link and keeps its client as a tag
do $$ declare c uuid; t uuid; r record; begin
  insert into public.clients (name) values ('Link Tag Client') returning id into c;
  insert into public.todos (title, link_kind, firing_type, client_id) values ('old linked', 'firing', 'glaze', c) returning id into t;
  update public.schema_info set version = 27;
  update public.todos x set tag_client_ids = case when x.client_id is null or x.client_id = any(x.tag_client_ids) then x.tag_client_ids else x.tag_client_ids || x.client_id end,
         link_kind = null, project_stage_id = null, invoice_id = null, firing_type = null, client_id = null
   where x.done_at is null and x.deleted_at is null and x.link_kind is not null and x.id = t;
  select * into r from public.todos where id = t;
  assert r.link_kind is null and r.client_id is null and r.tag_client_ids = array[c], 'link became a tag';
  update public.schema_info set version = 28;
end $$;

-- v31: a small project syncs its stages with a bulk one
do $$ declare b uuid; sm uuid; s1 uuid; s2 uuid; r record; n int; m uuid; begin
  insert into public.projects (name, category) values ('Bulk mugs', 'bulk') returning id into b;
  insert into public.projects (name, category) values ('Two plates', 'small') returning id into sm;
  select id into s2 from public.project_stages where project_id = b;                           -- Ready to dispatch
  perform public.stage_add(s2, 'Throwing', '2026-12-20'); perform public.stage_move((select id from public.project_stages where project_id = b and name = 'Throwing'), -1);
  select id into s1 from public.project_stages where project_id = b and name = 'Throwing';
  perform public.stage_add(s1, 'Glaze firing', '2026-12-28');
  update public.project_stages set planned_date = '2027-01-02' where id = s2;
  -- a photo on the small project's own stage moves across
  insert into public.media (project_id, stage_id, path, kind) values (sm, (select id from public.project_stages where project_id = sm), 'x/p.jpg', 'wip') returning id into m;
  perform public.project_sync(sm, b);
  assert (select string_agg(name || '@' || coalesce(planned_date::text, '-'), ',' order by position) from public.project_stages where project_id = sm)
       = 'Throwing@2026-12-20,Glaze firing@2026-12-28,Ready to dispatch@2027-01-02', 'copied in order with dates';
  assert (select stage_id from public.media where id = m) = (select id from public.project_stages where project_id = sm and name = 'Ready to dispatch'), 'photo moved by name';
  -- changes on the bulk project follow
  update public.project_stages set planned_date = '2026-12-22' where id = s1;
  update public.project_stages set status = 'completed' where id = s1;
  perform public.stage_add(s1, 'Bisque firing', '2026-12-24');
  update public.project_stages set name = 'Glaze firing (full kiln)' where project_id = b and name = 'Glaze firing';
  perform public.stage_move((select id from public.project_stages where project_id = b and name = 'Bisque firing'), 1);
  perform public.stage_remove((select id from public.project_stages where project_id = b and name = 'Ready to dispatch'));
  assert (select string_agg(name || '@' || coalesce(planned_date::text, '-') || '@' || status, ',' order by position) from public.project_stages where project_id = sm)
       = (select string_agg(name || '@' || coalesce(planned_date::text, '-') || '@' || status, ',' order by position) from public.project_stages where project_id = b), 'kept the same';
  assert (select count(*) from public.project_stages where project_id = sm and name = 'Throwing' and status = 'completed') = 1, 'done follows';
  assert (select count(*) from public.media where id = m and stage_id is not null) = 1, 'photo kept when its stage went';
  -- the small project's own tick doesn't touch the bulk one
  update public.project_stages set status = 'completed' where project_id = sm and name like 'Glaze firing%';
  assert (select status from public.project_stages where project_id = b and name like 'Glaze firing%') <> 'completed', 'one-way';
  -- no chains, no self
  begin perform public.project_sync(b, sm); raise exception 'FAIL chain allowed'; exception when sqlstate '22023' then null; end;
  -- stop: stages stay, links go
  perform public.project_sync(sm, null);
  select count(*) into n from public.project_stages where project_id = sm and follows_stage_id is not null;
  assert n = 0 and (select follows_project_id from public.projects where id = sm) is null, 'unsynced';
  update public.project_stages set planned_date = '2027-02-01' where id = s1;
  assert (select planned_date from public.project_stages where project_id = sm and name = 'Throwing') = '2026-12-22', 'no longer follows';
  -- deleting the bulk project leaves a synced one's stages alone
  perform public.project_sync(sm, b);
  delete from public.projects where id = b;
  assert (select count(*) from public.project_stages where project_id = sm) >= 1 and (select follows_project_id from public.projects where id = sm) is null, 'survives the other going';
end $$;

-- v32: a final piece switched to For sale goes back to Commission
do $$ declare pr uuid; begin
  insert into public.products (name, status, in_stock, pieces, from_final) values ('Final test', 'for_sale', 1, 1, true) returning id into pr;
  update public.schema_info set version = 31;
  update public.products set status = 'commission', in_stock = 0 where from_final and status in ('for_sale', 'not_for_sale') and id = pr;
  assert (select status from public.products where id = pr) = 'commission';
  update public.schema_info set version = 32;
end $$;

-- v33: a payee that slipped in as a client is archived, its payments keep the name
do $$ declare c uuid; k uuid; t uuid; begin
  insert into public.clients (name) values ('Razorpay test') returning id into c;
  insert into public.clients (name) values ('Real client test') returning id into k;
  insert into public.transactions (direction, amount, occurred_on, method, client_id) values ('out', 52, current_date, 'upi', c) returning id into t;
  insert into public.transactions (direction, amount, occurred_on, method, client_id) values ('out', 100, current_date, 'upi', k);
  insert into public.transactions (direction, amount, occurred_on, method, client_id) values ('in', 900, current_date, 'upi', k);
  update public.schema_info set version = 32;
  update public.transactions set person_name = coalesce(nullif(btrim(person_name), ''), 'Razorpay test'), client_id = null where client_id = c;
  update public.clients set archived_at = now() where id = c;
  assert (select person_name from public.transactions where id = t) = 'Razorpay test' and (select archived_at from public.clients where id = c) is not null;
  assert (select archived_at from public.clients where id = k) is null, 'a paying client stays';
  update public.schema_info set version = 33;
end $$;

-- v34: notes with photos
do $$ declare n uuid; r jsonb; begin
  n := (public.save_record('notes', jsonb_build_object('title', 'Glaze idea', 'body', 'Celadon over iron wash')) ->> 'id')::uuid;
  perform public.save_record('media', jsonb_build_object('kind', 'note', 'path', 'note/2026/a.webp', 'note_id', n));
  r := public.note_list();
  assert r -> 0 ->> 'title' = 'Glaze idea' and jsonb_array_length(r -> 0 -> 'media') = 1, 'listed with photo';
  perform public.delete_record('notes', n::text);
  assert jsonb_array_length(public.note_list()) = 0, 'deleted notes are hidden';
end $$;
