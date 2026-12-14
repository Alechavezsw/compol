"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";
import { generateReportAction, type ActionState } from "../actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { REPORT_KIND_LABEL, type ReportKind } from "@/lib/types";
import { formatNumber } from "@/lib/utils";

const KIND_HINT: Record<ReportKind, string> = {
  ejecutivo: "Lectura general y decisiones, para la máxima autoridad.",
  tecnico: "Ficha metodológica y análisis pregunta por pregunta.",
  comunicacional: "Titulares, datos para placas y qué no se puede afirmar.",
  comparativo: "Qué cambió desde otra ola y diferencias entre zonas y segmentos.",
};

function GenerateButton({
  disabled,
  label = "Generar informe",
}: {
  disabled: boolean;
  label?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="space-y-2">
      <Button type="submit" size="lg" className="w-full" disabled={pending || disabled}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" />
            Analizando los datos…
          </>
        ) : (
          <>
            <Sparkles />
            {label}
          </>
        )}
      </Button>
      {pending ? (
        <p className="text-center text-xs text-[var(--muted)]">
          El modelo está leyendo los agregados del relevamiento. Puede demorar hasta un minuto.
        </p>
      ) : null}
    </div>
  );
}

/**
 * gemini  = hay clave, redacta el modelo
 * local   = sin clave pero en demo, se usa la plantilla local
 * missing = sin clave y sin demo, no se puede generar
 */
export type WriterMode = "gemini" | "local" | "missing";

export function ReportForm({
  surveys,
  defaultSurveyId,
  writer,
  organizationId,
  returnTo,
  politicos = [],
  defaultPoliticoId,
  defaultKind = "ejecutivo",
  defaultAudience = "",
  defaultFocus = "",
  hideKind = false,
  submitLabel = "Generar informe",
  compact = false,
}: {
  surveys: { id: string; title: string; completed: number }[];
  defaultSurveyId?: string;
  writer: WriterMode;
  organizationId?: string;
  returnTo?: string;
  politicos?: { id: string; full_name: string }[];
  defaultPoliticoId?: string;
  defaultKind?: ReportKind;
  defaultAudience?: string;
  defaultFocus?: string;
  hideKind?: boolean;
  submitLabel?: string;
  compact?: boolean;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(generateReportAction, {});

  const eligible = surveys.filter((s) => s.completed >= 10);
  const [kind, setKind] = useState<ReportKind>(defaultKind);
  // Si la encuesta pedida por URL no llega a 10 casos, el select no puede quedar en blanco.
  const [surveyId, setSurveyId] = useState(
    eligible.some((s) => s.id === defaultSurveyId) ? defaultSurveyId! : (eligible[0]?.id ?? ""),
  );
  // Para comparar hace falta otra ola con casos; sin ella el comparativo mira solo zonas y segmentos.
  const waves = eligible.filter((s) => s.id !== surveyId);

  if (!eligible.length) return <NoSurveyYet surveys={surveys} />;

  return (
    <form action={formAction} className={compact ? "space-y-4" : "space-y-5"}>
      {organizationId ? <input type="hidden" name="org" value={organizationId} /> : null}
      {returnTo ? <input type="hidden" name="volver" value={returnTo} /> : null}
      {defaultPoliticoId ? <input type="hidden" name="politico_ids" value={defaultPoliticoId} /> : null}
      {hideKind ? <input type="hidden" name="kind" value={defaultKind} /> : null}
      {writer === "missing" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--warning-soft)] p-4 text-sm text-[var(--warning)]">
          <strong className="font-semibold">Falta la clave de Gemini.</strong> Cargala como secreto
          de la función <code className="font-mono">ai</code> en Supabase.
        </div>
      ) : null}

      {writer === "local" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">
          <strong className="font-semibold text-[var(--foreground)]">Sin clave de Gemini.</strong>{" "}
          El informe se arma con una plantilla local sobre las mismas cifras agregadas. Sirve para
          ver el formato; el análisis interpretativo lo aporta el modelo.
        </div>
      ) : null}

      <Field
        label="Encuesta"
        hint="Solo aparecen las que tienen al menos 10 casos completados."
      >
        <Select name="survey_id" required value={surveyId} onChange={(e) => setSurveyId(e.target.value)}>
          <option value="" disabled>
            Elegir encuesta…
          </option>
          {eligible.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} — {formatNumber(s.completed)} casos
            </option>
          ))}
        </Select>
      </Field>

      {!hideKind ? (
        <Field label="Tipo de informe">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
            {(Object.keys(REPORT_KIND_LABEL) as ReportKind[]).map((k) => (
              <option key={k} value={k}>
                {REPORT_KIND_LABEL[k]} — {KIND_HINT[k]}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {kind === "comparativo" ? (
        <Field
          label="Comparar con"
          hint={
            waves.length
              ? "Otra ola del mismo monitor. Se comparan las preguntas con el mismo texto y se marca qué cambio supera el margen de error."
              : "No hay otra encuesta con 10 casos o más: el comparativo va a contrastar solo zonas y segmentos."
          }
        >
          <Select name="compare_id" defaultValue="" disabled={!waves.length}>
            <option value="">Sin otra ola: solo zonas y segmentos</option>
            {waves.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} — {formatNumber(s.completed)} casos
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Audiencia" hint="Opcional. A quién va dirigido el documento.">
        <Input
          name="audience"
          defaultValue={defaultAudience}
          placeholder="Intendencia y gabinete municipal"
        />
      </Field>

      <Field
        label="Foco del análisis"
        hint="Opcional. Qué querés que el informe mire con más detalle."
      >
        <Textarea
          name="focus"
          rows={compact ? 3 : 3}
          defaultValue={defaultFocus}
          placeholder="Prestar especial atención a la agenda de seguridad y a las diferencias entre zonas."
        />
      </Field>

      {!defaultPoliticoId && politicos.length ? (
        <Field
          label="Enviar al perfil político"
          hint="Opcional. El informe queda en la biblioteca y también en el perfil del político."
        >
          <Select name="politico_ids" defaultValue="">
            <option value="">No enviar todavía</option>
            {politicos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name || "Sin nombre"}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {state.error ? <FormMessage>{state.error}</FormMessage> : null}

      {!compact ? (
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          El documento incluye tapa fotográfica, gráficos de los agregados y descarga en PDF.
        </p>
      ) : null}

      <GenerateButton disabled={writer === "missing"} label={submitLabel} />
    </form>
  );
}

/**
 * Sin encuestas con 10 casos no hay informe de encuesta posible: en lugar de un
 * formulario vacío, muestra cuánto le falta a cada una.
 */
function NoSurveyYet({ surveys }: { surveys: { id: string; title: string; completed: number }[] }) {
  const closest = [...surveys].sort((a, b) => b.completed - a.completed).slice(0, 4);
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm">
      <p className="font-semibold text-[var(--foreground)]">Todavía no hay encuesta para informar</p>
      <p className="mt-1 text-[var(--muted)]">
        El informe de encuesta se habilita cuando una junta 10 casos completos, para no sacar conclusiones de muy pocas respuestas.
      </p>
      {closest.length ? (
        <ul className="mt-4 space-y-3">
          {closest.map((s) => (
            <li key={s.id}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate font-medium text-[var(--foreground)]">{s.title}</span>
                <span className="shrink-0 text-[var(--muted)] tabular-nums">{formatNumber(s.completed)} de 10</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.min(100, s.completed * 10)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[var(--muted)]">Este espacio no tiene encuestas todavía.</p>
      )}
    </div>
  );
}
