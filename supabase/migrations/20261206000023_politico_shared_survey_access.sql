-- Políticos sin (o con) organización: pueden leer encuestas vinculadas a
-- informes que les compartieron. Respuestas y answers siguen el mismo acceso.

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
        or (
          public.app_role() = 'politico'
          and exists (
            select 1
            from public.politico_report_shares sh
            join public.ai_reports r on r.id = sh.report_id
            where sh.politico_id = auth.uid()
              and r.survey_id = s.id
          )
        )
      )
  );
$function$;

create or replace function public.owns_response(rid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.responses r
    where r.id = rid
      and (
        r.surveyor_id = auth.uid()
        or public.can_read_org(r.organization_id)
        or public.can_read_survey(r.survey_id)
      )
  );
$function$;

drop policy if exists "responses_select" on public.responses;
create policy "responses_select" on public.responses
  for select to authenticated
  using (
    (public.is_user_active() and surveyor_id = auth.uid())
    or public.can_read_org(organization_id)
    or public.can_read_survey(survey_id)
  );

-- Conteos de encuestadores en el listado / resultados de solo lectura.
drop policy if exists "assignments_select" on public.survey_assignments;
create policy "assignments_select" on public.survey_assignments
  for select to authenticated
  using (
    (public.is_user_active() and surveyor_id = auth.uid())
    or public.can_manage_survey(survey_id)
    or public.can_read_survey(survey_id)
  );
