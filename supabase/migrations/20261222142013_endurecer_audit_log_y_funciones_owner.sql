-- audit_log: solo usuarios con sesion y solo sus filas. Los disparadores no
-- cambian: escriben como postgres, que se salta RLS.
alter policy audit_log_insert_own on public.audit_log to authenticated with check (user_id = (select auth.uid()));
alter policy audit_log_select_own on public.audit_log to authenticated using (user_id = (select auth.uid()));

-- Las politicas que usan _owner_of_* pasan a authenticated: sin sesion ya no
-- devolvian nada, y asi anon no necesita ejecutar las funciones.
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies
    where schemaname = 'public' and coalesce(qual,'') || coalesce(with_check,'') like '%\_owner\_of\_%'
  loop
    execute format('alter policy %I on public.%I to authenticated', p.policyname, p.tablename);
  end loop;
end $$;

revoke execute on function public._owner_of_course(uuid), public._owner_of_file(uuid, uuid) from public, anon;
grant execute on function public._owner_of_course(uuid), public._owner_of_file(uuid, uuid) to authenticated, service_role;
