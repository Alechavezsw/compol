import { indiceGanador, votosPorPartido, type Resumen } from "./agg";
import type { ElectionCargoRaw } from "./types";

/** Fila genérica de las tablas de resultados (departamento, distrito o mesa). */
export type FilaTabla = {
  id: string;
  /** Si hay `href`, el nombre es un enlace al siguiente nivel (departamento → distrito → mesa). */
  href?: string;
  nombre: string;
  sub?: string;
  electores: number;
  mesas?: number;
  participacion: number | null;
  escrutada: boolean;
  positivos: number;
  /** Votos por partido, en el orden de `partidos` del cargo. */
  votos: number[];
  /** Índice en `partidos` del más votado. */
  ganador: number | null;
  margen: number | null;
};

export function filaDeResumen(
  base: { id: string; href?: string; nombre: string; sub?: string },
  r: Resumen,
  cargo: ElectionCargoRaw,
): FilaTabla {
  return {
    ...base,
    electores: r.electores,
    mesas: r.mesas,
    participacion: r.participacion,
    // Un grupo cuenta como escrutado si al menos una de sus mesas lo está.
    escrutada: r.mesasEscrutadas > 0,
    positivos: r.positivos,
    votos: votosPorPartido(r, cargo),
    ganador: indiceGanador(r, cargo),
    margen: r.margen,
  };
}

import type { MesaFila } from "./agg";

/** Fila de una mesa: el margen se calcula entre las dos agrupaciones más votadas de esa mesa. */
export function filaDeMesa(m: MesaFila): FilaTabla {
  const orden = [...m.votos].sort((a, b) => b - a);
  const margen = m.positivos > 0 ? ((orden[0] - (orden[1] ?? 0)) / m.positivos) * 100 : null;
  return {
    id: String(m.mesa),
    nombre: `Mesa ${m.mesa}`,
    sub: m.local ?? undefined,
    electores: m.electores,
    participacion: m.participacion,
    escrutada: m.escrutada,
    positivos: m.positivos,
    votos: m.votos,
    ganador: m.ganador,
    margen,
  };
}
