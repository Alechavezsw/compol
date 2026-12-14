import type { Metadata } from "next";
import { Eye, Radar, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReportForm } from "./report-form";
import { ReportLibrary } from "./library";
import { RadarReportForm } from "./radar-report-form";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { canManage, isClientReadOnly, requireClientViewer } from "@/lib/auth";
import { listOrganizationsForPicker, resolveClientOrganization } from "@/lib/admin-org";
import { AdminOrgPicker } from "@/components/admin-org-picker";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { isDemoMode } from "@/lib/demo/mode";
import { toLibraryReport } from "@/lib/reports/library";
import { formatNumber } from "@/lib/utils";
import { type AiReport, type Profile, type Survey } from "@/lib/types";

export const metadata: Metadata = { title: "Biblioteca de informes" };

export default async function InformesPage({
  searchParams,
}: {
  searchParams: Promise<{ encuesta?: string; org?: string }>;
}) {
  const { encuesta, org } = await searchParams;
  const viewer = await requireClientViewer();
  const { profile, isCentralAdmin } = viewer;
  const readOnly = isClientReadOnly(profile.role) && !isCentralAdmin;
  const organization = await resolveClientOrganization(viewer, org);

  if (!organization && !readOnly) {
    return (
      <AdminOrgPicker
        title="Biblioteca de informes"
        description="Elegí el organismo. Acá se generan los informes que después lee el Político."
        nextPath="/cliente/informes"
        organizations={await listOrganizationsForPicker()}
      />
    );
  }

  const supabase = await createClient();
  const canGenerate = (canManage(profile.role) || isCentralAdmin) && Boolean(organization);

  if (readOnly && !organization) {
    const shareRows = await fetchAll<{ report_id: string; sent_at: string }>((from, to) =>
      supabase
        .from("politico_report_shares")
        .select("report_id, sent_at")
        .eq("politico_id", profile.id)
        .order("sent_at", { ascending: false })
        .order("report_id")
        .range(from, to),
    );
    const reportIds = shareRows.map((s) => s.report_id);
    const reportRows =
      reportIds.length === 0
        ? []
        : await fetchAll<AiReport & { surveys: { title: string } | null }>((from, to) =>
            supabase
              .from("ai_reports")
              .select("*, surveys(title)")
              .in("id", reportIds)
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to),
          );
    const reports = reportRows.map((r) => toLibraryReport(r, [profile.id]));

    return (
      <div className="space-y-7">
        <PageHeader
          eyebrow={
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--muted)] uppercase">
              Lectura política
            </p>
          }
          title="Informes para tu lectura"
          description="Documentos que te enviaron a tu perfil. No necesitás organización para leerlos."
          actions={
            <p className="text-sm text-[var(--muted)]">
              <span className="display text-[28px] leading-none text-[var(--foreground)] tabular-nums">
                {formatNumber(reports.length)}
              </span>
              <span className="mt-1 block text-[11px]">
                {reports.length === 1 ? "informe" : "informes"} para vos
              </span>
            </p>
          }
        />
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[color-mix(in_oklab,var(--primary-soft)_45%,var(--surface))] p-4 text-sm text-[var(--foreground)]">
          <Eye className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
          <p>Solo lectura. Cuando te manden un informe nuevo, también te llega una notificación.</p>
        </div>
        <ReportLibrary reports={reports} canDelete={false} canSend={false} />
      </div>
    );
  }

  if (!organization) {
    return (
      <AdminOrgPicker
        title="Biblioteca de informes"
        description="Elegí el organismo. Acá se generan los informes que después lee el Político."
        nextPath="/cliente/informes"
        organizations={await listOrganizationsForPicker()}
      />
    );
  }

  const [reportRows, { data: surveyRows }, responseRows, { data: politicoRows }, shareRows] =
    await Promise.all([
      fetchAll<AiReport & { surveys: { title: string } | null }>((from, to) =>
        supabase
          .from("ai_reports")
          .select("*, surveys(title)")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      supabase
        .from("surveys")
        .select("id, title")
        .eq("organization_id", organization.id)
        .order("updated_at", { ascending: false }),
      fetchAll<{ survey_id: string }>((from, to) =>
        supabase
          .from("responses")
          .select("survey_id")
          .eq("organization_id", organization.id)
          .eq("status", "completada")
          .order("id")
          .range(from, to),
      ),
      supabase
        .from("profiles")
        .select("id, full_name, organization_id")
        .eq("role", "politico")
        .eq("is_active", true)
        .order("full_name"),
      fetchAll<{ report_id: string; politico_id: string }>((from, to) =>
        supabase
          .from("politico_report_shares")
          .select("report_id, politico_id")
          .order("id")
          .range(from, to),
      ),
    ]);

  const sharedByReport = new Map<string, string[]>();
  for (const s of shareRows) {
    const list = sharedByReport.get(s.report_id) ?? [];
    list.push(s.politico_id);
    sharedByReport.set(s.report_id, list);
  }

  const sharedToMe = new Set(
    shareRows.filter((s) => s.politico_id === profile.id).map((s) => s.report_id),
  );

  let visibleRows = reportRows;
  if (readOnly) {
    visibleRows = reportRows.filter((r) => sharedToMe.has(r.id));
  }

  const reports = visibleRows.map((r) => toLibraryReport(r, sharedByReport.get(r.id) ?? []));
  const counts = new Map<string, number>();
  for (const r of responseRows) counts.set(r.survey_id, (counts.get(r.survey_id) ?? 0) + 1);

  const surveys = ((surveyRows ?? []) as Pick<Survey, "id" | "title">[]).map((s) => ({
    id: s.id,
    title: s.title,
    completed: counts.get(s.id) ?? 0,
  }));

  const politicos = ((politicoRows ?? []) as Pick<Profile, "id" | "full_name" | "organization_id">[])
    .filter((p) => !p.organization_id || p.organization_id === organization.id)
    .map((p) => ({ id: p.id, full_name: p.full_name, organization_id: p.organization_id }));

  const writer = isGeminiConfigured() ? "gemini" : isDemoMode() ? "local" : "missing";

  const { data: lastGeminiCall } = await supabase
    .from("ai_calls")
    .select("status, error_message")
    .eq("provider", "gemini")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const geminiCreditsDown =
    lastGeminiCall?.status === "error" &&
    /prepayment credits are depleted|créditos prepago|ai\.studio|billing#prepay/i.test(
      lastGeminiCall.error_message ?? "",
    );

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--muted)] uppercase">
            {readOnly ? "Lectura política" : "Producción de informes"}
          </p>
        }
        title={readOnly ? "Informes para tu lectura" : "Biblioteca de informes"}
        description={
          readOnly
            ? "Documentos que te enviaron: lectura detallada, mapas y resultados al día."
            : "Generá informes y mandalos al perfil del Político. Él los ve en solo lectura."
        }
        actions={
          <p className="text-sm text-[var(--muted)]">
            <span className="display text-[28px] leading-none text-[var(--foreground)] tabular-nums">
              {formatNumber(reports.length)}
            </span>
            <span className="mt-1 block text-[11px]">
              {reports.length === 1 ? "informe" : "informes"}
              {readOnly ? " para vos" : " en la biblioteca"}
            </span>
          </p>
        }
      />

      {readOnly ? (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[color-mix(in_oklab,var(--primary-soft)_45%,var(--surface))] p-4 text-sm text-[var(--foreground)]">
          <Eye className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
          <p>
            Solo lectura. Acá aparecen los informes que la consultora te mandó al perfil.
          </p>
        </div>
      ) : null}

      {!readOnly && geminiCreditsDown ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--warning-soft)] p-4 text-sm text-[var(--warning)]">
          <strong className="font-semibold">Gemini sin crédito prepago.</strong>{" "}
          Recargá en AI Studio para el análisis del modelo. Mientras tanto, al generar se usa la plantilla
          local con las mismas cifras agregadas (JEV sigue clasificando el radar).
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-5">
        <div className={canGenerate ? "xl:col-span-3" : "xl:col-span-5"}>
          <ReportLibrary
            reports={reports}
            canDelete={canGenerate}
            canSend={canGenerate}
            orgId={organization.id}
            politicos={politicos}
          />
        </div>

        {canGenerate ? (
          <div className="space-y-4 xl:col-span-2 xl:order-last">
            <Card className="h-fit">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-[var(--accent)]" />
                  <CardTitle>Generar informe</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <p className="mb-4 text-xs leading-relaxed text-[var(--muted)]">
                  Podés mandarlo al perfil de un político en el mismo paso. Él lo ve sin poder editarlo.
                </p>
                <ReportForm
                  surveys={surveys}
                  defaultSurveyId={encuesta}
                  writer={writer}
                  organizationId={organization.id}
                  politicos={politicos}
                />
              </CardContent>
            </Card>
            <Card className="h-fit">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Radar className="size-4 text-[var(--accent)]" />
                  <CardTitle>Informe del radar</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <RadarReportForm organizationId={organization.id} politicos={politicos} />
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}
