"use client";

import { useActionState } from "react";
import { UserPlus } from "lucide-react";
import { assignSurveyorAction, type ActionState } from "@/app/admin/actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { ZoneQuotasFields } from "@/components/zone-quotas-fields";
import { SubmitButton } from "@/components/submit-button";

export function SurveyAssignPanel({
  surveyId,
  surveyors,
  remaining,
}: {
  surveyId: string;
  surveyors: { id: string; name: string }[];
  remaining: number;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(assignSurveyorAction, {});

  if (surveyors.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-sm text-[var(--muted)]">
        No hay encuestadores en esta organización. Creá uno desde Usuarios o Encuestadores.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <input type="hidden" name="survey_id" value={surveyId} />
      <p className="text-sm font-medium text-[var(--foreground)]">Asignar encuestador</p>
      <p className="text-xs text-[var(--muted)]">
        Sin cubrir por otras cuotas: {Math.max(0, remaining)} casos.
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
        <ZoneQuotasFields />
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
