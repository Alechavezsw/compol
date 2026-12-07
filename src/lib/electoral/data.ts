import "server-only";
import indiceJson from "@/data/electoral/san-juan/elecciones.json";
import territorioJson from "@/data/electoral/san-juan/territorio.json";
import type { MunicipalesRaw } from "./municipales";
import type { Circuito, Departamento, ElectionIndexItem, ElectionRaw, Territorio } from "./types";

/**
 * Datos públicos (resultados provisorios por mesa de la DINE): viven en el
 * repositorio como JSON estático, no tocan la base de datos y funcionan igual en
 * modo demo. Cada elección se carga a pedido para no inflar las demás páginas.
 */
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  "2021-paso": () => import("@/data/electoral/san-juan/e-2021-paso.json"),
  "2021-generales": () => import("@/data/electoral/san-juan/e-2021-generales.json"),
  "2023-generales": () => import("@/data/electoral/san-juan/e-2023-generales.json"),
  "2023-balotaje": () => import("@/data/electoral/san-juan/e-2023-balotaje.json"),
  "2025-legislativas": () => import("@/data/electoral/san-juan/e-2025-legislativas.json"),
};

const indice = (indiceJson as unknown as ElectionIndexItem[])
  .slice()
  .sort((a, b) => a.fecha.localeCompare(b.fecha));
const territorio = territorioJson as unknown as Territorio;

const cache = new Map<string, Promise<ElectionRaw>>();

/** Elecciones disponibles, de la más antigua a la más reciente. */
export function getIndice(): ElectionIndexItem[] {
  return indice;
}

/** La más reciente (la que se muestra por defecto). */
export function getEleccionReciente(): ElectionIndexItem {
  return indice[indice.length - 1];
}

export function getTerritorio(): Territorio {
  return territorio;
}

export function getDepartamentoPorSlug(slug: string): Departamento | null {
  return territorio.departamentos.find((d) => d.slug === slug) ?? null;
}

export function getCircuito(id: string): Circuito | null {
  return territorio.circuitos.find((c) => c.id === id) ?? null;
}

export function getCircuitosDe(deptoId: number): Circuito[] {
  return territorio.circuitos.filter((c) => c.depto === deptoId);
}

export function getEleccion(id: string): Promise<ElectionRaw | null> {
  const loader = LOADERS[id];
  if (!loader) return Promise.resolve(null);
  let hit = cache.get(id);
  if (!hit) {
    hit = loader().then((m) => m.default as ElectionRaw);
    cache.set(id, hit);
  }
  return hit;
}

let municipales: Promise<MunicipalesRaw> | null = null;

/** Elecciones municipales del 14 de mayo de 2023 (resultados por departamento, no por mesa). */
export function getMunicipales(): Promise<MunicipalesRaw> {
  municipales ??= import("@/data/electoral/san-juan/municipales-2023.json").then((m) => m.default as unknown as MunicipalesRaw);
  return municipales;
}

export async function getEleccionesCompletas(ids?: string[]): Promise<ElectionRaw[]> {
  const wanted = ids ?? indice.map((i) => i.id);
  const all = await Promise.all(wanted.map((id) => getEleccion(id)));
  return all.filter((e): e is ElectionRaw => e !== null);
}
