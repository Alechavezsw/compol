/**
 * Datos para el mapa de San Juan: qué color y qué detalle lleva cada departamento según
 * lo que se esté mirando (resultado de una elección, municipales, etc.). Son funciones
 * puras; el dibujo está en components/electoral/mapa-san-juan.tsx.
 */
import type { Resumen } from "./agg";
import { ESPACIOS } from "./espacios";
import { nro, pct1, puntos } from "./format";
import {
  CARGOS_MUNICIPALES,
  INTENDENTES_2023,
  resumirMunicipal,
  type CargoMunicipalId,
  type MunicipalesRaw,
} from "./municipales";
import type { Proyeccion } from "./proyeccion";
import type { EspacioKey, Territorio } from "./types";

/** Casco urbano del Gran San Juan: el mapa lo acerca en un encuadre aparte. Coincide con mapa.json. */
export const GRAN_SAN_JUAN: readonly string[] = ["capital", "rawson", "rivadavia", "chimbas", "santa-lucia"];

export type MapaDepto = {
  /** Color de relleno (cualquier color CSS). */
  fill: string;
  /** Intensidad del relleno (0–1); sirve para sombrear por margen o por valor. */
  opacidad?: number;
  /** Texto principal del recuadro (por defecto, el nombre del departamento). */
  titulo?: string;
  lineas?: { k: string; v: string; color?: string }[];
  href?: string;
};

export type MapaDatos = {
  datos: Record<string, MapaDepto>;
  leyenda: { color: string; label: string }[];
};

/** Más margen de victoria = color más intenso; las victorias ajustadas se ven más claras. */
export function opacidadPorMargen(margen: number | null, techo = 30): number {
  const m = margen === null || !Number.isFinite(margen) ? 0 : margen;
  return 0.42 + 0.58 * Math.min(1, Math.max(0, m / techo));
}

/** Mapa de una elección con datos por mesa: el departamento se pinta con el color de quien ganó. */
export function mapaDeResultados(
  t: Territorio,
  porDepto: Map<number, Resumen>,
  hrefDe: (slug: string) => string,
): MapaDatos {
  const datos: Record<string, MapaDepto> = {};
  const ganados = new Map<string, { color: string; label: string; n: number }>();
  for (const d of t.departamentos) {
    const r = porDepto.get(d.id);
    if (!r?.ganador) continue;
    const g = r.ganador;
    datos[d.slug] = {
      fill: g.partido.color,
      opacidad: opacidadPorMargen(r.margen),
      titulo: d.nombre,
      lineas: [
        { k: "Más votado", v: `${g.partido.corto} · ${pct1(g.pct)}`, color: g.partido.color },
        ...(r.segundo ? [{ k: "Segundo", v: `${r.segundo.partido.corto} · ${pct1(r.segundo.pct)}`, color: r.segundo.partido.color }] : []),
        { k: "Margen", v: puntos(r.margen) },
        { k: "Padrón", v: nro(r.electores) },
        { k: "Participación", v: pct1(r.participacion) },
      ],
      href: hrefDe(d.slug),
    };
    const clave = String(g.partido.id);
    const previo = ganados.get(clave);
    ganados.set(clave, { color: g.partido.color, label: g.partido.corto, n: (previo?.n ?? 0) + 1 });
  }
  const leyenda = [...ganados.values()]
    .sort((a, b) => b.n - a.n)
    .map((x) => ({ color: x.color, label: `${x.label} (${x.n})` }));
  return { datos, leyenda };
}

/** Mapa de la elección provincial de 2023 (gobernador): ganador de cada departamento. */
export function mapaProvincial(
  t: Territorio,
  ganadorPorDepto: Record<string, EspacioKey>,
  nombres: Record<EspacioKey, string>,
): MapaDatos {
  const datos: Record<string, MapaDepto> = {};
  const n: Partial<Record<EspacioKey, number>> = {};
  for (const d of t.departamentos) {
    const g = ganadorPorDepto[d.slug];
    if (!g) continue;
    n[g] = (n[g] ?? 0) + 1;
    datos[d.slug] = {
      fill: ESPACIOS[g].color,
      titulo: d.nombre,
      lineas: [{ k: "Ganó", v: nombres[g], color: ESPACIOS[g].color }],
    };
  }
  const leyenda = (Object.keys(n) as EspacioKey[])
    .sort((a, b) => (n[b] ?? 0) - (n[a] ?? 0))
    .map((k) => ({ color: ESPACIOS[k].color, label: `${nombres[k]} (${n[k]})` }));
  return { datos, leyenda };
}

/** Mapa de las municipales: frente más votado de cada departamento en el cargo elegido. */
export function mapaDeMunicipales(
  t: Territorio,
  m: MunicipalesRaw,
  cargo: CargoMunicipalId,
  hrefDe: (slug: string) => string,
  /** Líneas adicionales por departamento (por ejemplo, las bancas del Concejo). */
  extra: Record<string, { k: string; v: string }[]> = {},
): MapaDatos {
  const datos: Record<string, MapaDepto> = {};
  const ganados = new Map<string, { color: string; label: string; n: number }>();
  const etiqueta = CARGOS_MUNICIPALES.find((c) => c.id === cargo)?.singular ?? "";
  for (const d of t.departamentos) {
    const c = m.departamentos[d.slug]?.[cargo];
    if (!c) continue;
    const r = resumirMunicipal(c);
    if (!r.ganadora) continue;
    const color = ESPACIOS[r.ganadora.espacio].color;
    datos[d.slug] = {
      fill: color,
      opacidad: opacidadPorMargen(r.margen, 30),
      titulo: d.nombre,
      lineas: [
        ...(cargo === "intendente" ? [{ k: "Intendente", v: INTENDENTES_2023[d.slug] ?? r.electo?.candidato ?? "—" }] : []),
        { k: cargo === "intendente" ? "Frente" : "Más votado", v: `${r.ganadora.corto} · ${pct1(r.ganadora.pct)}`, color },
        ...(r.segunda
          ? [{ k: "Segundo", v: `${r.segunda.corto} · ${pct1(r.segunda.pct)}`, color: ESPACIOS[r.segunda.espacio].color }]
          : []),
        { k: "Margen", v: puntos(r.margen) },
        { k: "Votos válidos", v: nro(r.positivos) },
        ...(extra[d.slug] ?? []),
      ],
      href: hrefDe(d.slug),
    };
    const previo = ganados.get(r.ganadora.nombre);
    ganados.set(r.ganadora.nombre, { color, label: r.ganadora.corto, n: (previo?.n ?? 0) + 1 });
  }
  const leyenda = [...ganados.values()]
    .sort((a, b) => b.n - a.n)
    .map((x) => ({ color: x.color, label: `${x.label} (${x.n} ${etiqueta.toLowerCase().includes("intendente") ? "intendencias" : "departamentos"})` }));
  return { datos, leyenda };
}

/**
 * Mapa de la proyección: cada departamento se pinta con el espacio favorito y la intensidad indica la
 * probabilidad de que gane (los más disputados se ven claros).
 */
export function mapaDeProyeccion(p: Proyeccion, hrefDe: (slug: string) => string): MapaDatos {
  const datos: Record<string, MapaDepto> = {};
  const ganados = new Map<EspacioKey, number>();
  for (const d of p.deptos) {
    const color = ESPACIOS[d.lider].color;
    const control = d.bancas?.control ?? null;
    datos[d.slug] = {
      fill: color,
      // Con menos de 40 % de probabilidad casi no hay favorito; con 95 % o más, color pleno.
      opacidad: 0.4 + 0.6 * Math.min(1, Math.max(0, (d.probLider - 40) / 55)),
      titulo: d.nombre,
      lineas: [
        { k: "Favorito", v: `${ESPACIOS[d.lider].label} · ${pct1(d.proy[d.lider])}`, color },
        { k: "Segundo", v: `${ESPACIOS[d.segundo].label} · ${pct1(d.proy[d.segundo])}`, color: ESPACIOS[d.segundo].color },
        { k: "Probabilidad", v: `${Math.round(d.probLider)} %` },
        ...(d.ganador2023 ? [{ k: "Intendente 2023", v: ESPACIOS[d.ganador2023].label, color: ESPACIOS[d.ganador2023].color }] : []),
        ...(d.bancas ? [{ k: `Concejo (${d.bancas.total})`, v: control ? `Mayoría ${ESPACIOS[control].label}` : "Sin mayoría propia" }] : []),
      ],
      href: hrefDe(d.slug),
    };
    ganados.set(d.lider, (ganados.get(d.lider) ?? 0) + 1);
  }
  const leyenda = [...ganados.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ color: ESPACIOS[k].color, label: `${ESPACIOS[k].label} (${n})` }));
  return { datos, leyenda };
}

/** Mapa de ubicación: un departamento resaltado y el resto en gris, navegables. */
export function mapaDeUbicacion(t: Territorio, actual: string, hrefDe: (slug: string) => string): MapaDatos {
  const datos: Record<string, MapaDepto> = {};
  for (const d of t.departamentos) {
    datos[d.slug] = {
      fill: d.slug === actual ? "var(--primary)" : "var(--border)",
      opacidad: d.slug === actual ? 0.9 : 0.75,
      titulo: d.nombre,
      href: d.slug === actual ? undefined : hrefDe(d.slug),
    };
  }
  return { datos, leyenda: [] };
}
