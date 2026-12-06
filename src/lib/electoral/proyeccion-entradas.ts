/**
 * Arma las entradas del modelo de proyección a partir de los resultados cargados (puro: no lee archivos,
 * así se prueba con los mismos JSON que usa la aplicación).
 */
import { cargoPrincipal, pctEspacios, resumenPorDepartamento } from "./agg";
import { bancas2027, repartoDelDepartamento } from "./concejos";
import { positivosMunicipal, resumirMunicipal, type MunicipalesRaw } from "./municipales";
import {
  PESOS_ELECCION,
  agregar,
  normalizar,
  vacio,
  type Concejo,
  type Entradas,
  type Foto,
  type Shares,
} from "./proyeccion";
import { PROVINCIAL_2023 } from "./provincial-2023";
import type { ElectionRaw, EspacioKey, Territorio } from "./types";

/** Elecciones nacionales que entran al modelo (se usa el cargo de diputados). */
const NACIONALES: { id: string; label: string }[] = [
  { id: "2021-generales", label: "Generales 2021 (diputados nacionales)" },
  { id: "2023-generales", label: "Generales 2023 (diputados nacionales)" },
  { id: "2025-legislativas", label: "Legislativas 2025 (diputados nacionales)" },
];

export function fotoNacional(e: ElectionRaw, t: Territorio, label: string): Foto | null {
  const cargo = cargoPrincipal(e, "diputados");
  if (!cargo) return null;
  const resumenes = resumenPorDepartamento(e, cargo, t);
  const shares: Record<string, Shares> = {};
  const votos: Record<string, number> = {};
  for (const d of t.departamentos) {
    const r = resumenes.get(d.id);
    if (!r || r.positivos <= 0) continue;
    shares[d.slug] = pctEspacios(r);
    votos[d.slug] = r.positivos;
  }
  if (Object.keys(shares).length === 0) return null;
  return { id: e.id, label, fecha: e.fecha, peso: PESOS_ELECCION[e.id] ?? 0, shares, votos };
}

export function fotoMunicipal(m: MunicipalesRaw): Foto | null {
  const shares: Record<string, Shares> = {};
  const votos: Record<string, number> = {};
  for (const [slug, cargos] of Object.entries(m.departamentos)) {
    const c = cargos.intendente;
    if (!c) continue;
    const positivos = positivosMunicipal(c);
    if (positivos <= 0) continue;
    const acc = vacio();
    for (const a of c.agrupaciones) acc[a.espacio] += a.votos;
    shares[slug] = normalizar(acc);
    votos[slug] = positivos;
  }
  if (Object.keys(shares).length === 0) return null;
  return {
    id: "2023-municipales",
    label: "Municipales 2023 (intendente)",
    fecha: m.fecha,
    peso: PESOS_ELECCION["2023-municipales"] ?? 0,
    shares,
    votos,
  };
}

export function armarEntradas(elecciones: ElectionRaw[], territorio: Territorio, municipales: MunicipalesRaw): Entradas {
  const fotos: Foto[] = [];
  for (const n of NACIONALES) {
    const e = elecciones.find((x) => x.id === n.id);
    const f = e ? fotoNacional(e, territorio, n.label) : null;
    if (f) fotos.push(f);
  }
  const mun = fotoMunicipal(municipales);
  if (mun) fotos.push(mun);

  const ganador2023: Record<string, EspacioKey | null> = {};
  const concejos2023: Record<string, Concejo | null> = {};
  const bancas: Record<string, number> = {};
  for (const d of territorio.departamentos) {
    const cargos = municipales.departamentos[d.slug];
    ganador2023[d.slug] = cargos ? (resumirMunicipal(cargos.intendente).ganadora?.espacio ?? null) : null;
    const rep = cargos ? repartoDelDepartamento(d.slug, cargos.concejales) : null;
    if (rep) {
      const porEspacio: Partial<Record<EspacioKey, number>> = {};
      for (const a of rep.reparto.agrupaciones) {
        if (a.bancas > 0) porEspacio[a.espacio] = (porEspacio[a.espacio] ?? 0) + a.bancas;
      }
      concejos2023[d.slug] = { bancas: rep.info.bancas, porEspacio };
    } else {
      concejos2023[d.slug] = null;
    }
    bancas[d.slug] = bancas2027(d.slug);
  }

  // Resultado provincial real de las elecciones que midieron las encuestas públicas.
  const reales: Record<string, Shares> = {};
  const lemas = vacio();
  for (const l of PROVINCIAL_2023.lemas) lemas[l.espacio] += l.votos;
  reales["provincial-2023"] = normalizar(lemas);
  const f2025 = fotos.find((f) => f.id === "2025-legislativas");
  if (f2025) reales["legislativas-2025"] = agregar(f2025.shares, f2025.votos);

  const libDe = (id: string) => {
    const f = fotos.find((x) => x.id === id);
    return f ? agregar(f.shares, f.votos).libertario : null;
  };
  const libMun = libDe("2023-municipales");
  const libNac = libDe("2023-generales");
  const ratioLibMunicipal = libMun !== null && libNac !== null && libNac > 0 ? Math.min(1, libMun / libNac) : null;

  return {
    ratioLibMunicipal,
    fotos,
    deptos: territorio.departamentos.map((d) => ({ slug: d.slug, nombre: d.nombre })),
    ganador2023,
    concejos2023,
    bancas2027: bancas,
    reales,
  };
}
