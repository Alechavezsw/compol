import { agrupar, cargoPrincipal, espacioGanador, mapaCircuitoADepto, pctEspacios } from "@/lib/electoral/agg";
import { ESPACIOS, ESPACIO_ORDEN } from "@/lib/electoral/espacios";
import { fechaCorta, nro, pct1, pct2 } from "@/lib/electoral/format";
import { PROVINCIAL_2023, pctProvincial } from "@/lib/electoral/provincial-2023";
import type { CargoId, ElectionRaw, EspacioKey, Territorio } from "@/lib/electoral/types";

export type AlcanceHistorial =
  | { tipo: "provincia" }
  | { tipo: "depto"; id: number; slug: string }
  | { tipo: "circuito"; id: string };

type Fila = {
  clave: string;
  fecha: string;
  nombre: string;
  cargo: string;
  electores: number | null;
  participacion: number | null;
  ganador: EspacioKey | null;
  ganadorNombre: string | null;
  espacios: Record<EspacioKey, number> | null;
  nota?: string;
};

/**
 * Historial de un punto del territorio a través de todas las elecciones con datos.
 * Los circuitos son estables entre elecciones (los números de mesa no), por eso la
 * comparación se hace a nivel provincia, departamento o circuito.
 */
export function HistorialTerritorio({
  elecciones,
  t,
  alcance,
  cargoPreferido,
}: {
  elecciones: ElectionRaw[];
  t: Territorio;
  alcance: AlcanceHistorial;
  cargoPreferido: CargoId;
}) {
  const depto = mapaCircuitoADepto(t);
  const filas: Fila[] = [];

  for (const e of elecciones) {
    const cargoId = cargoPrincipal(e, cargoPreferido);
    if (!cargoId) continue;
    const cargo = e.cargos.find((c) => c.id === cargoId)!;
    const r = agrupar(e, cargoId, (m) => {
      if (alcance.tipo === "provincia") return "x";
      if (alcance.tipo === "depto") return depto.get(m[1]) === alcance.id ? "x" : null;
      return m[1] === alcance.id ? "x" : null;
    }).get("x");
    if (!r) continue;
    filas.push({
      clave: e.id,
      fecha: e.fecha,
      nombre: e.nombre,
      cargo: cargo.label,
      electores: r.electores,
      participacion: r.participacion,
      ganador: espacioGanador(r),
      ganadorNombre: r.ganador?.partido.corto ?? null,
      espacios: pctEspacios(r),
    });
  }

  if (alcance.tipo !== "circuito") {
    const ganador =
      alcance.tipo === "provincia"
        ? [...PROVINCIAL_2023.lemas].sort((a, b) => b.votos - a.votos)[0].espacio
        : (PROVINCIAL_2023.ganadorPorDepto[alcance.slug] ?? null);
    const lemas = alcance.tipo === "provincia" ? PROVINCIAL_2023.lemas : null;
    filas.push({
      clave: PROVINCIAL_2023.id,
      fecha: PROVINCIAL_2023.fecha,
      nombre: PROVINCIAL_2023.nombre,
      cargo: "Gobernador",
      electores: alcance.tipo === "provincia" ? PROVINCIAL_2023.electoresRegistrados : null,
      participacion:
        alcance.tipo === "provincia" ? (PROVINCIAL_2023.votantes / PROVINCIAL_2023.electoresRegistrados) * 100 : null,
      ganador,
      ganadorNombre: ganador ? ESPACIOS[ganador].label : null,
      espacios: lemas
        ? ESPACIO_ORDEN.reduce(
            (acc, k) => ({ ...acc, [k]: pctProvincial(lemas.filter((l) => l.espacio === k).reduce((s, l) => s + l.votos, 0)) }),
            {} as Record<EspacioKey, number>,
          )
        : null,
      nota: alcance.tipo === "provincia" ? "Sistema de lemas" : "Solo ganador del departamento",
    });
  }

  filas.sort((a, b) => a.fecha.localeCompare(b.fecha));

  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[820px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
            <th scope="col" className="px-3 py-2.5">Elección</th>
            <th scope="col" className="px-3 py-2.5 text-right">Padrón</th>
            <th scope="col" className="px-3 py-2.5 text-right">Particip.</th>
            <th scope="col" className="px-3 py-2.5">Más votado</th>
            {ESPACIO_ORDEN.map((k) => (
              <th key={k} scope="col" className="px-3 py-2.5 text-right">
                <span aria-hidden className="mr-1 inline-block size-2 rounded-full" style={{ background: ESPACIOS[k].color }} />
                {ESPACIOS[k].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.clave} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
              <td className="px-3 py-2.5">
                <span className="font-semibold">{f.nombre}</span>
                <span className="block text-xs text-[var(--muted)]">
                  {fechaCorta(f.fecha)} · {f.cargo}
                  {f.nota ? ` · ${f.nota}` : ""}
                </span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.electores)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct1(f.participacion)}</td>
              <td className="px-3 py-2.5">
                {f.ganador ? (
                  <span className="inline-flex items-center gap-2 font-medium">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: ESPACIOS[f.ganador].color }} />
                    {f.ganadorNombre}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              {ESPACIO_ORDEN.map((k) => (
                <td
                  key={k}
                  className={`px-3 py-2.5 text-right tabular-nums ${f.ganador === k ? "font-semibold" : "text-[var(--muted)]"}`}
                  style={f.ganador === k ? { background: `color-mix(in oklab, ${ESPACIOS[k].color} 16%, transparent)` } : undefined}
                >
                  {f.espacios ? pct2(f.espacios[k]) : "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
