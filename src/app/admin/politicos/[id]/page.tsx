import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Eye,
  IdCard,
  KeyRound,
  LineChart,
  Plus,
  Radar,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Vote,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { withOrg } from "@/lib/admin-org";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { isDemoMode } from "@/lib/demo/mode";
import { loadBcraSnapshot } from "@/lib/economic/bcra";
import { Avatar, Progress, TableWrap, Td, Th } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, ReportStatusBadge, SurveyStatusBadge } from "@/components/ui/badge";
import { formatDate, formatNumber } from "@/lib/utils";
import { REPORT_KIND_LABEL, type AiReport, type Profile, type Survey } from "@/lib/types";
import { ReportForm } from "@/app/cliente/informes/report-form";
import { ImportPanel } from "@/app/cliente/redes/panel";
import { BcraSnapshotSection } from "@/components/economic/bcra-snapshot";
import { AssignOrgForm } from "../assign-org-form";
import { RadarReportForm } from "./radar-report-form";
import { ResetPasswordForm } from "./reset-password-form";
import { SendReportForm, type ReadyReportOption } from "./send-report-form";
import { ProvisionWorkspaceForm } from "./provision-workspace-form";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("full_name").eq("id", id).maybeSingle();
  return { title: data?.full_name ? `Político · ${data.full_name}` : "Político" };
}

type ProfileRow = Profile & { organizations: { id: string; name: string; region: string | null } | null };

function economicFocusFromBcra(snapshot: Awaited<ReturnType<typeof loadBcraSnapshot>> | null) {
  if (!snapshot) {
    return (
      "Informe económico para lectura política: cruzar percepción económica de la encuesta con el " +
      "contexto BCRA (dólar, inflación, reservas). Separar dato oficial de lectura de opinión."
    );
  }
  const usd = snapshot.quotes.find((q) => q.code === "USD");
  const infla = snapshot.monetary.find((m) => m.id === 28);
  const rem = snapshot.monetary.find((m) => m.id === 29);
  const parts = [
    "Informe económico para lectura política.",
    usd ? `Cotización USD de referencia: ${usd.rate}.` : null,
    infla?.value != null ? `Inflación interanual BCRA: ${infla.value}%.` : null,
    rem?.value != null ? `REM 12 meses: ${rem.value}%.` : null,
    "Cruzar con percepción económica, prioridades y evaluación de gestión de la encuesta.",
    "Dejar claro qué es dato oficial y qué es opinión.",
  ];
  return parts.filter(Boolean).join(" ");
}

export default async function PoliticoPerfilPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin"]);
  const { id } = await params;
  const supabase = await createClient();

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("*, organizations(id, name, region)")
    .eq("id", id)
    .eq("role", "politico")
    .maybeSingle();
  if (!profileRow) notFound();
  const politico = profileRow as ProfileRow;
  const orgId = politico.organization_id;
  const orgName = politico.organizations?.name ?? null;
  const returnTo = `/admin/politicos/${id}`;

  const [{ data: orgOptions }, surveysRes, sharesRes, postsCount, dirigentesCount, readyReportsRes, bcra] =
    await Promise.all([
      supabase.from("organizations").select("id, name").order("name"),
      orgId
        ? supabase
            .from("surveys")
            .select("id, title, status, geography, target_responses, ends_at, updated_at")
            .eq("organization_id", orgId)
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as Survey[] }),
      supabase
        .from("politico_report_shares")
        .select(
          "report_id, sent_at, ai_reports(id, title, kind, status, created_at, survey_id, audience, organization_id)",
        )
        .eq("politico_id", id)
        .order("sent_at", { ascending: false })
        .limit(40),
      orgId
        ? supabase.from("social_posts").select("id", { count: "exact", head: true }).eq("organization_id", orgId)
        : Promise.resolve({ count: 0 }),
      orgId
        ? supabase.from("dirigentes").select("id", { count: "exact", head: true }).eq("organization_id", orgId)
        : Promise.resolve({ count: 0 }),
      orgId
        ? supabase
            .from("ai_reports")
            .select("id, title, organization_id, organizations(name)")
            .eq("status", "listo")
            .eq("organization_id", orgId)
            .order("created_at", { ascending: false })
            .limit(80)
        : supabase
            .from("ai_reports")
            .select("id, title, organization_id, organizations(name)")
            .eq("status", "listo")
            .order("created_at", { ascending: false })
            .limit(80),
      loadBcraSnapshot().catch(() => null),
    ]);

  const surveys = (surveysRes.data ?? []) as Pick<
    Survey,
    "id" | "title" | "status" | "geography" | "target_responses" | "ends_at" | "updated_at"
  >[];
  type SharedRow = {
    report_id: string;
    sent_at: string;
    ai_reports:
      | (Pick<AiReport, "id" | "title" | "kind" | "status" | "created_at" | "survey_id" | "audience" | "organization_id"> & {
          organization_id: string;
        })
      | null;
  };
  const sharedReports = ((sharesRes.data ?? []) as SharedRow[])
    .map((row) => (row.ai_reports ? { ...row.ai_reports, sent_at: row.sent_at } : null))
    .filter(Boolean) as (Pick<
    AiReport,
    "id" | "title" | "kind" | "status" | "created_at" | "survey_id" | "audience" | "organization_id"
  > & { sent_at: string })[];

  const sharedIds = new Set(sharedReports.map((r) => r.id));
  type ReadyRow = {
    id: string;
    title: string;
    organization_id: string;
    organizations: { name: string } | null;
  };
  const readyReports: ReadyReportOption[] = ((readyReportsRes.data ?? []) as ReadyRow[])
    .filter((r) => !sharedIds.has(r.id))
    .map((r) => ({
      id: r.id,
      title: r.title,
      organization_id: r.organization_id,
      org_name: r.organizations?.name ?? null,
    }));

  const counts = new Map<string, number>();
  if (orgId && surveys.length) {
    const { data: responseRows } = await supabase
      .from("responses")
      .select("survey_id")
      .eq("organization_id", orgId)
      .eq("status", "completada");
    for (const r of responseRows ?? []) {
      counts.set(r.survey_id, (counts.get(r.survey_id) ?? 0) + 1);
    }
  }

  const orgQs = orgId;
  const writer = isGeminiConfigured() ? "gemini" : isDemoMode() ? "local" : "missing";
  const reportSurveys = surveys.map((s) => ({
    id: s.id,
    title: s.title,
    completed: counts.get(s.id) ?? 0,
  }));
  const economicFocus = economicFocusFromBcra(bcra);
  const estimateFocus =
    "Estimación política a partir de la encuesta: intención de voto o preferencia si está, " +
    "escenarios de piso/techo, indecisos, segmentos que mueven el resultado y qué no se puede afirmar " +
    "con esta muestra. Separar dato medido de proyección.";

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/politicos"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="size-4" />
          Volver a políticos
        </Link>
        <Badge tone={politico.is_active ? "success" : "danger"}>
          {politico.is_active ? "Activo" : "Bloqueado"}
        </Badge>
      </div>

      <section className="relative overflow-hidden rounded-[28px] border border-[var(--border)] bg-[color-mix(in_oklab,var(--primary-soft)_35%,var(--surface))] px-6 py-7 sm:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar name={politico.full_name} src={politico.avatar_url} size={64} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--primary)] uppercase">
                Panel de producción · lectura del político
              </p>
              <h1 className="display mt-1 text-[34px] leading-none text-[var(--foreground)] sm:text-[40px]">
                {politico.full_name || "Sin nombre"}
              </h1>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {politico.email}
                {politico.phone ? ` · ${politico.phone}` : ""}
              </p>
              <p className="mt-3 text-sm text-[var(--foreground)]">
                {orgName ? (
                  <>
                    Espacio:{" "}
                    <Link
                      href={`/admin/organizaciones/${orgId}`}
                      className="font-medium text-[var(--primary)] hover:underline"
                    >
                      {orgName}
                    </Link>
                    {politico.organizations?.region ? (
                      <span className="text-[var(--muted)]"> · {politico.organizations.region}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-[var(--muted)]">
                    Sin espacio todavía · crealo abajo para cargar encuestas y servicios
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--foreground)]">
            <Eye className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
            <p>
              Acá producís encuestas, informes, economía, estimaciones y radar. Él lo ve en solo
              lectura, con notificación cuando le llega algo.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{orgId ? "Organización" : "Activar espacio de trabajo"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-4">
            {!orgId ? (
              <>
                <ProvisionWorkspaceForm
                  politicoId={politico.id}
                  defaultName={`Gabinete · ${politico.full_name || "Político"}`}
                />
                <div className="border-t border-[var(--border)] pt-4">
                  <p className="mb-3 text-xs text-[var(--muted)]">O vinculá una organización existente:</p>
                  <AssignOrgForm
                    politicoId={politico.id}
                    organizations={(orgOptions ?? []) as { id: string; name: string }[]}
                    currentOrgId={orgId}
                  />
                </div>
              </>
            ) : (
              <AssignOrgForm
                politicoId={politico.id}
                organizations={(orgOptions ?? []) as { id: string; name: string }[]}
                currentOrgId={orgId}
              />
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 xl:col-span-3 xl:grid-cols-2">
          <StatCard
            label="Encuestas"
            value={formatNumber(surveys.length)}
            icon={<ClipboardList className="size-4" />}
            hint={orgId ? "Operativos del espacio" : "Activá el espacio para cargar"}
            href={orgQs ? withOrg("/cliente/encuestas", orgQs) : undefined}
          />
          <StatCard
            label="Informes enviados"
            value={formatNumber(sharedReports.length)}
            icon={<Sparkles className="size-4" />}
            hint="En su biblioteca de lectura"
            href="/cliente/informes"
            tone="accent"
          />
          <StatCard
            label="Radar"
            value={formatNumber(postsCount.count ?? 0)}
            icon={<Radar className="size-4" />}
            hint={orgId ? "Notas clasificadas" : "Activá el espacio para cargar"}
            href={orgQs ? withOrg("/cliente/redes", orgQs) : undefined}
            tone="warning"
          />
          <StatCard
            label="Dirigentes"
            value={formatNumber(dirigentesCount.count ?? 0)}
            icon={<IdCard className="size-4" />}
            hint={orgId ? "Banco de imagen" : "Activá el espacio para cargar"}
            href={orgQs ? withOrg("/cliente/dirigentes", orgQs) : undefined}
            tone="success"
          />
        </div>
      </div>

      <section aria-labelledby="acceso-rapido" className="space-y-4">
        <div>
          <h2 id="acceso-rapido" className="display text-2xl text-[var(--foreground)]">
            Entrega y acceso
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Enviá un informe listo o regenerá la clave. El político recibe notificación al instante.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Send className="size-4 text-[var(--primary)]" />
                <CardTitle>Enviar informe</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <SendReportForm politicoId={politico.id} reports={readyReports} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-[var(--primary)]" />
                <CardTitle>Acceso</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <ResetPasswordForm politicoId={politico.id} />
            </CardContent>
          </Card>
        </div>
      </section>

      {orgId ? (
        <>
          <section aria-labelledby="servicios" className="space-y-4">
            <div>
              <h2 id="servicios" className="display text-2xl text-[var(--foreground)]">
                Servicios de {orgName}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Encuestas, informes, estimaciones, economía, radar y dirigentes desde este panel.
              </p>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ClipboardList className="size-4 text-[var(--primary)]" />
                    <CardTitle>Encuestas</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <p className="text-sm text-[var(--muted)]">
                    Creá el operativo, armá el cuestionario y seguí el avance. Los resultados alimentan
                    informes y estimaciones.
                  </p>
                  <ButtonLink
                    href={`/cliente/encuestas/nueva?org=${orgId}&volver=${encodeURIComponent(returnTo)}`}
                    className="w-full"
                  >
                    <Plus />
                    Nueva encuesta
                  </ButtonLink>
                  <ButtonLink href={withOrg("/cliente/encuestas", orgQs)} variant="outline" className="w-full">
                    <ClipboardList />
                    Ver / editar existentes
                  </ButtonLink>
                  {surveys[0] ? (
                    <ButtonLink
                      href={`/cliente/encuestas/${surveys[0].id}/resultados`}
                      variant="outline"
                      className="w-full"
                    >
                      <BarChart3 />
                      Resultados de la última
                    </ButtonLink>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-4 text-[var(--primary)]" />
                    <CardTitle>Informe general</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  <ReportForm
                    surveys={reportSurveys}
                    writer={writer}
                    organizationId={orgId}
                    returnTo={returnTo}
                    defaultPoliticoId={politico.id}
                    compact
                    submitLabel="Generar y enviar"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Target className="size-4 text-[var(--primary)]" />
                    <CardTitle>Estimación según encuesta</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <p className="text-sm text-[var(--muted)]">
                    Proyección de escenarios (piso/techo, indecisos, segmentos) a partir de los casos
                    relevados. Se manda a su perfil.
                  </p>
                  <ReportForm
                    surveys={reportSurveys}
                    writer={writer}
                    organizationId={orgId}
                    returnTo={returnTo}
                    defaultPoliticoId={politico.id}
                    defaultKind="comparativo"
                    defaultAudience="Lectura política · escenarios"
                    defaultFocus={estimateFocus}
                    hideKind
                    compact
                    submitLabel="Generar estimación"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="size-4 text-[var(--primary)]" />
                    <CardTitle>Informe económico</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <p className="text-sm text-[var(--muted)]">
                    Cruza la encuesta con el contexto BCRA (dólar, inflación, reservas) para una
                    lectura económica política.
                  </p>
                  <ReportForm
                    surveys={reportSurveys}
                    writer={writer}
                    organizationId={orgId}
                    returnTo={returnTo}
                    defaultPoliticoId={politico.id}
                    defaultKind="ejecutivo"
                    defaultAudience="Gabinete económico y político"
                    defaultFocus={economicFocus}
                    hideKind
                    compact
                    submitLabel="Generar informe económico"
                  />
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Radar className="size-4 text-[var(--primary)]" />
                    <CardTitle>Radar de conversación</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-4">
                  <ImportPanel organizationId={orgId} />
                  <div className="border-t border-[var(--border)] pt-4">
                    <RadarReportForm
                      organizationId={orgId}
                      returnTo={returnTo}
                      politicoId={politico.id}
                    />
                  </div>
                  <ButtonLink href={withOrg("/cliente/redes", orgQs)} variant="outline" className="w-full">
                    <Radar />
                    Abrir radar completo
                  </ButtonLink>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <IdCard className="size-4 text-[var(--primary)]" />
                    <CardTitle>Dirigentes</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <p className="text-sm text-[var(--muted)]">
                    Banco de imagen y mediciones de dirigentes del espacio.
                  </p>
                  <ButtonLink
                    href={`/cliente/dirigentes/nuevo?org=${orgId}&volver=${encodeURIComponent(returnTo)}`}
                    className="w-full"
                  >
                    <Plus />
                    Nuevo dirigente
                  </ButtonLink>
                  <ButtonLink href={withOrg("/cliente/dirigentes", orgQs)} variant="outline" className="w-full">
                    <IdCard />
                    Abrir banco
                  </ButtonLink>
                </CardContent>
              </Card>

              <Card className="xl:col-span-2">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Vote className="size-4 text-[var(--primary)]" />
                    <CardTitle>Electoral San Juan</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <p className="text-sm text-[var(--muted)]">
                    Resultados 2021–2025, zonas competitivas, municipales y proyecciones 2027 con las
                    encuestas del espacio.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink href="/cliente/electoral" className="sm:min-w-[10rem]">
                      <Vote />
                      Resultados
                    </ButtonLink>
                    <ButtonLink href="/cliente/electoral/zonas" variant="outline">
                      Zonas
                    </ButtonLink>
                    <ButtonLink href="/cliente/electoral/proyecciones" variant="outline">
                      <Sparkles />
                      Proyecciones
                    </ButtonLink>
                    <ButtonLink href="/cliente/electoral/municipales" variant="outline">
                      Municipales
                    </ButtonLink>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-wrap gap-2">
              <ButtonLink href={withOrg("/cliente/informes", orgQs)} variant="outline" size="sm">
                <Sparkles />
                Biblioteca
              </ButtonLink>
              <ButtonLink href="/cliente/economia" variant="outline" size="sm">
                <LineChart />
                Economía BCRA
              </ButtonLink>
              <ButtonLink href="/cliente/electoral" variant="outline" size="sm">
                <Vote />
                Electoral
              </ButtonLink>
              <ButtonLink href={withOrg("/cliente/redes", orgQs)} variant="outline" size="sm">
                <Radar />
                Radar
              </ButtonLink>
              <ButtonLink href={withOrg("/cliente/dirigentes", orgQs)} variant="outline" size="sm">
                <IdCard />
                Dirigentes
              </ButtonLink>
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Encuestas y resultados</CardTitle>
              <ButtonLink
                href={`/cliente/encuestas/nueva?org=${orgId}&volver=${encodeURIComponent(returnTo)}`}
                variant="outline"
                size="sm"
              >
                <Plus />
                Nueva
              </ButtonLink>
            </CardHeader>
            <CardContent className="pt-4">
              {surveys.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--muted)]">
                  Todavía no hay encuestas. Creá la primera en «Servicios».
                </p>
              ) : (
                <TableWrap>
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border)]">
                        <Th>Encuesta</Th>
                        <Th>Estado</Th>
                        <Th className="w-44">Avance</Th>
                        <Th className="text-right">Acceso</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {surveys.map((s) => {
                        const done = counts.get(s.id) ?? 0;
                        const pct = s.target_responses ? (done / s.target_responses) * 100 : 0;
                        return (
                          <tr
                            key={s.id}
                            className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                          >
                            <Td>
                              <p className="font-medium text-[var(--foreground)]">{s.title}</p>
                              <p className="mt-0.5 text-xs text-[var(--muted)]">
                                {s.geography ?? "Sin ámbito"} · actualizada {formatDate(s.updated_at)}
                              </p>
                            </Td>
                            <Td>
                              <SurveyStatusBadge status={s.status} endsAt={s.ends_at} />
                            </Td>
                            <Td>
                              <div className="space-y-1">
                                <Progress value={pct} />
                                <p className="text-[11px] text-[var(--muted)] tabular-nums">
                                  {formatNumber(done)}
                                  {s.target_responses ? ` / ${formatNumber(s.target_responses)}` : ""}
                                </p>
                              </div>
                            </Td>
                            <Td className="text-right">
                              <div className="flex flex-wrap justify-end gap-2">
                                <Link
                                  href={`/cliente/encuestas/${s.id}`}
                                  className="text-sm font-medium text-[var(--primary)] hover:underline"
                                >
                                  Ficha
                                </Link>
                                <Link
                                  href={`/cliente/encuestas/${s.id}/resultados`}
                                  className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline"
                                >
                                  <BarChart3 className="size-3.5" />
                                  Resultados
                                </Link>
                              </div>
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="p-6 text-sm text-[var(--muted)]">
            Creá o asigná un espacio arriba para habilitar encuestas, informes, estimaciones, radar y
            dirigentes. Mientras tanto podés enviarle informes listos y regenerar la contraseña.
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="economia-perfil" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="economia-perfil" className="display text-2xl text-[var(--foreground)]">
            Contexto económico BCRA
          </h2>
          <ButtonLink href="/cliente/economia" variant="outline" size="sm">
            Abrir panel completo
          </ButtonLink>
        </div>
        <Suspense
          fallback={
            <div className="h-36 animate-pulse rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)]" />
          }
        >
          <BcraSnapshotSection compact />
        </Suspense>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Informes en este perfil</CardTitle>
          <Link href="/cliente/informes" className="text-sm font-medium text-[var(--primary)] hover:underline">
            Ver como los ve él
          </Link>
        </CardHeader>
        <CardContent className="pt-4">
          {sharedReports.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted)]">
              Todavía no le mandaron informes. Generá una estimación, un informe económico o enviá uno
              listo.
            </p>
          ) : (
            <ul className="space-y-3">
              {sharedReports.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/cliente/informes/${r.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] px-4 py-3 transition-colors hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--foreground)]">{r.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {REPORT_KIND_LABEL[r.kind]} · enviado {formatDate(r.sent_at)}
                        {r.audience ? ` · ${r.audience}` : ""}
                      </p>
                    </div>
                    <ReportStatusBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
