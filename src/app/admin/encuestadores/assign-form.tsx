"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { assignSurveyorAction, type ActionState } from "../actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { ZoneQuotasFields } from "@/components/zone-quotas-fields";
import { SubmitButton } from "@/components/submit-button";
import { parseGeography } from "@/lib/san-juan-geography";
import { formatNumber } from "@/lib/utils";

type SurveyOption = {
  id: string;
  title: string;
  organization_id: string;
  organization: string;
  status: string;
  target: number;
  /** Casos de la meta que todavía no cubre ninguna cuota. */
  remaining: number;
  geography: string | null;
};
type SurveyorOption = { id: string; name: string; organization_id: string | null; assigned: string[] };

/**
 * Se arma desde la encuesta, que es la que tiene la meta: primero qué operativo
 * hay que cubrir, después quién va y con cuántos casos. La cuota se propone con
 * lo que falta para la meta, en el departamento de la encuesta.
 */
export function AssignForm({
  surveys,
  surveyors,
  defaultSurveyId = "",
}: {
  surveys: SurveyOption[];
  surveyors: SurveyorOption[];
  defaultSurveyId?: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(assignSurveyorAction, {});
  const [surveyId, setSurveyId] = useState(surveys.some((s) => s.id === defaultSurveyId) ? defaultSurveyId : "");
  const [surveyorId, setSurveyorId] = useState("");

  const survey = surveys.find((s) => s.id === surveyId);
  // De la organización de la encuesta y que todavía no estén en ese operativo.
  const available = survey
    ? surveyors.filter((s) => s.organization_id === survey.organization_id && !s.assigned.includes(survey.id))
    : [];
  const department = survey ? parseGeography(survey.geography).department : "";
  const suggested = survey ? Math.max(1, survey.remaining) : 0;

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Encuesta" hint={survey ? `${survey.organization} · meta ${formatNumber(survey.target)}` : undefined}>
        <Select
          name="survey_id"
          required
          value={surveyId}
          onChange={(e) => {
            setSurveyId(e.target.value);
            setSurveyorId("");
          }}
        >
          <option value="" disabled>
            Elegir encuesta…
          </option>
          {surveys.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
              {s.status === "borrador" ? " (borrador)" : ""}
              {s.remaining > 0 ? ` · faltan ${formatNumber(s.remaining)}` : " · cubierta"}
            </option>
          ))}
        </Select>
      </Field>

      {survey ? (
        <div
          className={
            survey.remaining > 0
              ? "rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--warning)]"
              : "rounded-xl bg-[var(--success-soft)] px-3 py-2 text-xs text-[var(--success)]"
          }
        >
          {survey.remaining > 0
            ? `Las cuotas asignadas cubren ${formatNumber(survey.target - survey.remaining)} de ${formatNumber(survey.target)}: faltan ${formatNumber(survey.remaining)} casos.`
            : "Las cuotas ya cubren la meta. Sumar a alguien más es refuerzo por encima de lo planeado."}
        </div>
      ) : null}

      <Field
        label="Encuestador"
        hint={
          survey && !available.length
            ? "Todo el equipo activo de esta organización ya está en la encuesta. Dá de alta a alguien nuevo con «Nuevo encuestador»."
            : undefined
        }
      >
        <Select
          name="surveyor_id"
          required
          value={surveyorId}
          onChange={(e) => setSurveyorId(e.target.value)}
          disabled={!survey || !available.length}
        >
          <option value="" disabled>
            {survey ? "Elegir encuestador…" : "Primero elegí la encuesta"}
          </option>
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>

      {survey ? (
        <Field hint="Partí la cuota en departamentos si va a recorrer más de uno.">
          {/* key: al cambiar de encuesta se vuelve a proponer la cuota con lo que le falta a esa. */}
          <ZoneQuotasFields key={survey.id} initial={[{ zone: department, quota: suggested }]} />
        </Field>
      ) : null}

      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}

      <SubmitButton pendingLabel="Asignando…" className="w-full" disabled={!survey || !surveyorId}>
        <UserPlus />
        Asignar
      </SubmitButton>
    </form>
  );
}
