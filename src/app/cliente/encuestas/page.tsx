import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ClipboardList, Copy, FolderKanban, MapPin, Users } from "lucide-react";
import { duplicateSurveyAction } from "../actions";
import { EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { SurveyStatusBadge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { requireClientViewer } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatNumber } from "@/lib/utils";
import type { Survey } from "@/lib/types";

export const metadata: Metadata = { title: "Encuestas" };

export default async function EncuestasPage() {
  const viewer = await requireClientViewer(["org_admin", "org_analyst", "politico"]);
  if (!viewer.organization) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Encuestas"
          description="Cuando te asignen una organización, acá vas a ver los operativos vinculados."
        />
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--muted)]">
            Todavía no tenés organización. Mientras tanto, abrí la biblioteca de informes y el panel de
            economía.
          </CardContent>
        </Card>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/cliente/informes" variant="outline">
            Biblioteca
          </ButtonLink>
          <ButtonLink href="/cliente/economia" variant="outline">
            Economía
          </ButtonLink>
        </div>
      </div>
    );
  }
  const { organization, profile } = viewer;
  const supabase = await createClient();

  const [{ data: surveyRows }, { data: responseRows }, { data: questionRows }, { data: assignRows }, { data: projectRows }] =
    await Promise.all([
      supabase
        .from("surveys")
        .select("id, title, description, status, target_responses, ends_at, geography, web_enabled, project_id, updated_at")
        .eq("organization_id", organization.id)
        .order("updated_at", { ascending: false }),
      fetchAll<{ survey_id: string; surveyor_id: string | null; submitted_at: string | null }>((from, to) =>
        supabase.from("responses")
        .select("survey_id")
        .eq("organization_id", organization.id)
        .eq("status", "completada")
        .order("id").range(from, to),
    ).then((data) => ({ data })),
      supabase.from("questions").select("survey_id"),
      supabase.from("survey_assignments").select("survey_id"),
      supabase.from("projects").select("id, name").eq("organization_id", organization.id),
    ]);

  const surveys = (surveyRows ?? []) as Survey[];
  const projectName = new Map((projectRows ?? []).map((p) => [p.id, p.name]));

  const tally = (rows: { survey_id: string }[] | null) => {
    const map = new Map<string, number>();
    for (const r of rows ?? []) map.set(r.survey_id, (map.get(r.survey_id) ?? 0) + 1);
    return map;
  };

  const done = tally(responseRows);
  const questions = tally(questionRows);
  const assignments = tally(assignRows);

  const canManage = profile.role === "org_admin";

  return (
    <div className="space-y-7">
      <PageHeader
        title="Encuestas"
        description="Cada relevamiento con su cuestionario, su equipo de campo y sus resultados."
        actions={canManage ? <ButtonLink href="/cliente/encuestas/nueva">Nueva encuesta</ButtonLink> : null}
      />

      {surveys.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title="Todavía no hay encuestas"
          description="Creá el cuestionario, definí la meta muestral y asigná a tus encuestadores."
          action={canManage ? <ButtonLink href="/cliente/encuestas/nueva">Crear encuesta</ButtonLink> : null}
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
                  <div className="flex gap-2">
                    {canManage ? (
                      <form action={duplicateSurveyAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <button
                          type="submit"
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-2)]"
                          title="Crea un borrador con el mismo cuestionario"
                        >
                          <Copy className="size-3.5" />
                          Clonar
                        </button>
                      </form>
                    ) : null}
                    <ButtonLink href={`/cliente/encuestas/${s.id}`} size="sm" variant="outline">
                      {canManage ? "Editar" : "Ver"}
                    </ButtonLink>
                    <ButtonLink href={`/cliente/encuestas/${s.id}/resultados`} size="sm">
                      <BarChart3 />
                      Resultados
                    </ButtonLink>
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
