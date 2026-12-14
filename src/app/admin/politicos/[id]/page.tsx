import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Eye, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { isDemoMode } from "@/lib/demo/mode";
import { Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { labelIncidence } from "@/lib/incidence";
import { loadQuestions } from "@/lib/questions";
import { isBranchable } from "@/lib/survey-logic";
import type { AiReport, Profile, Project, Survey } from "@/lib/types";
import {
  ProductionSteps,
  type GuideProject,
  type GuideQuestion,
  type GuideSurvey,
} from "./production-steps";
import type { ReadyReportOption } from "./send-report-form";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("full_name").eq("id", id).maybeSingle();
  return { title: data?.full_name ? `Político · ${data.full_name}` : "Político" };
}

type ProfileRow = Profile & { organizations: { id: string; name: string; region: string | null } | null };

const ECONOMIC_FOCUS =
  "Informe económico para lectura política: cruzar percepción económica de la encuesta con el " +
  "contexto BCRA (dólar, inflación, reservas). Separar dato oficial de lectura de opinión.";

const ESTIMATE_FOCUS =
  "Estimación política a partir de la encuesta: intención de voto o preferencia si está, " +
  "escenarios de piso/techo, indecisos, segmentos que mueven el resultado y qué no se puede afirmar " +
  "con esta muestra. Separar dato medido de proyección.";

const PUBLISHED: Survey["status"][] = ["activa", "pausada", "cerrada"];

export default async function PoliticoPerfilPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paso?: string; encuesta?: string; nueva?: string }>;
}) {
  await requireRole(["super_admin"]);
  const { id } = await params;
  const query = await searchParams;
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

  const [{ data: orgOptions }, surveysRes, sharesRes, postsCount, dirigentesCount, readyReportsRes, projectsRes, surveyorsRes] =
    await Promise.all([
      supabase.from("organizations").select("id, name").order("name"),
      orgId
        ? supabase
            .from("surveys")
            .select("id, title, status, geography, target_responses, ends_at, updated_at, web_enabled, project_id")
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
      orgId
        ? supabase
            .from("projects")
            .select("id, name, description, service_line")
            .eq("organization_id", orgId)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as Project[] }),
      orgId
        ? supabase
            .from("profiles")
            .select("id, full_name, is_active")
            .eq("organization_id", orgId)
            .eq("role", "surveyor")
            .order("full_name")
        : Promise.resolve({ data: [] as { id: string; full_name: string | null; is_active: boolean }[] }),
    ]);

  const surveyRows = (surveysRes.data ?? []) as Pick<
    Survey,
    "id" | "title" | "status" | "geography" | "target_responses" | "ends_at" | "updated_at" | "web_enabled" | "project_id"
  >[];

  const requestedFocus = query.encuesta && surveyRows.some((s) => s.id === query.encuesta) ? query.encuesta : null;
  const focusId = requestedFocus ?? surveyRows[0]?.id ?? null;

  const [questionRows, focusQuestions, assignmentRes, responseRows] = await Promise.all([
    orgId && surveyRows.length
      ? supabase.from("questions").select("survey_id").in(
          "survey_id",
          surveyRows.map((s) => s.id),
        )
      : Promise.resolve({ data: [] as { survey_id: string }[] }),
    focusId ? loadQuestions(supabase, focusId) : Promise.resolve([]),
    focusId
      ? supabase.from("survey_assignments").select("id, quota, zone, profiles(full_name)").eq("survey_id", focusId)
      : Promise.resolve({ data: [] as { id: string; quota: number; zone: string | null; profiles: { full_name: string | null } | null }[] }),
    orgId && surveyRows.length
      ? // Paginado: con más de 1000 casos en la organización el conteo por encuesta se cortaba.
        fetchAll<{ survey_id: string }>((from, to) =>
          supabase
            .from("responses")
            .select("id, survey_id")
            .eq("organization_id", orgId)
            .eq("status", "completada")
            .order("id")
            .range(from, to),
        ).then((data) => ({ data }))
      : Promise.resolve({ data: [] as { survey_id: string }[] }),
  ]);

  const questionCount = new Map<string, number>();
  for (const row of questionRows.data ?? []) {
    questionCount.set(row.survey_id, (questionCount.get(row.survey_id) ?? 0) + 1);
  }
  const completedCount = new Map<string, number>();
  for (const row of responseRows.data ?? []) {
    completedCount.set(row.survey_id, (completedCount.get(row.survey_id) ?? 0) + 1);
  }

  const surveys: GuideSurvey[] = surveyRows.map((survey) => ({
    ...survey,
    questionCount: questionCount.get(survey.id) ?? 0,
    completed: completedCount.get(survey.id) ?? 0,
  }));
  const focus = surveys.find((survey) => survey.id === focusId) ?? null;
  const projects = (projectsRes.data ?? []) as GuideProject[];

  const questions: GuideQuestion[] = focusQuestions.map((question) => ({
    id: question.id,
    position: question.position,
    text: question.text,
    type: question.type,
  }));
  const sources = focusQuestions.filter(isBranchable).map((question) => ({
    id: question.id,
    position: question.position,
    text: question.text,
    type: question.type,
    options: question.options.map((option) => ({ id: option.id, label: option.label })),
  }));

  const assignments = ((assignmentRes.data ?? []) as {
    id: string;
    quota: number;
    zone: string | null;
    profiles: { full_name: string | null } | { full_name: string | null }[] | null;
  }[]).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      name: profile?.full_name || "Sin nombre",
      quota: row.quota,
      zone: row.zone,
    };
  });

  const hasQuestions = (focus?.questionCount ?? 0) > 0;
  const published = focus ? PUBLISHED.includes(focus.status) : false;
  let suggested = 1;
  if (orgId) suggested = 2;
  if (orgId && projects.length) suggested = 3;
  if (orgId && projects.length && hasQuestions) suggested = 4;
  if (orgId && projects.length && published) suggested = 5;
  const requested = Number(query.paso);
  // Los informes (radar, enviar uno listo, encuesta con casos) se pueden hacer desde el perfil
  // apenas hay espacio: no hace falta esperar a que la encuesta salga a campo.
  const reachable = (n: number) => n >= 1 && (n <= suggested || (n === 5 && Boolean(orgId)));
  const open = reachable(requested) ? requested : suggested;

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

  const writer = isGeminiConfigured() ? "gemini" : isDemoMode() ? "local" : "missing";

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
        <Badge tone={politico.is_active ? "success" : "danger"}>{politico.is_active ? "Activo" : "Bloqueado"}</Badge>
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
                    <Link href={`/admin/organizaciones/${orgId}`} className="font-medium text-[var(--primary)] hover:underline">
                      {orgName}
                    </Link>
                    {politico.organizations?.region ? <span className="text-[var(--muted)]"> · {politico.organizations.region}</span> : null}
                  </>
                ) : (
                  <span className="text-[var(--muted)]">Sin espacio todavía · el paso 1 lo crea</span>
                )}
              </p>
              {labelIncidence(politico.incidence_scope, politico.incidence_departments) ? (
                <p className="mt-1.5 text-sm text-[var(--muted)]">
                  Zona de incidencia:{" "}
                  <span className="text-[var(--foreground)]">
                    {labelIncidence(politico.incidence_scope, politico.incidence_departments)}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-3 lg:max-w-sm">
            <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--foreground)]">
              <Eye className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
              <p>Producís acá, de a un paso. Él lo ve en solo lectura y recibe aviso cuando le llega un informe.</p>
            </div>
            {orgId ? (
              <ButtonLink href={`/admin/politicos/${politico.id}?paso=5#lectura`} className="self-start lg:self-end">
                <Sparkles />
                Generar informe para este perfil
              </ButtonLink>
            ) : null}
          </div>
        </div>
      </section>

      <ProductionSteps
        politicoId={politico.id}
        politicoName={politico.full_name || "Político"}
        orgId={orgId}
        orgName={orgName}
        region={politico.organizations?.region ?? null}
        organizations={(orgOptions ?? []) as { id: string; name: string }[]}
        projects={projects}
        surveys={surveys}
        focus={focus}
        questions={questions}
        sources={sources}
        assignments={assignments}
        surveyors={(surveyorsRes.data ?? []).map((row) => ({
          id: row.id,
          name: row.full_name || "Sin nombre",
          is_active: row.is_active,
        }))}
        open={open}
        suggested={suggested}
        nueva={query.nueva === "1"}
        readyReports={readyReports}
        sharedReports={sharedReports}
        writer={writer}
        postsCount={postsCount.count ?? 0}
        dirigentesCount={dirigentesCount.count ?? 0}
        economicFocus={ECONOMIC_FOCUS}
        estimateFocus={ESTIMATE_FOCUS}
      />
    </div>
  );
}
