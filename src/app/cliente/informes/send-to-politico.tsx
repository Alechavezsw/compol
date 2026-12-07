"use client";

import { useActionState, useState } from "react";
import { Send } from "lucide-react";
import { sendReportToPoliticosAction, type ActionState } from "../actions";
import { FormMessage, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export type PoliticoOption = {
  id: string;
  full_name: string;
  organization_id: string | null;
};

export function SendToPoliticoForm({
  reportId,
  organizationId,
  politicos,
  alreadySent,
}: {
  reportId: string;
  organizationId: string;
  politicos: PoliticoOption[];
  alreadySent: string[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState<ActionState, FormData>(sendReportToPoliticosAction, {});
  const sent = new Set(alreadySent);
  const available = politicos.filter((p) => !sent.has(p.id));

  if (!politicos.length) {
    return <p className="text-xs text-[var(--muted)]">No hay políticos cargados para enviar.</p>;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary-soft)]"
      >
        <Send className="size-3.5" />
        {sent.size ? `Enviado (${sent.size}) · Mandar` : "Enviar a político"}
      </button>
    );
  }

  return (
    <form action={formAction} className="mt-3 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
      <input type="hidden" name="report_id" value={reportId} />
      <input type="hidden" name="org" value={organizationId} />
      {available.length === 0 ? (
        <p className="text-xs text-[var(--muted)]">Ya está en todos los perfiles políticos disponibles.</p>
      ) : (
        <>
          <Select name="politico_ids" required defaultValue="">
            <option value="" disabled>
              Elegir político…
            </option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name || "Sin nombre"}
              </option>
            ))}
          </Select>
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton pendingLabel="Enviando…" size="sm">
              <Send className="size-3.5" />
              Enviar al perfil
            </SubmitButton>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              Cancelar
            </button>
          </div>
        </>
      )}
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      {sent.size ? (
        <p className="text-[11px] text-[var(--muted)]">
          Ya enviado a {sent.size} {sent.size === 1 ? "político" : "políticos"}.
        </p>
      ) : null}
    </form>
  );
}
