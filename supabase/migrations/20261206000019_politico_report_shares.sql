-- Informes enviados al perfil de un político (lectura).
create table if not exists public.politico_report_shares (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.ai_reports(id) on delete cascade,
  politico_id uuid not null references public.profiles(id) on delete cascade,
  sent_by uuid references public.profiles(id) on delete set null,
  sent_at timestamptz not null default now(),
  unique (report_id, politico_id)
);

create index if not exists politico_report_shares_politico_idx
  on public.politico_report_shares (politico_id, sent_at desc);
create index if not exists politico_report_shares_report_idx
  on public.politico_report_shares (report_id);

alter table public.politico_report_shares enable row level security;

drop policy if exists "politico_report_shares_select" on public.politico_report_shares;
create policy "politico_report_shares_select" on public.politico_report_shares
  for select to authenticated
  using (
    public.is_super_admin()
    or politico_id = auth.uid()
    or exists (
      select 1 from public.ai_reports r
      where r.id = report_id
        and r.organization_id is not null
        and public.is_org_manager(r.organization_id)
    )
  );

drop policy if exists "politico_report_shares_write" on public.politico_report_shares;
create policy "politico_report_shares_write" on public.politico_report_shares
  for all to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.ai_reports r
      where r.id = report_id
        and r.organization_id is not null
        and public.is_org_manager(r.organization_id)
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.ai_reports r
      where r.id = report_id
        and r.organization_id is not null
        and public.is_org_manager(r.organization_id)
    )
  );

create or replace function public.guard_politico_report_share()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  target_role public.user_role;
begin
  select role into target_role from public.profiles where id = new.politico_id;
  if target_role is distinct from 'politico' then
    raise exception 'El destinatario tiene que ser un perfil Político';
  end if;
  return new;
end;
$fn$;

drop trigger if exists politico_report_shares_guard on public.politico_report_shares;
create trigger politico_report_shares_guard
  before insert or update on public.politico_report_shares
  for each row execute function public.guard_politico_report_share();
