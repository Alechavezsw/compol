import type { CargoId, ElectionIndexItem } from "./types";

/** Id especial de la elección provincial 2023 (sin detalle por mesa). */
export const ELECCION_PROVINCIAL = "2023-provincial";

type SearchParams = Record<string, string | string[] | undefined>;

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type Seleccion = {
  /** Id de la elección elegida (con detalle por mesa o la provincial). */
  eleccion: string;
  cargo: CargoId;
};

/**
 * Lee `?e=` y `?c=` de la URL y los valida contra lo que existe: un valor viejo o
 * inventado cae a la elección más reciente en vez de romper la página.
 */
export function leerSeleccion(
  sp: SearchParams,
  indice: ElectionIndexItem[],
  opciones: { permitirProvincial?: boolean } = {},
): Seleccion & { item: ElectionIndexItem | null } {
  const pedido = uno(sp.e);
  if (opciones.permitirProvincial && pedido === ELECCION_PROVINCIAL) {
    return { eleccion: ELECCION_PROVINCIAL, cargo: "diputados", item: null };
  }
  const item = indice.find((i) => i.id === pedido) ?? indice[indice.length - 1];
  const cargoPedido = uno(sp.c);
  const cargo =
    item.cargos.find((c) => c.id === cargoPedido)?.id ??
    item.cargos.find((c) => c.id === "diputados")?.id ??
    item.cargos[0].id;
  return { eleccion: item.id, cargo, item };
}

/** Arma la query `?e=…&c=…` para conservar la selección entre páginas. */
export function querySeleccion(eleccion: string, cargo: CargoId): string {
  return `?e=${encodeURIComponent(eleccion)}&c=${encodeURIComponent(cargo)}`;
}
