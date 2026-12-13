-- LOCAL TESTING ONLY. New projects now start with just "Ready to dispatch", but projects made before v19 carry
-- the old eight stages. Tests that exercise a long timeline call this to give a project those eight stages.
create or replace function public.dev_old_stages(pid uuid) returns jsonb
language plpgsql security invoker set search_path = public as $$
begin
  delete from public.project_stages where project_id = pid;
  insert into public.project_stages (project_id, position, name)
  select pid, s.pos, s.name from unnest(array['Project Brief','Reference Images','Sample','Order Details',
    'Bisque Firing','Glazing','Glaze Firing','Order Delivered']) with ordinality as s(name, pos);
  return public.project_detail(pid);
end $$;
grant execute on function public.dev_old_stages(uuid) to authenticated;
