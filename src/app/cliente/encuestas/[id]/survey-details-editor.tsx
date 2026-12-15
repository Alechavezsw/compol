"use client";

import { useActionState } from "react";
import { updateSurveyDetailsAction, type ActionState } from "../../actions";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { GeographyFields } from "@/components/geography-fields";
import { SubmitButton } from "@/components/submit-button";
import { parseGeography } from "@/lib/san-juan-geography";
import { maxMarginOfError } from "@/lib/stats";
import { useState } from "react";

const METHODS = [
  "Presencial cara a cara, muestreo por cuotas",
  "Presencial en vía pública, muestreo aleatorio",
  "Telefónica asistida",
  "Mixta (presencial y telefónica)",
  "Autoadministrada online (widget en sitio web y redes). Muestra no probabilística.",
  "Mixta: presencial por cuotas y autoadministrada online",
];

export function SurveyDetailsEditor({
  survey,
  projects,
}: {
  survey: {
    id: string;
    title: string;
    description: string | null;
    geography: string | null;
    methodology: string | null;
    target_responses: number;
    project_id: string | null;
  };
  projects: { id: string; name: string }[];
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(updateSurveyDetailsAction, {});
  const [target, setTarget] = useState(survey.target_responses);
  const geo = parseGeography(survey.geography);
  const moe = target > 0 ? maxMarginOfError(target) : null;
  const methodOptions = survey.methodology && !METHODS.includes(survey.methodology)
    ? [survey.methodology, ...METHODS]
    : METHODS;

  return (
    <form action={formAction} className="grid gap-4 lg:grid-cols-2">
      <input type="hidden" name="id" value={survey.id} className="hidden" />

      <div className="lg:col-span-2">
        <Field label="Título del relevamiento">
          <Input name="title" required minLength={5} maxLength={160} defaultValue={survey.title} />
        </Field>
      </div>

      <div className="lg:col-span-2">
        <Field label="Objetivo" hint="Contexto para los informes de IA.">
          <Textarea name="description" defaultValue={survey.description ?? ""} rows={3} />
        </Field>
      </div>

      {projects.length ? (
        <Field label="Línea de trabajo (opcional)">
          <Select name="project_id" defaultValue={survey.project_id ?? ""}>
            <option value="">Sin línea</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="project_id" value={survey.project_id ?? ""} className="hidden" />
      )}

      <Field
        label="Meta de casos"
        hint={moe ? `Margen de error máximo: ±${moe.toFixed(1).replace(".", ",")} pp al 95%.` : undefined}
      >
        <Input
          name="target_responses"
          type="number"
          min={1}
          max={100000}
          required
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
        />
      </Field>

      <div className="lg:col-span-2">
        <GeographyFields defaultDepartment={geo.department} defaultDistrict={geo.district} />
      </div>

      <div className="lg:col-span-2">
        <Field label="Metodología">
          <Select name="methodology" defaultValue={survey.methodology ?? METHODS[0]}>
            {methodOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {state.error ? (
        <div className="lg:col-span-2">
          <FormMessage>{state.error}</FormMessage>
        </div>
      ) : null}
      {state.ok ? (
        <div className="lg:col-span-2">
          <FormMessage tone="success">{state.ok}</FormMessage>
        </div>
      ) : null}

      <div className="lg:col-span-2">
        <SubmitButton pendingLabel="Guardando…">Guardar ficha</SubmitButton>
      </div>
    </form>
  );
}
