import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ClipboardList, Copy, FolderKanban, MapPin, PencilLine, Users } from "lucide-react";
import { duplicateSurveyAction } from "../actions";
import { EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { Button, ButtonLink } from "@/components/ui/button";
import { SurveyStatusBadge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { requireClientViewer } from "@/lib/auth";
import { formatDate, formatNumber } from "@/lib/utils";
import type { Survey } from "@/lib/types";

export const metadata: Metadata = { title: "Encuestas" };

async function sharedSurveyIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  politicoId: string,
): Promise<string[]> {
  const { data: shares } = await supabase
    .from("politico_report_shares")
    .select("report_id")
    .eq("politico_id", politicoId);
  const reportIds = [...new Set((shares ?? []).map((s) => s.report_id))];
  if (reportIds.length === 0) return [];

  const { data: reports } = await supabase
    .from("ai_reports")
    .select("survey_id")
    .in("id", reportIds)
    .not("survey_id", "is", null);

  return [...new Set((reports ?? []).map((r) => r.survey_id).filter((id): id is string => Boolean(id)))];
}

export default async function EncuestasPage() {
  const viewer = await requireClientViewer(["org_admin", "org_analyst", "politico"]);
  const { organization, profile, isCentralAdmin } = viewer;
  const supabase = await createClient();
  const canManage = profile.role === "org_admin" || isCentralAdmin;

  let surveyRows: Survey[] | null = null;
  let responseRows: { survey_id: string }[] = [];
  let questionRows: { survey_id: string }[] | null = null;
  let assignRows: { survey_id: string }[] | null = null;
  let projectRows: { id: string; name: string }[] | null = null;

  if (isCentralAdmin) {
    // Admin central entra al panel cliente sin org propia: listado global vía RLS.
    const [surveysRes, responses, questionsRes, assignsRes, projectsRes] = await Promise.all([
      supabase
        .from("surveys")
        .select("id, title, description, status, target_responses, ends_at, geography, web_enabled, project_id, updated_at")
        .order("updated_at", { ascending: false })
        .limit(40),
      fetchAll<{ survey_id: string }>((from, to) =>
        supabase
          .from("responses")
          .select("survey_id")
          .eq("status", "completada")
          .order("id")
          .range(from, to),
      ),
      supabase.from("questions").select("survey_id"),
      supabase.from("survey_assignments").select("survey_id"),
      supabase.from("projects").select("id, name"),
    ]);
    surveyRows = (surveysRes.data ?? []) as Survey[];
    responseRows = responses;
    questionRows = questionsRes.data;
    assignRows = assignsRes.data;
    projectRows = projectsRes.data;
  } else if (organization) {
    const [surveysRes, responses, questionsRes, assignsRes, projectsRes] = await Promise.all([
      supabase
        .from("surveys")
        .select("id, title, description, status, target_responses, ends_at, geography, web_enabled, project_id, updated_at")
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
      supabase.from("questions").select("survey_id"),
      supabase.from("survey_assignments").select("survey_id"),
      supabase.from("projects").select("id, name").eq("organization_id", organization.id),
    ]);
    surveyRows = (surveysRes.data ?? []) as Survey[];
    responseRows = responses;
    questionRows = questionsRes.data;
    assignRows = assignsRes.data;
    projectRows = projectsRes.data;
  } else {
    // Político sin organización: encuestas ligadas a informes compartidos.
    const ids = await sharedSurveyIds(supabase, profile.id);
    if (ids.length > 0) {
      const [surveysRes, responses, questionsRes, assignsRes] = await Promise.all([
        supabase
          .from("surveys")
          .select("id, title, description, status, target_responses, ends_at, geography, web_enabled, project_id, updated_at")
          .in("id", ids)
          .order("updated_at", { ascending: false }),
        fetchAll<{ survey_id: string }>((from, to) =>
          supabase
            .from("responses")
            .select("survey_id")
            .in("survey_id", ids)
            .eq("status", "completada")
            .order("id")
            .range(from, to),
        ),
        supabase.from("questions").select("survey_id").in("survey_id", ids),
        supabase.from("survey_assignments").select("survey_id").in("survey_id", ids),
      ]);
      surveyRows = (surveysRes.data ?? []) as Survey[];
      responseRows = responses;
      questionRows = questionsRes.data;
      assignRows = assignsRes.data;

      const projectIds = [...new Set(surveyRows.map((s) => s.project_id).filter((id): id is string => Boolean(id)))];
      if (projectIds.length > 0) {
        const { data } = await supabase.from("projects").select("id, name").in("id", projectIds);
        projectRows = data;
      }
    } else {
      surveyRows = [];
    }
  }

  const surveys = surveyRows ?? [];
  const projectName = new Map((projectRows ?? []).map((p) => [p.id, p.name]));

  const tally = (rows: { survey_id: string }[] | null) => {
    const map = new Map<string, number>();
    for (const r of rows ?? []) map.set(r.survey_id, (map.get(r.survey_id) ?? 0) + 1);
    return map;
  };

  const done = tally(responseRows);
  const questions = tally(questionRows);
  const assignments = tally(assignRows);

  return (
    <div className="space-y-7">
      <PageHeader
        title="Encuestas"
        description={
          organization
            ? "Cada relevamiento con su cuestionario, su equipo de campo y sus resultados."
            : "Operativos vinculados a los informes que te compartieron."
        }
        actions={canManage ? <ButtonLink href="/cliente/encuestas/nueva">Nueva encuesta</ButtonLink> : null}
      />

      {surveys.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title={organization ? "Todavía no hay encuestas" : "Todavía no hay encuestas compartidas"}
          description={
            organization
              ? "Creá el cuestionario, definí la meta muestral y asigná a tus encuestadores."
              : "Cuando te envíen un informe de un operativo, va a aparecer acá para ver resultados."
          }
          action={
            canManage ? (
              <ButtonLink href="/cliente/encuestas/nueva">Crear encuesta</ButtonLink>
            ) : (
              <ButtonLink href="/cliente/informes" variant="outline">
                Ir a la biblioteca
              </ButtonLink>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {surveys.map((s) => {
            const completed = done.get(s.id) ?? 0;
            return (
              <article
                key={s.id}
                className="flex flex-col rounded-[22px] border border-[var(--border)] bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-5 shadow-[var(--shadow-card)] transition-all hover:-translate-y-1 hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/cliente/encuestas/${s.id}`}
                      className="text-[15px] font-semibold tracking-tight text-[var(--foreground)] hover:text-[var(--primary)]"
                    >
                      {s.title}
                    </Link>
                    {s.description ? (
                      <p className="mt-1.5 line-clamp-2 text-sm text-[var(--muted)]">
                        {s.description}
                      </p>
                    ) : null}
                  </div>
                  <SurveyStatusBadge status={s.status} endsAt={s.ends_at} />
                </div>

                <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
                  {s.project_id && projectName.get(s.project_id) ? (
                    <div className="flex items-center gap-1.5">
                      <FolderKanban className="size-3.5" />
                      {projectName.get(s.project_id)}
                    </div>
                  ) : null}
                  <div className="flex items-center gap-1.5">
                    <ClipboardList className="size-3.5" />
                    {formatNumber(questions.get(s.id) ?? 0)} preguntas
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="size-3.5" />
                    {formatNumber(assignments.get(s.id) ?? 0)} encuestadores
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {s.geography ?? "Sin ámbito"}
                  </div>
                </dl>

                <div className="mt-5 flex items-center gap-3">
                  <Progress
                    value={completed}
                    max={s.target_responses}
                    tone={s.status === "activa" ? "primary" : "accent"}
                    className="flex-1"
                  />
                  <span className="shrink-0 text-xs tabular-nums text-[var(--muted)]">
                    {formatNumber(completed)}/{formatNumber(s.target_responses)}
                  </span>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                  <span className="text-xs text-[var(--muted)]">
                    Cierre: {formatDate(s.ends_at)}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {canManage ? (
                      <form action={duplicateSurveyAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <Button type="submit" size="sm" variant="ghost" title="Crea un borrador con el mismo cuestionario">
                          <Copy />
                          Clonar
                        </Button>
                      </form>
                    ) : null}
                    {/* La acción principal sigue el momento de la encuesta: sin casos se arma el
                        cuestionario; con casos, lo que importa son los resultados. */}
                    {completed === 0 && canManage ? (
                      <ButtonLink href={`/cliente/encuestas/${s.id}`} size="sm">
                        <PencilLine />
                        {(questions.get(s.id) ?? 0) === 0 ? "Armar cuestionario" : "Editar"}
                      </ButtonLink>
                    ) : (
                      <>
                        <ButtonLink href={`/cliente/encuestas/${s.id}`} size="sm" variant="outline">
                          {canManage ? "Editar" : "Ver"}
                        </ButtonLink>
                        <ButtonLink href={`/cliente/encuestas/${s.id}/resultados`} size="sm">
                          <BarChart3 />
                          Resultados
                        </ButtonLink>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
