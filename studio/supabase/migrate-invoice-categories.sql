-- ONE-OFF: give invoice payments recorded before v20 their Finance categories. Run once in the SQL Editor,
-- after schema.sql (v20). Safe to run again: it only touches invoice payments that still have no category.
--
-- Each such payment is shared across the categories its invoice billed (firings, glazing, clay, open studio...),
-- in the same proportions a new payment would be. Same total, same date, same method.
-- Payments that were later reversed are left as they are (with their reversal they already net to zero).
-- At the end it lists the transactions that still have no category: those were added by hand, so pick one in the app.
do $$
declare x record; r record; whole numeric; n int; k int; left_ numeric; part numeric; done int := 0;
begin
  for x in
    select t.* from public.transactions t
    where t.invoice_id is not null and t.category_id is null and t.direction = 'in'
      and t.deleted_at is null and t.reverses_id is null
      and not exists (select 1 from public.transactions v where v.reverses_id = t.id and v.deleted_at is null)
  loop
    select sum(share), count(*) into whole, n from public.invoice_category_shares(x.invoice_id);
    if coalesce(whole, 0) <= 0 then continue; end if;
    k := 0; left_ := x.amount;
    for r in select * from public.invoice_category_shares(x.invoice_id) loop
      k := k + 1;
      part := case when k = n then left_ else round(x.amount * r.share / whole, 2) end;
      left_ := left_ - part;
      if k = 1 then
        update public.transactions set category_id = r.category_id, amount = part where id = x.id;   -- the original keeps the first share
      elsif part > 0 then
        insert into public.transactions (direction, amount, occurred_on, method, client_id, person_name, description, invoice_id, category_id)
        values ('in', part, x.occurred_on, x.method, x.client_id, x.person_name, x.description, x.invoice_id, r.category_id);
      end if;
    end loop;
    done := done + 1;
  end loop;
  raise notice '% invoice payment(s) given categories', done;
end $$;

-- Still without a category (added by hand):
select t.occurred_on as date, t.amount, coalesce(t.person_name, c.name, '') as "from / to", coalesce(t.description, '') as description,
       case t.direction when 'in' then 'Money earned' else 'Money spent' end as type
from public.transactions t left join public.clients c on c.id = t.client_id
where t.category_id is null and t.deleted_at is null and t.reverses_id is null
  and not exists (select 1 from public.transactions v where v.reverses_id = t.id and v.deleted_at is null)
order by t.occurred_on desc;
