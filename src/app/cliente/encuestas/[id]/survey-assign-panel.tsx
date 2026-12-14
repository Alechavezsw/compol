"use client";

import { useActionState } from "react";
import { UserPlus } from "lucide-react";
import { assignSurveyorAction, type ActionState } from "@/app/admin/actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { ZoneQuotasFields } from "@/components/zone-quotas-fields";
import { SubmitButton } from "@/components/submit-button";
import { parseGeography } from "@/lib/san-juan-geography";

export function SurveyAssignPanel({
  surveyId,
  surveyors,
  hasTeam,
  remaining,
  geography,
}: {
  surveyId: string;
  surveyors: { id: string; name: string }[];
  /** La organización tiene encuestadores activos (aunque ya estén todos en esta encuesta). */
  hasTeam: boolean;
  remaining: number;
  geography: string | null;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(assignSurveyorAction, {});

  if (surveyors.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-sm text-[var(--muted)]">
        {hasTeam
          ? "Todo el equipo activo de esta organización ya está en la encuesta. Para sumar gente, dá de alta un encuestador nuevo."
          : "No hay encuestadores en esta organización. Creá uno desde Usuarios o Encuestadores."}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <input type="hidden" name="survey_id" value={surveyId} />
      <p className="text-sm font-medium text-[var(--foreground)]">Asignar encuestador</p>
      <p className="text-xs text-[var(--muted)]">
        {remaining > 0
          ? `Faltan ${remaining} casos para la meta: se proponen como cuota.`
          : "Las cuotas ya cubren la meta: lo que sumes es refuerzo."}
      </p>

      <Field label="Encuestador">
        <Select name="surveyor_id" required defaultValue="">
          <option value="" disabled>
            Elegir…
          </option>
          {surveyors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field>
        <ZoneQuotasFields initial={[{ zone: parseGeography(geography).department, quota: Math.max(1, remaining) }]} />
      </Field>

      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}

      <SubmitButton pendingLabel="Asignando…" className="w-full">
        <UserPlus />
        Asignar a esta encuesta
      </SubmitButton>
    </form>
  );
}
