-- ONE-OFF: bring projects made before v19 to the new shape. Run once in the SQL Editor, after schema.sql (v19).
-- Safe to run again: it only touches projects that still have the old stages.
--
-- For each such project:
--   * every stage note is kept, added to the end of the brief as "Stage name: note";
--   * every stage photo is kept, moved to the project's Images:
--       Brief / Reference stages -> Reference, a Delivered stage -> Final piece, everything else -> Work in progress;
--   * to-dos linked to an old stage move to the new stage;
--   * the old stages are replaced by one "Ready to dispatch" stage (done if the project was already completed).
-- Small / Bulk / Art can't be guessed: pick it by editing each project.
do $$
declare p record; nid uuid; extra text; moved int := 0;
begin
  for p in
    select pr.* from public.projects pr
    where exists (select 1 from public.project_stages s where s.project_id = pr.id and s.name <> 'Ready to dispatch')
  loop
    select string_agg(s.name || ': ' || btrim(s.notes), E'\n' order by s.position) into extra
      from public.project_stages s where s.project_id = p.id and btrim(coalesce(s.notes, '')) <> '';
    if extra is not null then
      update public.projects set description = nullif(concat_ws(E'\n\n', nullif(btrim(coalesce(description, '')), ''), extra), '')
       where id = p.id;
    end if;

    update public.project_stages set position = position + 1000 where project_id = p.id;
    insert into public.project_stages (project_id, position, name, status)
    values (p.id, 1, 'Ready to dispatch',
            case when p.status = 'completed' then 'completed' when p.start_date is not null then 'in_progress' else 'not_started' end)
    returning id into nid;

    update public.media m set project_id = p.id, stage_id = null,
           kind = case when s.name ~* 'brief|reference' then 'reference' when s.name ~* 'deliver|dispatch' then 'final' else 'wip' end
      from public.project_stages s where m.stage_id = s.id and s.project_id = p.id and s.id <> nid;
    update public.todos t set project_stage_id = nid
      from public.project_stages s where t.project_stage_id = s.id and s.project_id = p.id and s.id <> nid;

    delete from public.project_stages where project_id = p.id and id <> nid;
    moved := moved + 1;
  end loop;
  raise notice '% project(s) moved to the new layout', moved;
end $$;
