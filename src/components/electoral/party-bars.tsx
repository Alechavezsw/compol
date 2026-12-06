import { nro, pct1, pct2 } from "@/lib/electoral/format";
import type { Resumen } from "@/lib/electoral/agg";

/** Resultado por agrupación: barra proporcional al más votado, votos y % sobre positivos. */
export function PartyBars({ resumen, maxFilas = 12 }: { resumen: Resumen; maxFilas?: number }) {
  const filas = resumen.filas.slice(0, maxFilas);
  const resto = resumen.filas.slice(maxFilas);
  const max = Math.max(1, ...filas.map((f) => f.votos));
  const base = Math.max(1, resumen.votantes);
  return (
    <div>
      <ul className="space-y-3">
        {filas.map((f, i) => (
          <li key={f.partido.id}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ background: f.partido.color }} />
                <span className="truncate" title={f.partido.nombre}>
                  {f.partido.corto}
                </span>
                {i === 0 && f.votos > 0 ? (
                  <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--primary)] uppercase">
                    1.º
                  </span>
                ) : null}
              </p>
              <p className="shrink-0 text-sm tabular-nums">
                <span className="font-semibold text-[var(--foreground)]">{pct2(f.pct)}</span>
                <span className="ml-2 text-[var(--muted)]">{nro(f.votos)}</span>
              </p>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full"
                style={{ width: `${(f.votos / max) * 100}%`, background: f.partido.color }}
              />
            </div>
          </li>
        ))}
      </ul>
      {resto.length ? (
        <p className="mt-3 text-xs text-[var(--muted)]">
          Otras {resto.length} agrupaciones: {nro(resto.reduce((s, f) => s + f.votos, 0))} votos.
        </p>
      ) : null}
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4 text-sm">
        <div>
          <dt className="text-xs text-[var(--muted)]">En blanco</dt>
          <dd className="font-semibold tabular-nums">
            {nro(resumen.blancos)} <span className="font-normal text-[var(--muted)]">· {pct1((resumen.blancos / base) * 100)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted)]">Nulos</dt>
          <dd className="font-semibold tabular-nums">
            {nro(resumen.nulos)} <span className="font-normal text-[var(--muted)]">· {pct1((resumen.nulos / base) * 100)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted)]">Impugnados y recurridos</dt>
          <dd className="font-semibold tabular-nums">{nro(resumen.otros)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[11px] text-[var(--muted)]">
        Los porcentajes de las agrupaciones son sobre votos positivos ({nro(resumen.positivos)}); los de blancos y nulos, sobre los votos emitidos ({nro(resumen.votantes)}).
      </p>
    </div>
  );
}
