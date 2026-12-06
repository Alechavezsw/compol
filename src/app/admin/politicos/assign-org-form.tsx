"use client";

import { useActionState } from "react";
import { assignPoliticoOrgAction, type ActionState } from "../actions";
import { Field, FormMessage, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export function AssignOrgForm({
  politicoId,
  organizations,
  currentOrgId,
}: {
  politicoId: string;
  organizations: { id: string; name: string }[];
  currentOrgId: string | null;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(assignPoliticoOrgAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={politicoId} />
      <Field
        label="Organización del perfil"
        hint="Define qué encuestas, informes y radar ve este político en solo lectura."
      >
        <Select name="organization_id" defaultValue={currentOrgId ?? ""}>
          <option value="">Sin organización</option>
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
      </Field>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      <SubmitButton pendingLabel="Guardando…">Guardar organización</SubmitButton>
    </form>
  );
}
