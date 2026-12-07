"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { nro, pct1, puntos } from "@/lib/electoral/format";
import type { FilaTabla } from "@/lib/electoral/tabla";


type Partido = { corto: string; color: string };
type Columna = "nombre" | "electores" | "mesas" | "participacion" | "margen" | `p${number}`;

/** Cuántas agrupaciones tienen columna propia; el resto se junta en "Otros". */
const COLUMNAS_PARTIDO = 4;

function valor(f: FilaTabla, col: Columna, relativo: boolean, cols: number): number | string {
  if (col === "nombre") return f.nombre;
  if (col === "electores") return f.electores;
  if (col === "mesas") return f.mesas ?? 0;
  if (col === "participacion") return f.participacion ?? -1;
  if (col === "margen") return f.margen ?? -1;
  const i = Number(col.slice(1));
  const v = i >= cols ? f.votos.slice(cols).reduce((s, x) => s + x, 0) : (f.votos[i] ?? 0);
  return relativo ? (f.positivos > 0 ? v / f.positivos : 0) : v;
}

/**
 * Tabla de resultados con buscador, orden por columna y vista absoluta/relativa.
 * Sirve para los tres niveles: departamentos, distritos (circuitos) y mesas.
 */
export function TablaResultados({
  filas,
  partidos,
  entidad,
  mostrarMesas = true,
  ordenInicial = { col: "electores", dir: "desc" },
  etiquetaBuscador,
}: {
  filas: FilaTabla[];
  partidos: Partido[];
  entidad: string;
  mostrarMesas?: boolean;
  ordenInicial?: { col: Columna; dir: "asc" | "desc" };
  etiquetaBuscador?: string;
}) {
  const [q, setQ] = useState("");
  const [relativo, setRelativo] = useState(true);
  const [orden, setOrden] = useState(ordenInicial);
  const cols = Math.min(COLUMNAS_PARTIDO, partidos.length);
  const hayOtros = partidos.length > cols;

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    const base = t
      ? filas.filter((f) => `${f.nombre} ${f.sub ?? ""} ${f.id}`.toLowerCase().includes(t))
      : filas.slice();
    base.sort((a, b) => {
      const va = valor(a, orden.col, relativo, cols);
      const vb = valor(b, orden.col, relativo, cols);
      const r = typeof va === "string" || typeof vb === "string" ? String(va).localeCompare(String(vb), "es", { numeric: true }) : va - vb;
      return orden.dir === "asc" ? r : -r;
    });
    return base;
  }, [filas, q, orden, relativo, cols]);

  const ordenar = (col: Columna) =>
    setOrden((o) => (o.col === col ? { col, dir: o.dir === "asc" ? "desc" : "asc" } : { col, dir: col === "nombre" ? "asc" : "desc" }));

  // Función (no componente): si fuera un componente definido acá, se remontaría en cada render y el botón perdería el foco.
  const th = (col: Columna, children: React.ReactNode, className?: string) => {
    const activa = orden.col === col;
    return (
      <th
        key={col}
        scope="col"
        aria-sort={activa ? (orden.dir === "asc" ? "ascending" : "descending") : "none"}
        className={cn("px-3 py-2.5 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase", className)}
      >
        <button
          type="button"
          onClick={() => ordenar(col)}
          className="inline-flex items-center gap-1 rounded-md hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
        >
          {children}
          {activa ? orden.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
        </button>
      </th>
    );
  };

  const celda = (v: number, positivos: number) => (relativo ? pct1(positivos > 0 ? (v / positivos) * 100 : null) : nro(v));

  return (
    <div>
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3 pb-4">
        <label className="relative block w-full max-w-xs">
          <span className="sr-only">{etiquetaBuscador ?? `Buscar ${entidad.toLowerCase()}`}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={etiquetaBuscador ?? `Buscar ${entidad.toLowerCase()}…`}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--primary)_25%,transparent)]"
          />
        </label>
        <div role="group" aria-label="Forma de mostrar los votos" className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 text-sm font-semibold">
          {[
            { v: false, l: "Absoluto" },
            { v: true, l: "Relativo" },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              aria-pressed={relativo === o.v}
              onClick={() => setRelativo(o.v)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 transition-colors",
                relativo === o.v ? "bg-[var(--surface)] text-[var(--primary)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]",
              )}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left">
              {th("nombre", entidad)}
              {th("electores", "Padrón", "text-right")}
              {mostrarMesas ? th("mesas", "Mesas", "text-right") : null}
              {th("participacion", "Particip.", "text-right")}
              <th scope="col" className="px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Más votado</th>
              {th("margen", "Margen", "text-right")}
              {partidos.slice(0, cols).map((p, i) =>
                th(
                  `p${i}`,
                  <>
                    <span aria-hidden className="mr-1 inline-block size-2 rounded-full" style={{ background: p.color }} />
                    {p.corto}
                  </>,
                  "text-right",
                ),
              )}
              {hayOtros ? th(`p${cols}`, "Otros", "text-right") : null}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => {
              const g = f.ganador !== null ? partidos[f.ganador] : null;
              return (
                <tr key={f.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                  <td className="px-3 py-2.5">
                    {f.href ? (
                      <Link href={f.href} className="group inline-flex items-center gap-1 font-semibold text-[var(--foreground)] hover:text-[var(--primary)]">
                        {f.nombre}
                        <ChevronRight className="size-3.5 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    ) : (
                      <span className="font-semibold">{f.nombre}</span>
                    )}
                    {f.sub ? <span className="block max-w-[260px] truncate text-xs text-[var(--muted)]" title={f.sub}>{f.sub}</span> : null}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.electores)}</td>
                  {mostrarMesas ? <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.mesas)}</td> : null}
                  <td className="px-3 py-2.5 text-right tabular-nums">{f.escrutada ? pct1(f.participacion) : "—"}</td>
                  <td className="px-3 py-2.5">
                    {!f.escrutada ? (
                      <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)]">Sin escrutar</span>
                    ) : g ? (
                      <span className="inline-flex items-center gap-2 font-medium">
                        <span aria-hidden className="size-2.5 rounded-full" style={{ background: g.color }} />
                        {g.corto}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">{f.escrutada ? puntos(f.margen) : "—"}</td>
                  {partidos.slice(0, cols).map((p, i) => (
                    <td
                      key={p.corto}
                      className={cn("px-3 py-2.5 text-right tabular-nums", f.ganador === i && f.escrutada && "font-semibold")}
                      style={f.ganador === i && f.escrutada ? { background: `color-mix(in oklab, ${p.color} 16%, transparent)` } : undefined}
                    >
                      {f.escrutada ? celda(f.votos[i] ?? 0, f.positivos) : "—"}
                    </td>
                  ))}
                  {hayOtros ? (
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">
                      {f.escrutada ? celda(f.votos.slice(cols).reduce((s, x) => s + x, 0), f.positivos) : "—"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {visibles.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-3 py-10 text-center text-sm text-[var(--muted)]">
                  Ningún resultado para “{q}”.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]" aria-live="polite">
        Mostrando {nro(visibles.length)} de {nro(filas.length)} {entidad.toLowerCase()}
        {filas.length === 1 ? "" : "s"}. {relativo ? "Porcentajes sobre votos positivos." : "Votos positivos por agrupación."}
      </p>
    </div>
  );
}
