import { cache, Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Globe,
  MapPin,
  Radar,
  Sparkles,
  Target,
  Timer,
  UserRound,
  Vote,
} from "lucide-react";
import { EmptyState, Progress } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, SurveyStatusBadge } from "@/components/ui/badge";
import { FieldTrend } from "@/components/charts/charts";
import { BcraSnapshotSection } from "@/components/economic/bcra-snapshot";
import { PulseBoard } from "@/components/pulse/pulse-board";
import { LiveRefresh } from "@/components/results/live-refresh";
import { createClient } from "@/lib/supabase/server";
import { isClientReadOnly, requireClientViewer, requireOrganization } from "@/lib/auth";
import { loadSurveyData } from "@/lib/analytics";
import { loadDashboard } from "@/lib/dashboard";
import { listNotificationsForUser } from "@/lib/notifications";
import { signed } from "@/lib/pulse";
import { buildPulse } from "@/lib/pulse-build";
import { moodLabel } from "@/lib/social/analytics";
import { formatDayKey, todayKey } from "@/lib/stats";
import { cn, formatDate, formatNumber, formatPercent } from "@/lib/utils";
import type { UserRole } from "@/lib/types";

type DashboardView = "territorio" | "operativo";

/**
 * El resumen tiene dos lecturas: qué piensa la gente (territorio) y cómo va el
 * trabajo de campo (operativo). Van en pestañas para no apilar todo en una página.
 */
function DashboardTabs({ view, selected, readOnly }: { view: DashboardView; selected?: string; readOnly: boolean }) {
  const tabs: { id: DashboardView; label: string; hint: string; icon: React.ReactNode }[] = [
    { id: "territorio", label: "Territorio", hint: "Qué opina la gente", icon: <MapPin className="size-4" /> },
    {
      id: "operativo",
      label: readOnly ? "Panorama" : "Operativo",
      hint: readOnly ? "Encuestas e informes" : "Campo, ritmo y equipo",
      icon: <Activity className="size-4" />,
    },
  ];
  return (
    <nav
      aria-label="Vistas del resumen"
      className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-card)] sm:inline-grid sm:w-auto"
    >
      {tabs.map((tab) => {
        const params = new URLSearchParams();
        if (selected) params.set("encuesta", selected);
        if (tab.id !== "territorio") params.set("vista", tab.id);
        const query = params.toString();
        const on = tab.id === view;
        return (
          <Link
            key={tab.id}
            href={query ? `/cliente?${query}` : "/cliente"}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-2.5 transition-colors",
              on
                ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-sm"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]",
            )}
          >
            {tab.icon}
            <span className="min-w-0 text-left">
              <span className="block text-sm font-semibold leading-tight">{tab.label}</span>
              <span className={cn("block truncate text-[11px] leading-tight", on ? "opacity-80" : "")}>{tab.hint}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

type Attention = { tone: "danger" | "warning" | "primary"; icon: React.ReactNode; title: string; detail: string; href: string };

const dashboard = cache(async function dashboard() {
  const { organization } = await requireOrganization(["org_admin", "org_analyst", "politico"]);
  const supabase = await createClient();
  return loadDashboard(supabase, organization.id, todayKey());
});

export default async function ClienteDashboard({
  searchParams,
}: {
  searchParams: Promise<{ encuesta?: string | string[]; vista?: string | string[] }>;
}) {
  const viewer = await requireClientViewer(["org_admin", "org_analyst", "politico"]);
  const { profile, organization } = viewer;
  const firstName = profile.full_name.split(" ")[0] || "equipo";
  const readOnly = isClientReadOnly(profile.role);
  const { encuesta, vista } = await searchParams;
  const selected = Array.isArray(encuesta) ? encuesta[0] : encuesta;
  const view: DashboardView = (Array.isArray(vista) ? vista[0] : vista) === "operativo" ? "operativo" : "territorio";

  if (!organization) {
    const [notifications, shares] = await Promise.all([
      listNotificationsForUser(profile.id, 8),
      (async () => {
        const supabase = await createClient();
        const { data } = await supabase
          .from("politico_report_shares")
          .select("sent_at, ai_reports(id, title)")
          .eq("politico_id", profile.id)
          .order("sent_at", { ascending: false })
          .limit(6);
        return data ?? [];
      })(),
    ]);
    const unread = notifications.filter((n) => !n.read_at).length;

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-[28px] bg-[#07131c] px-6 py-7 text-slate-100 shadow-[0_28px_70px_-32px_rgba(7,30,45,0.55)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -left-16 -top-20 size-64 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -right-10 bottom-0 size-56 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="relative min-w-0">
            <p className="text-[12px] font-semibold tracking-[0.18em] text-cyan-200/80 uppercase">
              Lectura política
            </p>
            <h1 className="display mt-2 text-[34px] leading-none text-white sm:text-[42px]">
              Hola, {firstName}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-slate-400">
              Tu panel personal. Los informes que te envíen aparecen acá y en la biblioteca; también te
              avisamos con una notificación.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <ButtonLink href="/cliente/informes" className="h-11 bg-cyan-300 text-slate-950 hover:bg-cyan-200">
                Ver biblioteca
              </ButtonLink>
              <ButtonLink href="/cliente/electoral" variant="outline" className="h-11 border-white/20 bg-white/5 text-white hover:bg-white/10">
                Electoral
              </ButtonLink>
              <ButtonLink href="/cliente/economia" variant="outline" className="h-11 border-white/20 bg-white/5 text-white hover:bg-white/10">
                Economía BCRA
              </ButtonLink>
            </div>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-3">
          <StatCard
            label="Informes recibidos"
            value={formatNumber(shares.length)}
            icon={<Sparkles className="size-4" />}
            hint="En tu biblioteca de lectura"
            href="/cliente/informes"
            tone="accent"
          />
          <StatCard
            label="Sin leer"
            value={formatNumber(unread)}
            icon={<Activity className="size-4" />}
            hint="Notificaciones nuevas"
            tone="warning"
          />
          <StatCard
            label="Electoral"
            value="SJ"
            icon={<Vote className="size-4" />}
            hint="Resultados, zonas y proyecciones"
            href="/cliente/electoral"
            tone="success"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Últimos informes</CardTitle>
            <Link href="/cliente/informes" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver todos
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {shares.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--muted)]">
                Todavía no te enviaron informes. Cuando lleguen, también vas a ver la campana arriba.
              </p>
            ) : (
              <ul className="space-y-2">
                {shares.map((row) => {
                  const report = row.ai_reports as { id: string; title: string } | null;
                  if (!report) return null;
                  return (
                    <li key={report.id}>
                      <Link
                        href={`/cliente/informes/${report.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2.5 transition-colors hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
                      >
                        <span className="truncate font-medium text-[var(--foreground)]">{report.title}</span>
                        <span className="shrink-0 text-xs text-[var(--muted)]">{formatDate(row.sent_at)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <section aria-labelledby="economia-bcra" className="space-y-4 pt-2">
          <h2 id="economia-bcra" className="sr-only">
            Economía BCRA
          </h2>
          <Suspense
            fallback={
              <div className="h-40 animate-pulse rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)]" />
            }
          >
            <BcraSnapshotSection compact />
          </Suspense>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[28px] bg-[#07131c] px-6 py-7 text-slate-100 shadow-[0_28px_70px_-32px_rgba(7,30,45,0.55)] sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -left-16 -top-20 size-64 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 size-56 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(148,163,184,0.35)_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold tracking-[0.18em] text-cyan-200/80 uppercase">
              {readOnly ? "Lectura política" : `Hola, ${firstName}`}
            </p>
            <h1 className="display mt-2 text-[34px] leading-none text-white sm:text-[42px]">{organization.name}</h1>
            <p className="mt-3 max-w-xl text-sm text-slate-400">
              {readOnly
                ? "El pulso del territorio y lo que la gente está diciendo, sin pantallas de operación."
                : "El territorio en un mapa, lo que opina la gente y lo que necesita atención hoy."}
            </p>
            <Suspense fallback={<div className="mt-5 h-8 w-72 animate-pulse rounded-full bg-white/10" />}>
              <HeroChips />
            </Suspense>
          </div>
          <div className="flex flex-wrap gap-2">
            {profile.role === "org_admin" ? (
              <ButtonLink href="/cliente/encuestas/nueva" className="h-12 bg-cyan-300 text-slate-950 hover:bg-cyan-200">
                Nueva encuesta
              </ButtonLink>
            ) : null}
            <ButtonLink
              href="/cliente/electoral"
              variant="outline"
              className="h-12 border-white/20 bg-white/5 text-white hover:bg-white/10"
            >
              <Vote />
              Electoral
            </ButtonLink>
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="h-24 animate-pulse rounded-[22px] bg-[var(--surface-2)]" />}>
        <AttentionSection role={profile.role} />
      </Suspense>

      <DashboardTabs view={view} selected={selected} readOnly={readOnly} />

      {view === "territorio" ? (
        <>
          <Suspense key={selected ?? "principal"} fallback={<DashboardFallback />}>
            <Territory selected={selected} />
          </Suspense>

          <section aria-labelledby="economia-bcra" className="space-y-4 pt-2">
            <h2 id="economia-bcra" className="sr-only">
              Economía BCRA
            </h2>
            <Suspense
              fallback={
                <div className="h-40 animate-pulse rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)]" />
              }
            >
              <BcraSnapshotSection compact />
            </Suspense>
          </section>
        </>
      ) : (
        <section aria-label={readOnly ? "Panorama" : "Operativo"}>
          <Suspense fallback={<DashboardFallback />}>
            <DashboardBody role={profile.role} />
          </Suspense>
        </section>
      )}
    </div>
  );
}

/** Mapa y gráficos de una encuesta: la lectura política del territorio. */
async function Territory({ selected }: { selected?: string }) {
  const { surveys, countBySurvey, socialDays } = await dashboard();
  const withCases = surveys
    .filter((s) => (countBySurvey.get(s.id) ?? 0) > 0)
    .sort(
      (a, b) =>
        Number(b.status === "activa") - Number(a.status === "activa") ||
        (countBySurvey.get(b.id) ?? 0) - (countBySurvey.get(a.id) ?? 0),
    );
  const current = withCases.find((s) => s.id === selected) ?? withCases[0];
  if (!current) return null;

  const data = await loadSurveyData(await createClient(), current.id);
  const pulse = data ? buildPulse(data) : null;
  if (!pulse) return null;

  return (
    <section aria-labelledby="territorio" className="space-y-4">
      {current.status === "activa" ? <LiveRefresh intervalMs={60_000} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="territorio" className="display text-3xl text-balance text-[var(--foreground)]">
            Pulso del territorio
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{current.title}</p>
        </div>
        <Link href={`/cliente/encuestas/${current.id}/resultados`} className="text-sm font-medium text-[var(--primary)] hover:underline">
          Ver resultados completos
        </Link>
      </div>
      {withCases.length > 1 ? (
        <nav aria-label="Encuesta" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {withCases.map((s) => (
            <Link
              key={s.id}
              href={`/cliente?encuesta=${encodeURIComponent(s.id)}`}
              scroll={false}
              aria-current={s.id === current.id ? "page" : undefined}
              className={cn(
                "max-w-80 shrink-0 truncate rounded-xl border px-3 py-2 text-sm font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
                s.id === current.id
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]",
              )}
            >
              {s.title}
            </Link>
          ))}
        </nav>
      ) : null}
      <PulseBoard key={current.id} data={pulse} social={socialDays} target={current.target_responses} live={current.status === "activa"} />
    </section>
  );
}

async function HeroChips() {
  const { active, days, social } = await dashboard();
  const todayCount = days.at(-1)?.value ?? 0;
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[12px] text-slate-200">
        <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" />
        {formatNumber(todayCount)} casos hoy
      </span>
      <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[12px] text-slate-200">
        {formatNumber(active.length)} en campo
      </span>
      <Link
        href="/cliente/redes?dias=7"
        className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1.5 text-[12px] text-cyan-100 hover:bg-cyan-400/15"
      >
        Radar {social.total ? signed(social.mood) : "en espera"}
      </Link>
    </div>
  );
}

function DashboardFallback() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="h-48 animate-pulse rounded-[22px] bg-[var(--surface-2)]" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-[22px] bg-[var(--surface-2)]" />
        ))}
      </div>
    </div>
  );
}

async function DashboardBody({ role }: { role: UserRole }) {
  const readOnly = isClientReadOnly(role);
  const {
    surveys,
    active,
    completedCount,
    countBySurvey,
    days,
    paceBySurvey,
    reports,
    social,
    control,
  } = await dashboard();

  const totalTarget = active.reduce((sum, s) => sum + s.target_responses, 0);
  const activeDone = active.reduce((sum, s) => sum + (countBySurvey.get(s.id) ?? 0), 0);
  const todayCount = days.at(-1)?.value ?? 0;
  const last14 = days.reduce((s, d) => s + d.value, 0);
  const socialLabel = social.total ? moodLabel(social.mood) : null;

  return (
    <div className="space-y-6">
      {!readOnly ? (
      <section className="rounded-[22px] border border-[var(--border)] bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[var(--primary)] uppercase">Hoy en campo</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--foreground)] tabular-nums">{formatNumber(control.today)} casos</h2>
          </div>
          <p className="text-xs text-[var(--muted)]">
            {control.quality.express
              ? `${control.quality.express} exprés · `
              : ""}
            {control.surveyors.filter((s) => s.stalled).length
              ? `${control.surveyors.filter((s) => s.stalled).length} sin cargar hoy`
              : "El equipo está cargando"}
          </p>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Equipo</p>
            <ul className="space-y-2">
              {control.surveyors.length === 0 ? (
                <li className="text-sm text-[var(--muted)]">Nadie asignado a un operativo activo.</li>
              ) : (
                control.surveyors.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-2)] px-3 py-2">
                    <span className="inline-flex min-w-0 items-center gap-2 text-sm text-[var(--foreground)]">
                      <UserRound className="size-3.5 shrink-0 text-[var(--muted)]" />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className={cn("text-xs font-medium tabular-nums", s.stalled ? "text-[var(--warning)]" : "text-[var(--success)]")}>
                      {s.stalled ? "Sin carga" : `${s.today} hoy`}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Departamentos</p>
            <ul className="space-y-2">
              {control.zones.length === 0 ? (
                <li className="text-sm text-[var(--muted)]">Todavía no hay cuotas por departamento.</li>
              ) : (
                control.zones.map((z) => (
                  <li key={z.zone}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                        <MapPin className="size-3.5" />
                        {z.zone}
                      </span>
                      <span className="tabular-nums text-[var(--foreground)]">
                        {z.done}/{z.quota} · hoy {z.today}
                      </span>
                    </div>
                    <Progress value={z.done} max={z.quota} className="mt-1.5" tone={z.done >= z.quota ? "success" : "primary"} />
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Encuestas en campo"
          value={formatNumber(active.length)}
          icon={<Activity className="size-4" />}
          tone="success"
          hint={`${surveys.length} en total · ${surveys.filter((s) => s.web_enabled).length} con canal web`}
        />
        <StatCard
          label="Casos completados · todas las encuestas"
          value={formatNumber(completedCount)}
          icon={<ClipboardList className="size-4" />}
          hint={`${formatNumber(todayCount)} hoy · ${formatNumber(last14)} en 14 días`}
        />
        <StatCard
          label="Avance de lo que está en campo"
          value={formatPercent(totalTarget ? (activeDone / totalTarget) * 100 : 0)}
          icon={<Target className="size-4" />}
          tone="accent"
          hint={`${formatNumber(activeDone)} de ${formatNumber(totalTarget)} casos`}
        />
        <Link href="/cliente/redes?dias=7" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            label="Radar de conversación (7 días)"
            value={social.total ? signed(social.mood) : "—"}
            icon={<Radar className="size-4" />}
            tone={socialLabel?.tone === "success" ? "success" : "warning"}
            hint={social.total && socialLabel ? `${socialLabel.text} · ${formatNumber(social.total)} ${social.total === 1 ? "nota" : "notas"}` : "Sin notas esta semana"}
            className="h-full"
          />
        </Link>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Ritmo de recolección</CardTitle>
            <p className="mt-1 text-sm text-[var(--muted)]">Casos cerrados por día en los últimos 14 días, campo y web</p>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <FieldTrend data={days} />
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Encuestas</CardTitle>
            <Link href="/cliente/encuestas" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver todas
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {surveys.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="size-5" />}
                title="Todavía no hay encuestas"
                description="Creá tu primer cuestionario y salí a campo o publicalo en la web."
                action={role === "org_admin" ? <ButtonLink href="/cliente/encuestas/nueva">Crear encuesta</ButtonLink> : null}
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {surveys.slice(0, 6).map((s) => {
                  const done = countBySurvey.get(s.id) ?? 0;
                  const pace = paceBySurvey.get(s.id);
                  return (
                    <Link
                      key={s.id}
                      href={s.status === "borrador" ? `/cliente/encuestas/${s.id}` : `/cliente/encuestas/${s.id}/resultados`}
                      className="group rounded-2xl border border-[var(--border)] p-4 transition-all hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--primary)_40%,var(--border))] hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="line-clamp-2 font-medium text-[var(--foreground)] group-hover:text-[var(--primary)]">{s.title}</p>
                        <SurveyStatusBadge status={s.status} endsAt={s.ends_at} />
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
                        {s.web_enabled ? <Globe className="size-3" /> : null}
                        {s.geography ?? "Sin ámbito"} · cierre {formatDate(s.ends_at)}
                      </p>
                      <div className="mt-4 flex items-center gap-3">
                        <Progress value={done} max={s.target_responses} className="flex-1" tone={pace?.status === "atrasada" ? "accent" : "primary"} />
                        <span className="shrink-0 text-xs tabular-nums text-[var(--muted)]">
                          {formatNumber(done)}/{formatNumber(s.target_responses)}
                        </span>
                      </div>
                      {pace?.eta && pace.status !== "cumplida" ? (
                        <p className={cn("mt-2 text-[11px] font-medium", pace.status === "atrasada" ? "text-[var(--danger)]" : "text-[var(--success)]")}>
                          {pace.status === "atrasada" ? "Atrasada" : "En ritmo"} · meta estimada el {formatDayKey(pace.eta)}
                        </p>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Últimos informes</CardTitle>
            <Link href="/cliente/informes" className="text-sm font-medium text-[var(--primary)] hover:underline">
              Ver biblioteca
            </Link>
          </CardHeader>
          <CardContent className="space-y-2 pt-4">
            {reports.length === 0 ? (
              <div className="py-6 text-center">
                <Sparkles className="mx-auto size-5 text-[var(--muted)]" />
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {readOnly ? "Todavía no hay informes en la biblioteca." : "Todavía no generaste informes con IA."}
                </p>
                {!readOnly ? (
                  <ButtonLink href="/cliente/informes" size="sm" variant="secondary" className="mt-3">
                    Generar el primero
                  </ButtonLink>
                ) : null}
              </div>
            ) : (
              reports.map((r) => (
                <Link key={r.id} href={`/cliente/informes/${r.id}`} className="block rounded-xl border border-[var(--border)] p-3 transition-colors hover:bg-[var(--surface-2)]">
                  <p className="line-clamp-2 text-sm font-medium text-[var(--foreground)]">{r.title}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">{formatDate(r.created_at)}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Lo que necesita una decisión hoy: atrasos, calidad del campo y alertas en redes. */
function buildAttention(d: Awaited<ReturnType<typeof dashboard>>, readOnly: boolean): Attention[] {
  const { active, paceBySurvey, expressBySurvey, staleBySurvey, social, control } = d;
  const attention: Attention[] = [];
  // Quien solo lee no opera el campo: le mostramos únicamente lo que pasa en redes.
  if (!readOnly) {
  for (const s of active) {
    const href = `/cliente/encuestas/${s.id}/resultados`;
    const pace = paceBySurvey.get(s.id);
    if (pace?.status === "atrasada" && pace.requiredPerDay) {
      attention.push({
        tone: "danger",
        icon: <CalendarClock className="size-4" />,
        title: `«${s.title}» viene atrasada`,
        detail: `Hacen falta ${Math.ceil(pace.requiredPerDay)} casos por día; el ritmo actual es ${pace.perDayLast7.toFixed(1).replace(".", ",")}.`,
        href,
      });
    } else if (pace?.status === "sin_ritmo") {
      attention.push({
        tone: "warning",
        icon: <CalendarClock className="size-4" />,
        title: `«${s.title}» sin cargas en 7 días`,
        detail: "El operativo está en campo pero no entra ningún caso.",
        href,
      });
    }
    const express = expressBySurvey.get(s.id) ?? 0;
    if (express) {
      attention.push({
        tone: "warning",
        icon: <Timer className="size-4" />,
        title: `${express} entrevistas exprés en «${s.title}»`,
        detail: "Duraron menos del 40% de la mediana. Conviene auditarlas antes del cierre.",
        href: `${href}#equipo`,
      });
    }
    const stale = staleBySurvey.get(s.id) ?? [];
    if (stale.length) {
      attention.push({
        tone: "primary",
        icon: <AlertTriangle className="size-4" />,
        title: `${stale.map((x) => x.name).join(", ")} sin cargar hace ${Math.min(...stale.map((x) => x.daysSinceLast ?? 0))}+ días`,
        detail: "El equipo de campo lo gestiona la administración central: avisale para reasignar o reforzar.",
        href: `${href}#equipo`,
      });
    }
  }
  if (control.quality.bursts.length) {
    const burst = control.quality.bursts[0];
    attention.push({
      tone: "warning",
      icon: <Timer className="size-4" />,
      title: `Racha rara en ${burst.zone}`,
      detail: `${burst.count} casos en menos de media hora. Conviene revisar si fueron reales.`,
      href: "/cliente/encuestas",
    });
  }
  if (control.quality.offQuota) {
    attention.push({
      tone: "primary",
      icon: <MapPin className="size-4" />,
      title: `${control.quality.offQuota} casos fuera de cuota`,
      detail: "Se cargaron en un departamento que no estaba en la asignación.",
      href: "/cliente/encuestas",
    });
  }
  }
  for (const al of social.alerts.slice(0, 2)) {
    attention.push({
      tone: "danger",
      icon: <Radar className="size-4" />,
      title: al.title,
      detail: al.detail,
      href: `/cliente/redes?dias=7${al.topic ? `&tema=${encodeURIComponent(al.topic)}` : ""}`,
    });
  }

  return attention;
}

async function AttentionSection({ role }: { role: UserRole }) {
  const attention = buildAttention(await dashboard(), isClientReadOnly(role));
  if (attention.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-[22px] border border-[color-mix(in_oklab,var(--success)_25%,var(--border))] bg-[var(--success-soft)] px-5 py-4 text-sm font-medium text-[var(--success)]">
        <CheckCircle2 className="size-5 shrink-0" />
        Todo en orden: operativos en ritmo y sin alertas en redes.
      </div>
    );
  }
  return (
    <section aria-labelledby="atencion" className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 id="atencion" className="text-sm font-semibold tracking-wide text-[var(--foreground)] uppercase">
          Requiere atención
        </h2>
        <Badge tone="danger">{attention.length}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {attention.slice(0, 6).map((item, i) => (
          <Link
            key={i}
            href={item.href}
            className={cn(
              "group relative flex items-start gap-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 pl-5 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:shadow-md",
              "before:absolute before:inset-y-0 before:left-0 before:w-1",
              item.tone === "danger"
                ? "before:bg-[var(--danger)]"
                : item.tone === "warning"
                  ? "before:bg-[var(--warning)]"
                  : "before:bg-[var(--primary)]",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                item.tone === "danger"
                  ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                  : item.tone === "warning"
                    ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                    : "bg-[var(--primary-soft)] text-[var(--primary)]",
              )}
            >
              {item.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium leading-snug text-[var(--foreground)]">{item.title}</span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">{item.detail}</span>
            </span>
            <ArrowRight className="mt-1 size-4 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </section>
  );
}
