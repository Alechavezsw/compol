"use client";

import { useState, useTransition } from "react";
import { ArrowUp, Loader2, Sparkles, Wand2 } from "lucide-react";
import { consultarProyeccionAction } from "@/app/cliente/electoral/proyecciones/actions";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Turno = { pregunta: string | null; respuesta?: string; fuente?: string; error?: string };

/**
 * «Preguntale a la proyección»: la IA lee el escenario que se está viendo (el servidor lo recalcula con los
 * parámetros de la URL) y lo interpreta. Sin clave de IA se responde con una lectura automática de las cifras.
 */
export function PreguntaProyeccion({
  query,
  conModelo,
  sugerencias,
}: {
  /** Parámetros de la URL del escenario (sin el «?»). */
  query: string;
  conModelo: boolean;
  sugerencias: string[];
}) {
  const [texto, setTexto] = useState("");
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [pendiente, empezar] = useTransition();

  function consultar(pregunta: string | null) {
    const q = pregunta?.trim() || null;
    if (pendiente) return;
    setTexto("");
    setTurnos((prev) => [...prev, { pregunta: q }]);
    empezar(async () => {
      const r = await consultarProyeccionAction({ query, pregunta: q });
      setTurnos((prev) =>
        prev.map((t, i) =>
          i === prev.length - 1 ? (r.ok ? { ...t, respuesta: r.answer, fuente: r.source } : { ...t, error: r.error }) : t,
        ),
      );
    });
  }

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-[color-mix(in_oklab,var(--accent)_28%,var(--border))] bg-[linear-gradient(135deg,color-mix(in_oklab,var(--accent-soft)_70%,var(--surface)),var(--surface)_55%)] p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-[0_10px_22px_-12px_var(--accent)]">
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]">Lectura con IA</h3>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {conModelo
                ? "Gemini interpreta este escenario: no calcula las cifras, las lee, las compara y señala los riesgos."
                : "Sin clave de Gemini: se responde con una lectura automática de las cifras, sin interpretación."}
            </p>
          </div>
        </div>
        <Button type="button" onClick={() => consultar(null)} disabled={pendiente}>
          {pendiente && turnos[turnos.length - 1]?.pregunta === null ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          Generar lectura
        </Button>
      </div>

      {turnos.length ? (
        <div className="relative mt-5 max-h-[520px] space-y-4 overflow-y-auto pr-1" aria-live="polite">
          {turnos.map((t, i) => (
            <div key={i} className="animate-rise space-y-2">
              {t.pregunta ? (
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[var(--primary)] px-3.5 py-2 text-sm text-[var(--primary-fg)]">{t.pregunta}</p>
              ) : null}
              <div className="max-w-[95%] rounded-2xl rounded-bl-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm">
                {t.respuesta ? (
                  <>
                    <div className="[&_p]:my-1.5 [&_ul]:my-1.5 [&>div]:text-sm">
                      <Markdown>{t.respuesta}</Markdown>
                    </div>
                    {t.fuente ? (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
                        <Sparkles className="size-3" />
                        {t.fuente}
                      </p>
                    ) : null}
                  </>
                ) : t.error ? (
                  <p className="text-[var(--danger)]">{t.error}</p>
                ) : (
                  <p className="inline-flex items-center gap-2 text-[var(--muted)]">
                    <Loader2 className="size-4 animate-spin" />
                    Leyendo la proyección…
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative mt-4 flex flex-wrap gap-2">
          {sugerencias.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => consultar(s)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--foreground)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="relative mt-4 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim().length >= 4) consultar(texto);
        }}
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={400}
          aria-label="Pregunta sobre la proyección"
          placeholder="¿Cómo queda Rawson?"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_oklab,var(--accent)_16%,transparent)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={pendiente || texto.trim().length < 4}
          aria-label="Preguntar"
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white transition-all disabled:opacity-40",
            !pendiente && texto.trim().length >= 4 && "hover:-translate-y-0.5",
          )}
        >
          {pendiente ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
        </button>
      </form>
      <p className="relative mt-2 text-[11px] text-[var(--muted)]">
        Para probar otro escenario, cambialo arriba y recalculá: la IA siempre lee lo que se ve en pantalla.
      </p>
    </div>
  );
}
