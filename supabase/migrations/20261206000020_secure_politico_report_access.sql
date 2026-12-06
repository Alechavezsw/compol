-- Políticos: solo leen informes compartidos con su perfil.
-- Admins/analistas de la org y super_admin siguen viendo todo el organismo.

drop policy if exists "reports_select" on public.ai_reports;
create policy "reports_select" on public.ai_reports
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      public.is_user_active()
      and public.app_org() = organization_id
      and public.app_role() in ('org_admin', 'org_analyst')
    )
    or (
      public.is_user_active()
      and public.app_role() = 'politico'
      and exists (
        select 1
        from public.politico_report_shares s
        where s.report_id = ai_reports.id
          and s.politico_id = auth.uid()
      )
    )
  );

-- No se puede compartir un informe a un político de otra organización
-- (salvo políticos sin org, que asigna la administración central).
create or replace function public.guard_politico_report_share()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  target_role public.user_role;
  target_org uuid;
  report_org uuid;
begin
  select role, organization_id into target_role, target_org
  from public.profiles
  where id = new.politico_id;

  if target_role is distinct from 'politico' then
    raise exception 'El destinatario tiene que ser un perfil Político';
  end if;

  select organization_id into report_org
  from public.ai_reports
  where id = new.report_id;

  if report_org is null then
    raise exception 'No se encontró el informe a compartir';
  end if;

  if target_org is not null and target_org is distinct from report_org then
    raise exception 'El político tiene que pertenecer a la organización del informe';
  end if;

  return new;
end;
$fn$;
