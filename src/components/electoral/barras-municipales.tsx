import { ESPACIOS } from "@/lib/electoral/espacios";
import { nro, pct1, pct2 } from "@/lib/electoral/format";
import type { ResumenMunicipal } from "@/lib/electoral/municipales";

/**
 * Resultado por agrupación (frente) de las municipales: barra proporcional a la más votada,
 * votos y % sobre positivos, y debajo cómo se repartió cada frente entre sus listas internas.
 */
export function BarrasMunicipales({ resumen }: { resumen: ResumenMunicipal }) {
  const max = Math.max(1, ...resumen.agrupaciones.map((a) => a.votos));
  const emitidos = Math.max(1, resumen.totales);
  return (
    <div>
      <ul className="space-y-4">
        {resumen.agrupaciones.map((a, i) => {
          const color = ESPACIOS[a.espacio].color;
          const subs = [...a.subs].filter((s) => s.votos > 0).sort((x, y) => y.votos - x.votos);
          return (
            <li key={a.nombre}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[var(--foreground)]">
                  <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ background: color }} />
                  <span title={a.nombre}>{a.corto}</span>
                  {i === 0 && a.votos > 0 ? (
                    <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--primary)] uppercase">
                      1.º
                    </span>
                  ) : null}
                </p>
                <p className="shrink-0 text-sm tabular-nums">
                  <span className="font-semibold text-[var(--foreground)]">{pct2(a.pct)}</span>
                  <span className="ml-2 text-[var(--muted)]">{nro(a.votos)}</span>
                </p>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div className="h-full rounded-full" style={{ width: `${(a.votos / max) * 100}%`, background: color }} />
              </div>
              {subs.length > 1 || (subs.length === 1 && subs[0].nombre !== a.corto && subs[0].nombre !== "FIT-U") ? (
                <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted)]">
                  {subs.map((s) => (
                    <span key={s.nombre} className="tabular-nums">
                      {s.nombre} <span className="font-semibold text-[var(--foreground)]">{pct1((s.votos / Math.max(1, resumen.positivos)) * 100)}</span>
                    </span>
                  ))}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4 text-sm">
        <div>
          <dt className="text-xs text-[var(--muted)]">En blanco</dt>
          <dd className="font-semibold tabular-nums">
            {nro(resumen.blancos)} <span className="font-normal text-[var(--muted)]">· {pct1((resumen.blancos / emitidos) * 100)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted)]">Nulos</dt>
          <dd className="font-semibold tabular-nums">
            {nro(resumen.nulos)} <span className="font-normal text-[var(--muted)]">· {pct1((resumen.nulos / emitidos) * 100)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted)]">Votos emitidos</dt>
          <dd className="font-semibold tabular-nums">{nro(resumen.totales)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[11px] text-[var(--muted)]">
        Los porcentajes de las agrupaciones son sobre votos positivos ({nro(resumen.positivos)}); los de blancos y nulos, sobre los votos emitidos.
      </p>
    </div>
  );
}
