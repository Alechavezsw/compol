/**
 * Elecciones municipales de San Juan del 14 de mayo de 2023: intendentes, concejales y
 * diputados departamentales (además de los diputados proporcionales del distrito único).
 *
 * Los datos son el escrutinio final del Tribunal Electoral de la provincia (ver
 * scripts/electoral/build-municipales-2023.mjs). Se vota con el sistema SIPAD, equivalente a
 * lemas: cada agrupación lleva varias listas (subagrupaciones) y gana el candidato más votado
 * de la agrupación más votada. Solo hay resultados por departamento (no por mesa).
 */
import type { EspacioKey } from "./types";

export type ListaMunicipal = { candidato: string; lista?: number; votos: number };
export type SubMunicipal = { nombre: string; votos: number; listas: ListaMunicipal[] };
export type AgrupacionMunicipal = {
  nombre: string;
  corto: string;
  espacio: EspacioKey;
  votos: number;
  subs: SubMunicipal[];
};
export type CargoMunicipal = {
  agrupaciones: AgrupacionMunicipal[];
  blancos: number;
  nulos: number;
  /** Votos emitidos: positivos + blancos + nulos. */
  totales: number;
  asistencia?: number | null;
};
export type CargoMunicipalId = "intendente" | "concejales" | "diputado";
export type MunicipalesRaw = {
  id: string;
  nombre: string;
  fecha: string;
  fuente: string;
  fuenteNombre: string;
  /** Diputados proporcionales (distrito único: toda la provincia). */
  provincia: CargoMunicipal;
  departamentos: Record<string, Record<CargoMunicipalId, CargoMunicipal>>;
};

export const CARGOS_MUNICIPALES: {
  id: CargoMunicipalId;
  label: string;
  singular: string;
  detalle: string;
}[] = [
  {
    id: "intendente",
    label: "Intendentes",
    singular: "Intendente",
    detalle: "Gana el candidato más votado de la agrupación más votada del departamento.",
  },
  {
    id: "concejales",
    label: "Concejales",
    singular: "Concejales",
    detalle: "Integran el Concejo Deliberante de cada departamento; las bancas se reparten entre agrupaciones y, dentro de cada una, entre sus listas.",
  },
  {
    id: "diputado",
    label: "Diputados departamentales",
    singular: "Diputado departamental",
    detalle: "Cada departamento elige a un diputado provincial; otros se eligen por distrito único (proporcionales).",
  },
];

export const esCargoMunicipal = (v: unknown): v is CargoMunicipalId =>
  v === "intendente" || v === "concejales" || v === "diputado";

/**
 * Intendentes electos 2023-2027, con el nombre completo que publicó la prensa (el documento
 * oficial trae solo inicial y apellido). Fuente: Tiempo de San Juan, 15/05/2023, y Diario de Cuyo.
 */
export const INTENDENTES_2023: Record<string, string> = {
  capital: "Susana Laciar",
  rawson: "Carlos Munisaga",
  chimbas: "Daniela Rodríguez",
  rivadavia: "Sergio Miodowsky",
  "santa-lucia": "Juan José Orrego",
  pocito: "Fabián Aballay",
  caucete: "Romina Rosas",
  jachal: "Matías Espejo",
  albardon: "Juan Carlos Abarca",
  sarmiento: "Alfredo Castro",
  "25-de-mayo": "Rodolfo Jalife",
  "san-martin": "Analía Becerra",
  calingasta: "Sebastián Carbajal",
  "9-de-julio": "Daniel Banega",
  angaco: "José Castro",
  "valle-fertil": "Mario Riveros",
  iglesia: "Jorge Espejo",
  ullum: "David Domínguez",
  zonda: "Juan José Atampiz",
};

// ------------------------------------------------------------------ cálculos

const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const positivosMunicipal = (c: CargoMunicipal) => suma(c.agrupaciones.map((a) => a.votos));

export type AgrupacionConPct = AgrupacionMunicipal & { pct: number };

export type ResumenMunicipal = {
  positivos: number;
  blancos: number;
  nulos: number;
  totales: number;
  asistencia: number | null;
  /** De mayor a menor; el % es sobre votos positivos. */
  agrupaciones: AgrupacionConPct[];
  ganadora: AgrupacionConPct | null;
  segunda: AgrupacionConPct | null;
  /** Diferencia en puntos porcentuales entre las dos agrupaciones más votadas. */
  margen: number | null;
  /** Lista más votada de la agrupación ganadora (el intendente electo, en esa categoría). */
  electo: { candidato: string; lista?: number; votos: number; pct: number; sub: string } | null;
  /** Todas las subagrupaciones (internas de cada frente), de mayor a menor. */
  subs: { agrupacion: string; espacio: EspacioKey; nombre: string; votos: number; pct: number }[];
};

export function resumirMunicipal(c: CargoMunicipal): ResumenMunicipal {
  const positivos = positivosMunicipal(c);
  const pct = (v: number) => (positivos > 0 ? (v / positivos) * 100 : 0);
  const agrupaciones = c.agrupaciones.map((a) => ({ ...a, pct: pct(a.votos) })).sort((a, b) => b.votos - a.votos);
  const ganadora = agrupaciones[0] ?? null;
  const segunda = agrupaciones[1] ?? null;

  let electo: ResumenMunicipal["electo"] = null;
  if (ganadora) {
    const listas = ganadora.subs.flatMap((s) => s.listas.map((l) => ({ ...l, sub: s.nombre })));
    const top = listas.sort((a, b) => b.votos - a.votos)[0];
    if (top) electo = { candidato: top.candidato, lista: top.lista, votos: top.votos, pct: pct(top.votos), sub: top.sub };
  }

  const subs = agrupaciones
    .flatMap((a) => a.subs.map((s) => ({ agrupacion: a.corto, espacio: a.espacio, nombre: s.nombre, votos: s.votos, pct: pct(s.votos) })))
    .sort((a, b) => b.votos - a.votos);

  return {
    positivos,
    blancos: c.blancos,
    nulos: c.nulos,
    totales: c.totales,
    asistencia: c.asistencia ?? null,
    agrupaciones,
    ganadora,
    segunda,
    margen: ganadora && segunda ? ganadora.pct - segunda.pct : null,
    electo,
    subs,
  };
}

/** Suma varios departamentos (por agrupación y subagrupación); no conserva las listas. */
export function sumarMunicipales(cs: CargoMunicipal[]): CargoMunicipal {
  const porAgr = new Map<string, AgrupacionMunicipal>();
  for (const c of cs) {
    for (const a of c.agrupaciones) {
      let acc = porAgr.get(a.nombre);
      if (!acc) {
        acc = { nombre: a.nombre, corto: a.corto, espacio: a.espacio, votos: 0, subs: [] };
        porAgr.set(a.nombre, acc);
      }
      acc.votos += a.votos;
      for (const s of a.subs) {
        let sub = acc.subs.find((x) => x.nombre === s.nombre);
        if (!sub) {
          sub = { nombre: s.nombre, votos: 0, listas: [] };
          acc.subs.push(sub);
        }
        sub.votos += s.votos;
      }
    }
  }
  return {
    agrupaciones: [...porAgr.values()],
    blancos: suma(cs.map((c) => c.blancos)),
    nulos: suma(cs.map((c) => c.nulos)),
    totales: suma(cs.map((c) => c.totales)),
    asistencia: null,
  };
}

export type ListaPlana = {
  candidato: string;
  lista?: number;
  votos: number;
  pct: number;
  sub: string;
  agrupacion: string;
  espacio: EspacioKey;
};

/** Todas las listas de un cargo, ordenadas por votos (para la tabla «lista por lista»). */
export function listasPlanas(c: CargoMunicipal): ListaPlana[] {
  const positivos = positivosMunicipal(c);
  return c.agrupaciones
    .flatMap((a) =>
      a.subs.flatMap((s) =>
        s.listas.map((l) => ({
          candidato: l.candidato,
          lista: l.lista,
          votos: l.votos,
          pct: positivos > 0 ? (l.votos / positivos) * 100 : 0,
          sub: s.nombre,
          agrupacion: a.corto,
          espacio: a.espacio,
        })),
      ),
    )
    .sort((a, b) => b.votos - a.votos);
}

/** Apellido de «S. Laciar» → «laciar» (para cotejar con los nombres publicados por la prensa). */
export const apellidoDe = (candidato: string) =>
  candidato
    .replace(/^[A-ZÑ]\.\s*/i, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
