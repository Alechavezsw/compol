"use client";

import { useActionState } from "react";
import { analyzeRadarAction, type SocialActionState } from "@/app/cliente/redes/actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export function RadarReportForm({
  organizationId,
  returnTo,
  politicoId,
  politicos = [],
}: {
  organizationId: string;
  /** Sin volver, al terminar se abre el informe. */
  returnTo?: string;
  politicoId?: string;
  /** Para elegir a qué perfil mandarlo (desde la biblioteca). */
  politicos?: { id: string; full_name: string }[];
}) {
  const [state, formAction] = useActionState<SocialActionState, FormData>(analyzeRadarAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="org" value={organizationId} />
      {returnTo ? <input type="hidden" name="volver" value={returnTo} /> : null}
      {politicoId ? <input type="hidden" name="politico_ids" value={politicoId} /> : null}
      <Field
        label="Ventana"
        hint={politicoId ? "Arma un informe del radar y lo manda a este perfil político." : "Lee las notas públicas guardadas en el radar. No necesita encuesta."}
      >
        <Select name="dias" defaultValue="7">
          <option value="1">Hoy</option>
          <option value="7">Última semana</option>
          <option value="30">Último mes</option>
        </Select>
      </Field>
      {!politicoId && politicos.length ? (
        <Field label="Enviar al perfil político" hint="Opcional.">
          <Select name="politico_ids" defaultValue="">
            <option value="">No enviar todavía</option>
            {politicos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name || "Político sin nombre"}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <SubmitButton pendingLabel="Generando…">Generar informe del radar</SubmitButton>
    </form>
  );
}
