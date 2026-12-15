import { requireRole } from "@/lib/auth";
import Link from "next/link";
import {
  Activity,
  Building2,
  ClipboardList,
  MessagesSquare,
  Radar,
  Sparkles,
  UserPlus,
  Users,
  Vote,
} from "lucide-react";
import { Td, TableWrap, Th } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { OrgStatusBadge, SurveyStatusBadge } from "@/components/ui/badge";
import { OrgMark } from "@/components/org-mark";
import { Columns, Donut, TrendArea } from "@/components/charts/charts";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { addDays, dayKey, formatDayKey, todayKey } from "@/lib/stats";
import { formatDate, formatNumber } from "@/lib/utils";
import {
  ORG_STATUS_LABEL,
  ORG_TYPE_LABEL,
  ROLE_LABEL,
  SURVEY_STATUS_LABEL,
  type Organization,
  type OrgStatus,
  type OrgType,
  type Survey,
  type SurveyStatus,
  type UserRole,
} from "@/lib/types";

const ROLE_CHART_LABEL: Record<UserRole, string> = {
  super_admin: "Central",
  org_admin: "Político · edita",
  org_analyst: "Político · solo mira",
  politico: "Político · solo mira",
  surveyor: "Campo",
};

function toDonut(
  counts: Map<string, number>,
  labelOf: (key: string) => string,
): { name: string; value: number; percent: number }[] {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (!total) return [];
  return [...counts.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({
      name: labelOf(key),
      value,
      percent: (value / total) * 100,
    }));
}

export default async function AdminDashboard() {
  await requireRole(["super_admin"]);
  const supabase = await createClient();
  const today = todayKey();
  const since = `${addDays(today, -29)}T00:00:00-03:00`;

  const [
    orgRows,
    profileRows,
    surveyRows,
    responseDays,
    recentOrgs,
    recentSurveys,
    postsCount,
    reportsCount,
  ] = await Promise.all([
    supabase.from("organizations").select("id, type, status"),
    supabase.from("profiles").select("id, role, is_active"),
    supabase.from("surveys").select("id, status"),
    fetchAll<{ submitted_at: string | null }>((from, to) =>
      supabase
        .from("responses")
        .select("submitted_at")
        .eq("status", "completada")
        .gte("submitted_at", since)
        .order("id")
        .range(from, to),
    ),
    supabase.from("organizations").select("*").order("created_at", { ascending: false }).limit(5),
    supabase
      .from("surveys")
      .select("*, organizations(name)")
      .order("updated_at", { ascending: false })
      .limit(6),
    supabase.from("social_posts").select("id", { count: "exact", head: true }),
    supabase.from("ai_reports").select("id", { count: "exact", head: true }).eq("status", "listo"),
  ]);

  const orgs = orgRows.data ?? [];
  const profiles = profileRows.data ?? [];
  const surveys = surveyRows.data ?? [];

  const roleCounts = new Map<string, number>();
  for (const p of profiles) {
    roleCounts.set(p.role, (roleCounts.get(p.role) ?? 0) + 1);
  }
  const orgStatusCounts = new Map<string, number>();
  const orgTypeCounts = new Map<string, number>();
  for (const o of orgs) {
    orgStatusCounts.set(o.status, (orgStatusCounts.get(o.status) ?? 0) + 1);
    orgTypeCounts.set(o.type, (orgTypeCounts.get(o.type) ?? 0) + 1);
  }
  const surveyStatusCounts = new Map<string, number>();
  for (const s of surveys) {
    surveyStatusCounts.set(s.status, (surveyStatusCounts.get(s.status) ?? 0) + 1);
  }

  const byDay = new Map<string, number>();
  for (let i = 29; i >= 0; i -= 1) byDay.set(addDays(today, -i), 0);
  for (const r of responseDays) {
    if (!r.submitted_at) continue;
    const key = dayKey(r.submitted_at);
    if (byDay.has(key)) byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const caseTrend = [...byDay.entries()].map(([day, value]) => ({
    name: formatDayKey(day),
    value,
  }));
  const cases30 = [...byDay.values()].reduce((a, b) => a + b, 0);

  const rolesDonut = toDonut(roleCounts, (k) => ROLE_CHART_LABEL[k as UserRole] ?? ROLE_LABEL[k as UserRole] ?? k);
  const statusDonut = toDonut(orgStatusCounts, (k) => ORG_STATUS_LABEL[k as OrgStatus] ?? k);
  const typeDonut = toDonut(orgTypeCounts, (k) => ORG_TYPE_LABEL[k as OrgType] ?? k);
  const surveyBars = (["activa", "borrador", "pausada", "cerrada"] as SurveyStatus[]).map((status) => ({
    name: SURVEY_STATUS_LABEL[status],
    value: surveyStatusCounts.get(status) ?? 0,
  }));

  const orgList = (recentOrgs.data ?? []) as Organization[];
  const surveyList = (recentSurveys.data ?? []) as (Survey & {
    organizations: { name: string } | null;
  })[];
  const activeSurveys = surveyStatusCounts.get("activa") ?? 0;
  const activeUsers = profiles.filter((p) => p.is_active).length;

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-[28px] border border-[var(--border)] bg-[#07131c] px-6 py-7 text-slate-100 sm:px-8">
        <div className="pointer-events-none absolute -left-16 -top-20 size-64 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 size-56 rounded-full bg-teal-400/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-xl">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-cyan-200/80 uppercase">
              Administración central
            </p>
            <h1 className="display mt-2 text-[34px] leading-none text-white sm:text-[42px]">
              Panel general
            </h1>
            <p className="mt-3 text-sm text-slate-400">
              Clientes, usuarios, operativos y campo en una sola lectura. Abrí una tarjeta para
              seguir.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/organizaciones/nueva"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-[13px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
            >
              <Building2 className="size-3.5 opacity-70" />
              Nueva organización
            </Link>
            <Link
              href="/admin/usuarios/nuevo"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-[13px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
            >
              <UserPlus className="size-3.5 opacity-70" />
              Nuevo usuario
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Organizaciones"
          value={formatNumber(orgs.length)}
          icon={<Building2 className="size-4" />}
          hint={`${formatNumber(orgStatusCounts.get("activa") ?? 0)} activas`}
          href="/admin/organizaciones"
        />
        <StatCard
          label="Usuarios"
          value={formatNumber(profiles.length)}
          icon={<Users className="size-4" />}
          tone="accent"
          hint={`${formatNumber(activeUsers)} activos`}
          href="/admin/usuarios"
        />
        <StatCard
          label="Encuestas"
          value={formatNumber(surveys.length)}
          icon={<ClipboardList className="size-4" />}
          tone="warning"
          hint={`${formatNumber(activeSurveys)} en campo`}
          href="/admin/encuestas"
        />
        <StatCard
          label="Casos (30 días)"
          value={formatNumber(cases30)}
          icon={<MessagesSquare className="size-4" />}
          tone="success"
          hint={`${formatNumber(postsCount.count ?? 0)} notas · ${formatNumber(reportsCount.count ?? 0)} informes`}
          href="/admin/encuestas"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Usuarios por rol</CardTitle>
            <Link href="/admin/usuarios" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver
            </Link>
          </CardHeader>
          <CardContent className="pt-2">
            {rolesDonut.length ? (
              <Donut data={rolesDonut} height={240} />
            ) : (
              <EmptyChart text="Todavía no hay usuarios para graficar." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Organizaciones por estado</CardTitle>
            <Link
              href="/admin/organizaciones"
              className="text-sm font-medium text-[var(--primary)] hover:underline"
            >
              Ver
            </Link>
          </CardHeader>
          <CardContent className="pt-2">
            {statusDonut.length ? (
              <Donut data={statusDonut} height={240} />
            ) : (
              <EmptyChart text="Creá la primera organización para ver el reparto." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tipo de cliente</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {typeDonut.length ? (
              <Donut data={typeDonut} height={240} />
            ) : (
              <EmptyChart text="Sin clientes tipificados todavía." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-[var(--primary)]" />
              <CardTitle>Campo · últimos 30 días</CardTitle>
            </div>
            <p className="text-xs text-[var(--muted)]">{formatNumber(cases30)} casos completados</p>
          </CardHeader>
          <CardContent className="pt-2">
            <TrendArea data={caseTrend} height={240} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Encuestas por estado</CardTitle>
            <Link href="/admin/encuestas" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver
            </Link>
          </CardHeader>
          <CardContent className="pt-2">
            {surveys.length ? (
              <Columns data={surveyBars} height={240} />
            ) : (
              <EmptyChart text="Cuando haya operativos, acá se ve el estado." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Link
          href="/cliente/electoral"
          className="flex items-center gap-4 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
        >
          <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <Vote className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-[var(--foreground)]">Electoral San Juan</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              Resultados, zonas, municipales y proyecciones
            </p>
          </div>
        </Link>
        <Link
          href="/cliente/redes"
          className="flex items-center gap-4 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
        >
          <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--warning-soft)] text-[var(--warning)]">
            <Radar className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-[var(--foreground)]">Radar de conversación</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {formatNumber(postsCount.count ?? 0)} notas clasificadas en la plataforma
            </p>
          </div>
        </Link>
        <Link
          href="/cliente/informes"
          className="flex items-center gap-4 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
        >
          <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-[var(--foreground)]">Biblioteca de informes</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {formatNumber(reportsCount.count ?? 0)} informes listos para lectura política
            </p>
          </div>
        </Link>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Últimos operativos</CardTitle>
            <Link href="/admin/encuestas" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver todos
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {surveyList.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                Todavía no hay encuestas cargadas.
              </p>
            ) : (
              <TableWrap minWidth={420}>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)]">
                      <Th>Encuesta</Th>
                      <Th>Estado</Th>
                      <Th className="text-right">Meta (casos)</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {surveyList.map((s) => (
                      <tr
                        key={s.id}
                        className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                      >
                        <Td className="font-medium">
                          {s.title}
                          <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
                            {s.organizations?.name ?? "—"}
                          </span>
                        </Td>
                        <Td>
                          <SurveyStatusBadge status={s.status} endsAt={s.ends_at} />
                        </Td>
                        <Td className="text-right tabular-nums">
                          {formatNumber(s.target_responses)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Altas recientes</CardTitle>
            <Link
              href="/admin/organizaciones"
              className="text-sm font-medium text-[var(--primary)] hover:underline"
            >
              Ver todas
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {orgList.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                Todavía no hay organizaciones.
              </p>
            ) : (
              orgList.map((o) => (
                <Link
                  key={o.id}
                  href={`/admin/organizaciones/${o.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3 transition-colors hover:bg-[var(--surface-2)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <OrgMark type={o.type} brandColor={o.brand_color} name={o.name} id={o.id} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--foreground)]">{o.name}</p>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {ORG_TYPE_LABEL[o.type]} · alta {formatDate(o.created_at)}
                      </p>
                    </div>
                  </div>
                  <OrgStatusBadge status={o.status} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[240px] items-center justify-center px-6 text-center text-sm text-[var(--muted)]">
      {text}
    </div>
  );
}
