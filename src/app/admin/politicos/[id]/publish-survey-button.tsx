"use client";

import { useActionState } from "react";
import { Megaphone } from "lucide-react";
import { publishPoliticoSurveyAction, type ActionState } from "../../actions";
import { FormMessage } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export function PublishSurveyButton({
  surveyId,
  politicoId,
  blocked,
}: {
  surveyId: string;
  politicoId: string;
  blocked: string | null;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(publishPoliticoSurveyAction, {});

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="survey_id" value={surveyId} />
      <input type="hidden" name="politico_id" value={politicoId} />
      {blocked ? <p className="text-sm text-[var(--muted)]">{blocked}</p> : null}
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      <SubmitButton pendingLabel="Publicando…" disabled={Boolean(blocked)} className="w-full sm:w-auto">
        <Megaphone className="size-4" />
        Publicar encuesta
      </SubmitButton>
    </form>
  );
}
