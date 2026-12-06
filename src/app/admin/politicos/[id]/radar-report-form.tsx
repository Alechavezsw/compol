"use client";

import { useActionState } from "react";
import { analyzeRadarAction, type SocialActionState } from "@/app/cliente/redes/actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export function RadarReportForm({
  organizationId,
  returnTo,
  politicoId,
}: {
  organizationId: string;
  returnTo: string;
  politicoId?: string;
}) {
  const [state, formAction] = useActionState<SocialActionState, FormData>(analyzeRadarAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="org" value={organizationId} />
      <input type="hidden" name="volver" value={returnTo} />
      {politicoId ? <input type="hidden" name="politico_ids" value={politicoId} /> : null}
      <Field label="Ventana" hint="Arma un informe del radar y lo manda a este perfil político.">
        <Select name="dias" defaultValue="7">
          <option value="1">Hoy</option>
          <option value="7">Última semana</option>
          <option value="30">Último mes</option>
        </Select>
      </Field>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <SubmitButton pendingLabel="Generando…">Generar informe del radar</SubmitButton>
    </form>
  );
}
