import "server-only";
import { getEleccionesCompletas, getTerritorio } from "./data";
import {
  analizarZonas,
  bandas,
  contarClases,
  movimientoMedio,
  resumenProvincial,
  type Banda,
  type ResumenClases,
  type ResumenProvincial,
  type Zona,
} from "./zonas";

/** Elecciones nacionales con cargo de diputados: son las que se comparan zona por zona. */
const ELECCIONES = ["2021-generales", "2023-generales", "2025-legislativas"];

export type AnalisisZonas = {
  /** Etiquetas de las elecciones comparadas, de la más antigua a la más reciente. */
  elecciones: { id: string; label: string; fecha: string }[];
  deptos: Zona[];
  circuitos: Zona[];
  provincia: ResumenProvincial | null;
  clasesCircuitos: ResumenClases;
  clasesDeptos: ResumenClases;
  bandasDeptos: Banda[];
  bandasCircuitos: Banda[];
  padronCircuitos: number;
  movimientoMedio: number | null;
};

let cache: Promise<AnalisisZonas> | null = null;

/** Los resultados son estáticos: el análisis se calcula una vez por proceso. */
export function cargarZonas(): Promise<AnalisisZonas> {
  cache ??= (async () => {
    const t = getTerritorio();
    const elecciones = await getEleccionesCompletas(ELECCIONES);
    const deptos = analizarZonas(elecciones, t, "departamento");
    const circuitos = analizarZonas(elecciones, t, "circuito");
    return {
      elecciones: elecciones
        .slice()
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((e) => ({ id: e.id, label: e.nombre, fecha: e.fecha })),
      deptos,
      circuitos,
      provincia: resumenProvincial(deptos),
      clasesCircuitos: contarClases(circuitos),
      clasesDeptos: contarClases(deptos),
      bandasDeptos: bandas(deptos),
      bandasCircuitos: bandas(circuitos),
      padronCircuitos: circuitos.reduce((s, z) => s + z.electores, 0),
      movimientoMedio: movimientoMedio(circuitos),
    };
  })();
  // Si falla la carga, que el próximo pedido pueda reintentar.
  cache.catch(() => {
    cache = null;
  });
  return cache;
}
