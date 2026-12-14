import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  ClipboardList,
  IdCard,
  KeyRound,
  LineChart,
  Lock,
  Plus,
  Radar,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Vote,
} from "lucide-react";
import { withOrg } from "@/lib/admin-org";
import { QuestionForm, type BranchSource } from "@/app/cliente/encuestas/[id]/question-form";
import { SurveyForm } from "@/app/cliente/encuestas/nueva/survey-form";
import { ReportForm } from "@/app/cliente/informes/report-form";
import { ImportPanel } from "@/app/cliente/redes/panel";
import { SurveyAssignPanel } from "@/app/cliente/encuestas/[id]/survey-assign-panel";
import { BcraSnapshotSection } from "@/components/economic/bcra-snapshot";
import { ButtonLink } from "@/components/ui/button";
import { ReportStatusBadge, SurveyStatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress, TableWrap, Td, Th } from "@/components/ui/misc";
import { formatDate, formatNumber } from "@/lib/utils";
import {
  QUESTION_TYPE_LABEL,
  REPORT_KIND_LABEL,
  SERVICE_LINE_LABEL,
  type AiReport,
  type QuestionType,
  type ServiceLine,
  type SurveyStatus,
} from "@/lib/types";
import { AssignOrgForm } from "../assign-org-form";
import { ProvisionWorkspaceForm } from "./provision-workspace-form";
import { ResetPasswordForm } from "./reset-password-form";
import { ProjectStepForm } from "./project-step-form";
import { PublishSurveyButton } from "./publish-survey-button";
import { RadarReportForm } from "@/app/cliente/informes/radar-report-form";
import { SendReportForm, type ReadyReportOption } from "./send-report-form";

const STEPS = [
  { n: 1, title: "Espacio", detail: "Organización de trabajo" },
  { n: 2, title: "Proyecto", detail: "Línea de servicio" },
  { n: 3, title: "Encuesta", detail: "Ficha y preguntas" },
  { n: 4, title: "Campo", detail: "Encuestadores y publicar" },
  { n: 5, title: "Lectura", detail: "Informes y el resto" },
] as const;

export type GuideProject = {
  id: string;
  name: string;
  description: string | null;
  service_line: ServiceLine;
};

export type GuideSurvey = {
  id: string;
  title: string;
  status: SurveyStatus;
  geography: string | null;
  target_responses: number;
  ends_at: string | null;
  updated_at: string;
  web_enabled: boolean;
  project_id: string | null;
  questionCount: number;
  completed: number;
};

export type GuideQuestion = {
  id: string;
  position: number;
  text: string;
  type: QuestionType;
};

type SharedReport = Pick<
  AiReport,
  "id" | "title" | "kind" | "status" | "created_at" | "survey_id" | "audience" | "organization_id"
> & { sent_at: string };

function guideHref(politicoId: string, paso: number, extra?: { encuesta?: string; nueva?: boolean }) {
  const params = new URLSearchParams({ paso: String(paso) });
  if (extra?.encuesta) params.set("encuesta", extra.encuesta);
  if (extra?.nueva) params.set("nueva", "1");
  return `/admin/politicos/${politicoId}?${params.toString()}`;
}

export function ProductionSteps({
  politicoId,
  politicoName,
  orgId,
  orgName,
  region,
  organizations,
  projects,
  surveys,
  focus,
  questions,
  sources,
  assignments,
  surveyors,
  open,
  suggested,
  nueva,
  readyReports,
  sharedReports,
  writer,
  postsCount,
  dirigentesCount,
  economicFocus,
  estimateFocus,
}: {
  politicoId: string;
  politicoName: string;
  orgId: string | null;
  orgName: string | null;
  region: string | null;
  organizations: { id: string; name: string }[];
  projects: GuideProject[];
  surveys: GuideSurvey[];
  focus: GuideSurvey | null;
  questions: GuideQuestion[];
  sources: BranchSource[];
  assignments: { id: string; name: string; quota: number; zone: string | null }[];
  surveyors: { id: string; name: string; is_active: boolean }[];
  open: number;
  suggested: number;
  nueva: boolean;
  readyReports: ReadyReportOption[];
  sharedReports: SharedReport[];
  writer: "gemini" | "local" | "missing";
  postsCount: number;
  dirigentesCount: number;
  economicFocus: string;
  estimateFocus: string;
}) {
  const returnTo = `/admin/politicos/${politicoId}?paso=3`;
  const projectName = focus ? projects.find((p) => p.id === focus.project_id)?.name : null;
  const activeSurveyors = surveyors.filter((s) => s.is_active);
  const quotaSum = assignments.reduce((sum, row) => sum + row.quota, 0);
  const remaining = focus ? focus.target_responses - quotaSum : 0;
  const reportSurveys = surveys.map((s) => ({ id: s.id, title: s.title, completed: s.completed }));

  return (
    <section aria-labelledby="guia-produccion" className="space-y-4">
      <div>
        <h2 id="guia-produccion" className="display text-2xl text-[var(--foreground)]">
          Producción, un paso por vez
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
          Espacio, proyecto, encuesta, campo y recién ahí informes. El paso siguiente se abre cuando este queda listo.
          {suggested < 5 ? ` Ahora corresponde el paso ${suggested}: ${STEPS[suggested - 1].title.toLowerCase()}.` : " La encuesta ya está en campo: el trabajo es la lectura."}
        </p>
      </div>

      <ol className="grid gap-2 sm:grid-cols-5">
        {STEPS.map((step) => {
          const locked = step.n > suggested && !(step.n === 5 && orgId);
          const current = step.n === open;
          const done = step.n < suggested;
          const className = [
            "flex min-h-[4.5rem] flex-col justify-center rounded-2xl border px-3 py-2.5 text-left transition-colors",
            current
              ? "border-[var(--primary)] bg-[var(--primary-soft)]"
              : done
                ? "border-[var(--border)] bg-[var(--surface)] hover:border-[color-mix(in_oklab,var(--primary)_40%,var(--border))]"
                : "border-dashed border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]",
          ].join(" ");
          const inner = (
            <>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase">
                {done ? <Check className="size-3.5 text-[var(--primary)]" /> : locked ? <Lock className="size-3.5" /> : null}
                Paso {step.n}
              </span>
              <span className={`mt-0.5 text-sm font-medium ${current || done ? "text-[var(--foreground)]" : ""}`}>
                {step.title}
              </span>
              <span className="text-xs text-[var(--muted)]">{step.detail}</span>
            </>
          );
          return (
            <li key={step.n}>
              {locked ? (
                <div className={className} aria-disabled="true">
                  {inner}
                </div>
              ) : (
                <Link href={guideHref(politicoId, step.n, focus ? { encuesta: focus.id } : undefined)} className={className} aria-current={current ? "step" : undefined}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ol>

      <div className="rounded-[28px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-8">
        {open < suggested ? (
          <p className="mb-5 text-sm text-[var(--muted)]">
            Este paso ya está hecho.{" "}
            <Link href={guideHref(politicoId, suggested, focus ? { encuesta: focus.id } : undefined)} className="font-medium text-[var(--primary)] hover:underline">
              Seguir en el paso {suggested}
            </Link>
          </p>
        ) : null}

        {open === 1 ? (
          <StepWorkspace
            politicoId={politicoId}
            politicoName={politicoName}
            orgId={orgId}
            orgName={orgName}
            region={region}
            organizations={organizations}
          />
        ) : null}

        {open === 2 && orgId ? (
          <StepProject politicoId={politicoId} orgName={orgName} projects={projects} />
        ) : null}

        {open === 3 && orgId ? (
          <StepSurvey
            politicoId={politicoId}
            orgId={orgId}
            returnTo={returnTo}
            projects={projects}
            surveys={surveys}
            focus={focus}
            questions={questions}
            sources={sources}
            nueva={nueva}
            projectName={projectName ?? null}
          />
        ) : null}

        {open === 4 && orgId && focus ? (
          <StepField
            politicoId={politicoId}
            orgId={orgId}
            focus={focus}
            questions={questions.length}
            assignments={assignments}
            surveyors={activeSurveyors}
            remaining={remaining}
            quotaSum={quotaSum}
          />
        ) : null}

        {open === 5 && orgId ? (
          <StepReading
            early={suggested < 5}
            politicoId={politicoId}
            orgId={orgId}
            orgName={orgName}
            surveys={surveys}
            reportSurveys={reportSurveys}
            readyReports={readyReports}
            sharedReports={sharedReports}
            writer={writer}
            postsCount={postsCount}
            dirigentesCount={dirigentesCount}
            economicFocus={economicFocus}
            estimateFocus={estimateFocus}
            focusId={focus?.id ?? null}
          />
        ) : null}
      </div>
    </section>
  );
}

function StepWorkspace({
  politicoId,
  politicoName,
  orgId,
  orgName,
  region,
  organizations,
}: {
  politicoId: string;
  politicoName: string;
  orgId: string | null;
  orgName: string | null;
  region: string | null;
  organizations: { id: string; name: string }[];
}) {
  return (
    <div className="space-y-6">
      <StepLead
        kicker="Paso 1"
        title="Armar el espacio de trabajo"
        body="El espacio es la organización donde viven proyectos, encuestas, encuestadores e informes. El político no carga nada: entra a leer lo que vos produzcas acá. Si el gabinete ya existe en Compol, vinculalo. Si no, crealo con el nombre con el que lo van a reconocer."
      />
      {orgId ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-4">
          <p className="text-sm font-medium text-[var(--foreground)]">Espacio listo: {orgName}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {region ? `${region}. ` : ""}
            Los pasos que siguen cuelgan de esta organización.
          </p>
          <Link href={guideHref(politicoId, 2)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline">
            Seguir con el proyecto
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : (
        <ProvisionWorkspaceForm politicoId={politicoId} defaultName={`Gabinete · ${politicoName}`} />
      )}
      <details className="rounded-2xl border border-[var(--border)] px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-[var(--foreground)]">
          {orgId ? "Cambiar a otra organización" : "O vincular una organización que ya existe"}
        </summary>
        <div className="pt-4">
          <AssignOrgForm politicoId={politicoId} organizations={organizations} currentOrgId={orgId} />
        </div>
      </details>
      <div className="border-t border-[var(--border)] pt-5">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="size-4 text-[var(--primary)]" />
          <h3 className="text-sm font-semibold text-[var(--foreground)]">Clave de acceso</h3>
        </div>
        <p className="mb-3 text-sm text-[var(--muted)]">
          Si todavía no puede entrar, generá una clave nueva. El mail de la cuenta no cambia.
        </p>
        <ResetPasswordForm politicoId={politicoId} />
      </div>
    </div>
  );
}

function StepProject({
  politicoId,
  orgName,
  projects,
}: {
  politicoId: string;
  orgName: string | null;
  projects: GuideProject[];
}) {
  return (
    <div className="space-y-6">
      <StepLead
        kicker="Paso 2"
        title="Crear el proyecto"
        body={`El espacio${orgName ? ` ${orgName}` : ""} ya está. Un proyecto agrupa las encuestas de una misma línea: una serie de opinión, un tracking, un radar. La encuesta del paso siguiente tiene que pertenecer a un proyecto, así las olas no quedan sueltas.`}
      />
      {projects.length ? (
        <ul className="space-y-2">
          {projects.map((project) => (
            <li key={project.id} className="rounded-2xl border border-[var(--border)] px-4 py-3">
              <p className="font-medium text-[var(--foreground)]">{project.name}</p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">{SERVICE_LINE_LABEL[project.service_line]}</p>
              {project.description ? <p className="mt-1 text-sm text-[var(--muted)]">{project.description}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
          {projects.length ? "Otro proyecto" : "Datos del proyecto"}
        </h3>
        <ProjectStepForm politicoId={politicoId} />
      </div>
      {projects.length ? (
        <Link href={guideHref(politicoId, 3)} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline">
          Seguir con la encuesta
          <ArrowRight className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

function StepSurvey({
  politicoId,
  orgId,
  returnTo,
  projects,
  surveys,
  focus,
  questions,
  sources,
  nueva,
  projectName,
}: {
  politicoId: string;
  orgId: string;
  returnTo: string;
  projects: GuideProject[];
  surveys: GuideSurvey[];
  focus: GuideSurvey | null;
  questions: GuideQuestion[];
  sources: BranchSource[];
  nueva: boolean;
  projectName: string | null;
}) {
  const showForm = nueva || !focus;
  return (
    <div className="space-y-8">
      <StepLead
        kicker="Paso 3"
        title="Armar la encuesta"
        body={
          showForm
            ? "Primero la ficha: título, objetivo, territorio, meta y cómo se responde. Al guardarla seguís en esta misma pantalla para cargar las preguntas, de a una."
            : "La ficha ya está. Cargá las preguntas en orden. Con al menos una se habilita el paso de encuestadores y publicación. Podés seguir sumando después."
        }
      />

      {showForm ? (
        <SurveyForm
          surveys={surveys.map((s) => ({ id: s.id, title: s.title, questions: s.questionCount }))}
          projects={projects.map((p) => ({ id: p.id, name: p.name }))}
          organizationId={orgId}
          returnTo={returnTo}
          requireProject
        />
      ) : null}

      {focus && !showForm ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-[var(--foreground)]">{focus.title}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {projectName ? `${projectName} · ` : ""}
                {focus.geography ?? "Sin ámbito"} · meta {formatNumber(focus.target_responses)}
                {focus.web_enabled ? " · también por web" : " · solo campo"}
              </p>
            </div>
            <SurveyStatusBadge status={focus.status} endsAt={focus.ends_at} />
          </div>

          {surveys.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {surveys.map((survey) => (
                <Link
                  key={survey.id}
                  href={guideHref(politicoId, 3, { encuesta: survey.id })}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    survey.id === focus.id
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                      : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {survey.title}
                </Link>
              ))}
            </div>
          ) : null}

          {questions.length ? (
            <ol className="space-y-2">
              {questions.map((question) => (
                <li key={question.id} className="rounded-2xl border border-[var(--border)] px-4 py-3">
                  <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--muted)] uppercase">
                    P{question.position} · {QUESTION_TYPE_LABEL[question.type]}
                  </p>
                  <p className="mt-1 text-sm text-[var(--foreground)]">{question.text}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-6 text-sm text-[var(--muted)]">
              Todavía no hay preguntas. La primera va abajo: elegí el tipo, escribí el enunciado y guardá. Se suma al final del cuestionario.
            </p>
          )}

          <QuestionForm
            surveyId={focus.id}
            sources={sources}
            nextPosition={questions.length + 1}
            wide
            returnTo={guideHref(politicoId, 3, { encuesta: focus.id })}
          />

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-5">
            {questions.length ? (
              <ButtonLink href={guideHref(politicoId, 4, { encuesta: focus.id })}>
                Seguir con encuestadores
                <ArrowRight />
              </ButtonLink>
            ) : (
              <p className="text-sm text-[var(--muted)]">El paso de campo se abre cuando haya al menos una pregunta.</p>
            )}
            <Link href={`/cliente/encuestas/${focus.id}`} className="text-sm font-medium text-[var(--primary)] hover:underline">
              Abrir la ficha completa
            </Link>
            <Link href={guideHref(politicoId, 3, { nueva: true })} className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
              Crear otra encuesta
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StepField({
  politicoId,
  orgId,
  focus,
  questions,
  assignments,
  surveyors,
  remaining,
  quotaSum,
}: {
  politicoId: string;
  orgId: string;
  focus: GuideSurvey;
  questions: number;
  assignments: { id: string; name: string; quota: number; zone: string | null }[];
  surveyors: { id: string; name: string }[];
  remaining: number;
  quotaSum: number;
}) {
  const published = focus.status === "activa" || focus.status === "pausada" || focus.status === "cerrada";
  const blocked = published
    ? null
    : questions < 1
      ? "Volvé al paso 3 y agregá al menos una pregunta."
      : !focus.web_enabled && assignments.length === 0
        ? "Esta encuesta se responde en campo: asigná al menos un encuestador con zona y cuota."
        : null;

  return (
    <div className="space-y-6">
      <StepLead
        kicker="Paso 4"
        title="Elegir encuestadores y publicar"
        body={`«${focus.title}» tiene ${questions === 1 ? "1 pregunta" : `${questions} preguntas`}. Asigná quién sale a campo, con zona y cantidad de casos. Publicar la pasa a activa: el político empieza a ver resultados y el equipo la recibe en el celular.`}
      />

      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
        <SurveyStatusBadge status={focus.status} endsAt={focus.ends_at} />
        <span>
          Cuotas: {formatNumber(quotaSum)} de {formatNumber(focus.target_responses)}
        </span>
      </div>

      {assignments.length ? (
        <ul className="space-y-2">
          {assignments.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] px-4 py-3 text-sm">
              <span className="font-medium text-[var(--foreground)]">{row.name}</span>
              <span className="text-[var(--muted)]">
                {row.zone ? `${row.zone} · ` : ""}
                {formatNumber(row.quota)} casos
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted)]">Nadie asignado todavía.</p>
      )}

      {surveyors.length ? (
        <SurveyAssignPanel surveyId={focus.id} surveyors={surveyors} hasTeam remaining={remaining} geography={focus.geography} />
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-4 text-sm text-[var(--muted)]">
          <p>Este espacio no tiene encuestadores activos.</p>
          <ButtonLink
            href={`/admin/usuarios/nuevo?rol=surveyor&org=${orgId}&volver=${encodeURIComponent(guideHref(politicoId, 4, { encuesta: focus.id }))}`}
            variant="outline"
            className="mt-3"
          >
            <Plus />
            Crear encuestador
          </ButtonLink>
        </div>
      )}

      <div className="border-t border-[var(--border)] pt-5">
        {published ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--foreground)]">Ya está publicada. El siguiente paso es elaborar la lectura.</p>
            <ButtonLink href={guideHref(politicoId, 5, { encuesta: focus.id })}>
              Seguir con informes
              <ArrowRight />
            </ButtonLink>
          </div>
        ) : (
          <PublishSurveyButton surveyId={focus.id} politicoId={politicoId} blocked={blocked} />
        )}
      </div>
    </div>
  );
}

function StepReading({
  early,
  politicoId,
  orgId,
  orgName,
  surveys,
  reportSurveys,
  readyReports,
  sharedReports,
  writer,
  postsCount,
  dirigentesCount,
  economicFocus,
  estimateFocus,
  focusId,
}: {
  /** El espacio todavía no tiene encuesta en campo: se llega igual, por el radar o un informe listo. */
  early: boolean;
  politicoId: string;
  orgId: string;
  orgName: string | null;
  surveys: GuideSurvey[];
  reportSurveys: { id: string; title: string; completed: number }[];
  readyReports: ReadyReportOption[];
  sharedReports: SharedReport[];
  writer: "gemini" | "local" | "missing";
  postsCount: number;
  dirigentesCount: number;
  economicFocus: string;
  estimateFocus: string;
  focusId: string | null;
}) {
  const orgQs = orgId;
  return (
    <div id="lectura" className="scroll-mt-6 space-y-8">
      <StepLead
        kicker="Paso 5"
        title="Informes y el resto de la lectura"
        body={
          early
            ? `Todo lo que generes acá le llega a ${orgName ?? "este espacio"} en su perfil. Los informes de encuesta se habilitan cuando una encuesta junta 10 casos; el del radar y los ya listos se pueden mandar ahora.`
            : `La operación de ${orgName ?? "este espacio"} ya puede leerse. Generá el informe, la estimación y el cruce económico, y mandáselo. Radar, dirigentes y electoral quedan en esta misma página.`
        }
      />

      {focusId ? (
        <Link href={guideHref(politicoId, 3, { nueva: true })} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline">
          <Plus className="size-3.5" />
          Nueva encuesta en este espacio
        </Link>
      ) : null}

      <div className="space-y-6">
        <Block title="Informe general" icon={<Sparkles className="size-4 text-[var(--primary)]" />}>
          <ReportForm
            surveys={reportSurveys}
            writer={writer}
            organizationId={orgId}
            returnTo={`/admin/politicos/${politicoId}?paso=5`}
            defaultPoliticoId={politicoId}
            compact
            submitLabel="Generar y enviar"
          />
        </Block>
        <Block title="Estimación según encuesta" icon={<Target className="size-4 text-[var(--primary)]" />}>
          <p className="mb-3 text-sm text-[var(--muted)]">
            Piso, techo, indecisos y segmentos que mueven el resultado. Se separa el dato medido de la proyección.
          </p>
          <ReportForm
            surveys={reportSurveys}
            writer={writer}
            organizationId={orgId}
            returnTo={`/admin/politicos/${politicoId}?paso=5`}
            defaultPoliticoId={politicoId}
            defaultKind="comparativo"
            defaultAudience="Lectura política · escenarios"
            defaultFocus={estimateFocus}
            hideKind
            compact
            submitLabel="Generar estimación"
          />
        </Block>
        <Block title="Informe económico" icon={<TrendingUp className="size-4 text-[var(--primary)]" />}>
          <p className="mb-3 text-sm text-[var(--muted)]">
            Cruza la encuesta con dólar, inflación y reservas del BCRA.
          </p>
          <ReportForm
            surveys={reportSurveys}
            writer={writer}
            organizationId={orgId}
            returnTo={`/admin/politicos/${politicoId}?paso=5`}
            defaultPoliticoId={politicoId}
            defaultKind="ejecutivo"
            defaultAudience="Gabinete económico y político"
            defaultFocus={economicFocus}
            hideKind
            compact
            submitLabel="Generar informe económico"
          />
          <div className="mt-4">
            <Suspense fallback={<div className="h-36 animate-pulse rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)]" />}>
              <BcraSnapshotSection compact />
            </Suspense>
          </div>
        </Block>
        <Block title="Enviar un informe ya listo" icon={<Send className="size-4 text-[var(--primary)]" />}>
          <SendReportForm politicoId={politicoId} reports={readyReports} />
        </Block>
        <Block title="Radar de conversación" icon={<Radar className="size-4 text-[var(--primary)]" />}>
          <p className="mb-3 text-sm text-[var(--muted)]">{formatNumber(postsCount)} notas clasificadas en este espacio.</p>
          <ImportPanel organizationId={orgId} />
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <RadarReportForm organizationId={orgId} returnTo={`/admin/politicos/${politicoId}?paso=5`} politicoId={politicoId} />
          </div>
        </Block>
        <Block title="Dirigentes" icon={<IdCard className="size-4 text-[var(--primary)]" />}>
          <p className="mb-3 text-sm text-[var(--muted)]">{formatNumber(dirigentesCount)} fichas en el banco de imagen.</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/cliente/dirigentes/nuevo?org=${orgId}&volver=${encodeURIComponent(`/admin/politicos/${politicoId}?paso=5`)}`}>
              <Plus />
              Nuevo dirigente
            </ButtonLink>
            <ButtonLink href={withOrg("/cliente/dirigentes", orgQs)} variant="outline">
              Abrir banco
            </ButtonLink>
          </div>
        </Block>
        <Block title="Electoral San Juan" icon={<Vote className="size-4 text-[var(--primary)]" />}>
          <p className="mb-3 text-sm text-[var(--muted)]">
            Resultados 2021–2025, zonas, municipales y proyecciones 2027 con las encuestas del espacio.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/cliente/electoral">
              <Vote />
              Resultados
            </ButtonLink>
            <ButtonLink href="/cliente/electoral/zonas" variant="outline">
              Zonas
            </ButtonLink>
            <ButtonLink href="/cliente/electoral/proyecciones" variant="outline">
              Proyecciones
            </ButtonLink>
            <ButtonLink href="/cliente/electoral/municipales" variant="outline">
              Municipales
            </ButtonLink>
          </div>
        </Block>
      </div>

      <div className="flex flex-wrap gap-2">
        <ButtonLink href={withOrg("/cliente/informes", orgQs)} variant="outline" size="sm">
          <Sparkles />
          Biblioteca
        </ButtonLink>
        <ButtonLink href="/cliente/economia" variant="outline" size="sm">
          <LineChart />
          Economía
        </ButtonLink>
        <ButtonLink href={withOrg("/cliente/redes", orgQs)} variant="outline" size="sm">
          <Radar />
          Radar
        </ButtonLink>
        <ButtonLink href={withOrg("/cliente/encuestas", orgQs)} variant="outline" size="sm">
          <ClipboardList />
          Encuestas
        </ButtonLink>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Encuestas de este espacio</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {surveys.length === 0 ? (
            <p className="py-6 text-sm text-[var(--muted)]">Todavía no hay encuestas.</p>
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
                  {surveys.map((survey) => {
                    const pct = survey.target_responses ? (survey.completed / survey.target_responses) * 100 : 0;
                    return (
                      <tr key={survey.id} className="border-b border-[var(--border)] last:border-0">
                        <Td>
                          <p className="font-medium text-[var(--foreground)]">{survey.title}</p>
                          <p className="mt-0.5 text-xs text-[var(--muted)]">
                            {survey.geography ?? "Sin ámbito"} · {formatDate(survey.updated_at)}
                          </p>
                        </Td>
                        <Td>
                          <SurveyStatusBadge status={survey.status} endsAt={survey.ends_at} />
                        </Td>
                        <Td>
                          <div className="space-y-1">
                            <Progress value={pct} />
                            <p className="text-[11px] text-[var(--muted)] tabular-nums">
                              {formatNumber(survey.completed)}
                              {survey.target_responses ? ` / ${formatNumber(survey.target_responses)}` : ""}
                            </p>
                          </div>
                        </Td>
                        <Td className="text-right">
                          <Link href={guideHref(politicoId, 3, { encuesta: survey.id })} className="text-sm font-medium text-[var(--primary)] hover:underline">
                            En la guía
                          </Link>
                          {" · "}
                          <Link href={`/cliente/encuestas/${survey.id}/resultados`} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline">
                            <BarChart3 className="size-3.5" />
                            Resultados
                          </Link>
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

      <Card>
        <CardHeader>
          <CardTitle>Informes en este perfil</CardTitle>
          <Link href="/cliente/informes" className="text-sm font-medium text-[var(--primary)] hover:underline">
            Ver como los ve él
          </Link>
        </CardHeader>
        <CardContent className="pt-4">
          {sharedReports.length === 0 ? (
            <p className="py-6 text-sm text-[var(--muted)]">Todavía no hay informes enviados.</p>
          ) : (
            <ul className="space-y-3">
              {sharedReports.map((report) => (
                <li key={report.id}>
                  <Link
                    href={`/cliente/informes/${report.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] px-4 py-3 hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--foreground)]">{report.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {REPORT_KIND_LABEL[report.kind]} · enviado {formatDate(report.sent_at)}
                        {report.audience ? ` · ${report.audience}` : ""}
                      </p>
                    </div>
                    <ReportStatusBadge status={report.status} />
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

function StepLead({ kicker, title, body }: { kicker: string; title: string; body: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-[0.16em] text-[var(--primary)] uppercase">{kicker}</p>
      <h3 className="display mt-1 text-[28px] leading-none text-[var(--foreground)]">{title}</h3>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">{body}</p>
    </div>
  );
}

function Block({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)] p-5">
      <div className="mb-4 flex items-center gap-2">
        {icon}
        <h3 className="text-[15px] font-semibold text-[var(--foreground)]">{title}</h3>
      </div>
      {children}
    </div>
  );
}
