-- Zona de incidencia del perfil (sobre todo políticos): provincia o departamentos.
alter table public.profiles
  add column if not exists incidence_scope text
    check (incidence_scope is null or incidence_scope in ('provincia', 'departamentos')),
  add column if not exists incidence_departments text[] not null default '{}'::text[];

comment on column public.profiles.incidence_scope is
  'Zona de incidencia política: provincia (toda San Juan) o departamentos seleccionados.';
comment on column public.profiles.incidence_departments is
  'Slugs de departamentos de San Juan cuando incidence_scope = departamentos.';

create index if not exists profiles_incidence_scope_idx
  on public.profiles (incidence_scope)
  where incidence_scope is not null;
