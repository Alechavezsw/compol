-- Rompe la recursión RLS:
--   ai_reports.reports_select → politico_report_shares
--   politico_report_shares_*  → ai_reports
-- Helpers SECURITY DEFINER (owner postgres) leen sin reentrar policies.

create or replace function public.politico_has_report_share(rid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
    from public.politico_report_shares s
    where s.report_id = rid
      and s.politico_id = auth.uid()
  );
$function$;

create or replace function public.can_manage_report(rid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.is_super_admin()
      or exists (
        select 1
        from public.ai_reports r
        where r.id = rid
          and r.organization_id is not null
          and public.is_org_manager(r.organization_id)
      );
$function$;

create or replace function public.politico_can_read_shared_survey(sid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.app_role() = 'politico'
    and exists (
      select 1
      from public.politico_report_shares sh
      join public.ai_reports r on r.id = sh.report_id
      where sh.politico_id = auth.uid()
        and r.survey_id = sid
    );
$function$;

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
      and public.politico_has_report_share(id)
    )
  );

drop policy if exists "politico_report_shares_select" on public.politico_report_shares;
create policy "politico_report_shares_select" on public.politico_report_shares
  for select to authenticated
  using (
    public.is_super_admin()
    or politico_id = auth.uid()
    or public.can_manage_report(report_id)
  );

drop policy if exists "politico_report_shares_write" on public.politico_report_shares;
create policy "politico_report_shares_write" on public.politico_report_shares
  for all to authenticated
  using (
    public.is_super_admin()
    or public.can_manage_report(report_id)
  )
  with check (
    public.is_super_admin()
    or public.can_manage_report(report_id)
  );

-- can_read_survey usa el helper (sin subquery directa a tablas con policies cruzadas).
create or replace function public.can_read_survey(sid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.is_user_active() and exists (
    select 1
    from public.surveys s
    where s.id = sid
      and (
        public.is_super_admin()
        or s.organization_id = public.app_org()
        or exists (
          select 1 from public.survey_assignments a
          where a.survey_id = s.id and a.surveyor_id = auth.uid()
        )
        or public.politico_can_read_shared_survey(s.id)
      )
  );
$function$;
