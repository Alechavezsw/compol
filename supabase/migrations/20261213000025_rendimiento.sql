-- Rendimiento de lectura: índices que faltaban y reglas de acceso (RLS) que se
-- evalúan una vez por consulta en lugar de una vez por fila.
--
-- Qué pasaba: `answers_select` llamaba a owns_response(response_id) por cada
-- respuesta leída, y esa función vuelve a buscar la entrevista y el perfil del
-- usuario (rol, organización, si está activo). Para analizar una encuesta de
-- 5.000 entrevistas con 20 preguntas eso son 100.000 filas y cientos de miles
-- de búsquedas internas. `responses_select` hacía lo mismo por entrevista.
--
-- El acceso NO cambia: cada regla nueva permite exactamente lo mismo que la
-- anterior. Solo se adelantan las ramas baratas (administración central y
-- miembros de la organización), que Postgres calcula una sola vez por consulta
-- por estar envueltas en `(select ...)`, y la rama cara queda al final para los
-- casos que la necesitan (encuestador propio, político con informe compartido).

-- ----------------------------------------------------------------------------
-- Índices
-- ----------------------------------------------------------------------------

-- El resumen, el equipo y los informes filtran entrevistas por organización y estado.
create index if not exists responses_org_status_idx
  on public.responses (organization_id, status);

-- Las respuestas se leen por pregunta en orden de id (paginado estable) y se
-- buscan por entrevista al borrar o editar una.
create index if not exists answers_question_id_idx
  on public.answers (question_id, id);
create index if not exists answers_response_idx
  on public.answers (response_id);

-- ----------------------------------------------------------------------------
-- Funciones auxiliares (security definer: no vuelven a pasar por RLS)
-- ----------------------------------------------------------------------------

-- Organización del usuario si está activo; null si no tiene o está bloqueado.
create or replace function public.app_org_active()
returns uuid
language sql stable security definer set search_path = public as $fn$
  select organization_id from public.profiles
   where id = auth.uid() and is_active and organization_id is not null;
$fn$;

-- Ids de las entrevistas de la organización del usuario activo. Equivale a la
-- rama "miembro de la organización" de owns_response, pero se arma una vez.
create or replace function public.org_response_ids()
returns setof uuid
language sql stable security definer set search_path = public as $fn$
  select r.id from public.responses r
   where r.organization_id = public.app_org_active();
$fn$;

-- ----------------------------------------------------------------------------
-- Reglas de lectura
-- ----------------------------------------------------------------------------

-- Antes: (activo y encuestador propio) o can_read_org(org) o can_read_survey(encuesta).
-- can_read_org(org) = super_admin o (activo y app_org() = org); app_org() ya exige activo.
drop policy if exists "responses_select" on public.responses;
create policy "responses_select" on public.responses
  for select to authenticated
  using (
    (select public.is_super_admin())
    or organization_id = (select public.app_org_active())
    or ((select public.is_user_active()) and surveyor_id = (select auth.uid()))
    or public.can_read_survey(survey_id)
  );

-- Antes: owns_response(response_id), que sigue siendo la última rama.
drop policy if exists "answers_select" on public.answers;
create policy "answers_select" on public.answers
  for select to authenticated
  using (
    (select public.is_super_admin())
    or response_id in (select public.org_response_ids())
    or public.owns_response(response_id)
  );
