"use client";

import { useActionState } from "react";
import { FolderPlus } from "lucide-react";
import { provisionPoliticoWorkspaceAction, type ActionState } from "../../actions";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

export function ProvisionWorkspaceForm({
  politicoId,
  defaultName,
}: {
  politicoId: string;
  defaultName: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    provisionPoliticoWorkspaceAction,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={politicoId} />
      <Field
        label="Nombre del espacio"
        hint="Se crea una organización activa y se asigna a este político para operar encuestas e informes."
      >
        <Input name="name" required defaultValue={defaultName} maxLength={120} />
      </Field>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      <SubmitButton pendingLabel="Creando…" className="w-full">
        <FolderPlus className="size-4" />
        Crear espacio y empezar
      </SubmitButton>
    </form>
  );
}
