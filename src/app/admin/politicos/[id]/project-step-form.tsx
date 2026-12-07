"use client";

import { useActionState, useState } from "react";
import { FolderPlus } from "lucide-react";
import { createPoliticoProjectAction, type ActionState } from "../../actions";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";
import { SERVICE_LINE_DESCRIPTION, SERVICE_LINE_LABEL, type ServiceLine } from "@/lib/types";

const LINES = Object.keys(SERVICE_LINE_LABEL) as ServiceLine[];

export function ProjectStepForm({ politicoId }: { politicoId: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(createPoliticoProjectAction, {});
  const [line, setLine] = useState<ServiceLine>("opinion_publica");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="politico_id" value={politicoId} />
      <Field label="Nombre del proyecto" hint="Así lo vas a ver al colgarle encuestas. Ej.: Monitor de opinión 2026.">
        <Input name="name" required minLength={3} maxLength={120} autoFocus placeholder="Monitor de opinión pública" />
      </Field>
      <Field label="Línea de servicio" hint={SERVICE_LINE_DESCRIPTION[line]}>
        <Select name="service_line" value={line} onChange={(e) => setLine(e.target.value as ServiceLine)}>
          {LINES.map((item) => (
            <option key={item} value={item}>
              {SERVICE_LINE_LABEL[item]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Para qué es" hint="Opcional. Una frase que explique la serie, no la encuesta puntual.">
        <Textarea name="description" placeholder="Serie trimestral de imagen, gestión y prioridades en el departamento." />
      </Field>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      <SubmitButton pendingLabel="Creando…" className="w-full sm:w-auto">
        <FolderPlus className="size-4" />
        Crear proyecto y seguir
      </SubmitButton>
    </form>
  );
}
