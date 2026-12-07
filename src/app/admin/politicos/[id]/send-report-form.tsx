"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { sendExistingReportToPoliticoAction, type ActionState } from "../../actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export type ReadyReportOption = {
  id: string;
  title: string;
  organization_id: string;
  org_name: string | null;
};

export function SendReportForm({
  politicoId,
  reports,
}: {
  politicoId: string;
  reports: ReadyReportOption[];
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    sendExistingReportToPoliticoAction,
    {},
  );

  if (!reports.length) {
    return (
      <p className="text-sm text-[var(--muted)]">
        No hay informes listos para enviar. Generá uno en la biblioteca o asigná una organización y
        crealo acá.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="politico_id" value={politicoId} />
      <Field label="Informe listo" hint="Queda en su biblioteca de lectura y le llega una notificación.">
        <Select name="report_id" required defaultValue="">
          <option value="" disabled>
            Elegir informe…
          </option>
          {reports.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
              {r.org_name ? ` · ${r.org_name}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      <SubmitButton pendingLabel="Enviando…" className="w-full">
        <Send className="size-4" />
        Enviar al perfil
      </SubmitButton>
    </form>
  );
}
