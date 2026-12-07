/**
 * Detecta, dentro de las encuestas de la propia organización, las preguntas de intención de voto y las
 * convierte en la entrada del modelo de proyección. Es puro (no consulta la base): trabaja sobre las
 * distribuciones que ya calcula el módulo de análisis de encuestas.
 */
import { ESPACIOS_PROY, normalizar, vacio, type EncuestaEntrada, type Shares } from "./proyeccion";
import type { EspacioKey } from "./types";

export type ClaseOpcion = EspacioKey | "indeciso" | null;

const sinTildes = (x: string) =>
  x
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** El orden importa: lo no decidido se descarta primero y «otros» se prueba al final. */
const PATRONES: [Exclude<ClaseOpcion, null>, RegExp][] = [
  ["indeciso", /\b(ns ?\/ ?nc|ns|nc|no sabe|no contesta|indecis\w*|no se|ninguno|ninguna|ninguno de|en blanco|blanco|nulo|no votaria|no iria a votar|no voto|abstencion)\b/],
  ["peronismo", /peron|justicial|fuerza san juan|union por la patria|fuerza patria|frente de todos|kirchner|cristina|\bpj\b|\bunac\b|gioja|san juan por todos|andino|massa/],
  ["libertario", /libertad avanza|\blla\b|milei|libertari|chiconi|desarrollo y libertad/],
  ["izquierda", /\bfit\b|izquierda|trabajadores|\bpts\b|\bpo\b/],
  ["cambio", /orrego|por san juan|unidos por san juan|juntos por el cambio|\bjuntos\b|macri|orreguismo|\bucr\b|radical|\bpro\b|\bmartin\b/],
  ["otros", /\botros?\b|\botras?\b|cruzada|hacemos|provincias unidas|avelin|baistrocchi|consenso/],
];

/** A qué espacio pertenece una opción de respuesta («Fuerza San Juan», «Orrego», «No sabe»…). */
export function clasificarOpcion(label: string): ClaseOpcion {
  const t = sinTildes(label);
  if (!t) return null;
  for (const [clase, re] of PATRONES) if (re.test(t)) return clase;
  return null;
}

const RE_PREGUNTA_VOTO = /\b(voto|votar|votaria|votarias|votarian|elecci\w*|candidat\w*|boleta|intencion|gobernador|intendente|diputad\w*|concejal\w*|legislativ\w*)\b/;

export const esPreguntaDeVoto = (texto: string) => RE_PREGUNTA_VOTO.test(sinTildes(texto));

export type OpcionDist = { name: string; value: number };

export type DistribucionVoto = {
  /** % entre quienes definieron su voto (suma 100); null si no hay votos clasificables. */
  shares: Shares | null;
  /** Casos con voto definido (a algún espacio). */
  decididos: number;
  /** Casos con respuesta válida en la pregunta. */
  total: number;
  /** % de los casos sin voto definido (indecisos, blanco, ninguno). */
  indecisos: number | null;
  /** Opciones que no se pudieron asignar a ningún espacio. */
  sinClasificar: string[];
  /** Cuántos espacios distintos aparecen entre las opciones. */
  espacios: number;
  /** Cuál es la clase de cada opción, para mostrar cómo se interpretó. */
  mapeo: { opcion: string; clase: ClaseOpcion; casos: number }[];
};

export function clasificarDistribucion(dist: OpcionDist[]): DistribucionVoto {
  const acc = vacio();
  const mapeo: DistribucionVoto["mapeo"] = [];
  const sinClasificar: string[] = [];
  let indecisos = 0;
  let total = 0;
  const vistos = new Set<EspacioKey>();
  for (const o of dist) {
    const casos = Math.max(0, o.value);
    total += casos;
    const clase = clasificarOpcion(o.name);
    mapeo.push({ opcion: o.name, clase, casos });
    if (clase === "indeciso") indecisos += casos;
    else if (clase === null) sinClasificar.push(o.name);
    else {
      acc[clase] += casos;
      vistos.add(clase);
    }
  }
  const decididos = ESPACIOS_PROY.reduce((s, k) => s + acc[k], 0);
  return {
    shares: decididos > 0 ? normalizar(acc) : null,
    decididos,
    total,
    indecisos: total > 0 ? (indecisos / total) * 100 : null,
    sinClasificar,
    espacios: vistos.size,
    mapeo,
  };
}

export type PreguntaMin = {
  id: string;
  text: string;
  type: string;
  distribution: OpcionDist[];
};

export type PreguntaDeVoto = {
  questionId: string;
  text: string;
  voto: DistribucionVoto;
  /** Qué tan probable es que sea la pregunta de intención de voto (mayor = mejor). */
  puntaje: number;
};

/** Evalúa si una pregunta es de intención de voto: opción única con al menos dos espacios reconocibles. */
export function evaluarPregunta(q: PreguntaMin): PreguntaDeVoto | null {
  if (q.type !== "opcion_unica") return null;
  const voto = clasificarDistribucion(q.distribution);
  if (voto.espacios < 2 || voto.decididos < 1) return null;
  // Si buena parte de las respuestas no se pudo asignar, probablemente no sea una pregunta de voto.
  const sinAsignar = q.distribution.filter((o) => clasificarOpcion(o.name) === null).reduce((s, o) => s + Math.max(0, o.value), 0);
  if (voto.total > 0 && sinAsignar / voto.total > 0.35) return null;
  const puntaje = (esPreguntaDeVoto(q.text) ? 3 : 0) + voto.espacios + voto.decididos / Math.max(1, voto.total);
  return { questionId: q.id, text: q.text, voto, puntaje };
}

/** La mejor pregunta de intención de voto de una encuesta (o null). */
export function mejorPreguntaDeVoto(preguntas: PreguntaMin[]): PreguntaDeVoto | null {
  let mejor: PreguntaDeVoto | null = null;
  for (const q of preguntas) {
    const r = evaluarPregunta(q);
    if (r && (!mejor || r.puntaje > mejor.puntaje)) mejor = r;
  }
  return mejor;
}

/** «Rivadavia», «Dpto. Santa Lucía», «Capital (Ciudad)» → slug del departamento. */
export function deptoDeZona(zona: string, deptos: { slug: string; nombre: string }[]): string | null {
  const z = sinTildes(zona).replace(/\b(departamento|depto|dpto|ciudad de|ciudad)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!z) return null;
  let mejor: { slug: string; len: number } | null = null;
  for (const d of deptos) {
    const n = sinTildes(d.nombre);
    const re = new RegExp(`(^| )${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`);
    if ((z === n || re.test(z)) && (!mejor || n.length > mejor.len)) mejor = { slug: d.slug, len: n.length };
  }
  return mejor?.slug ?? null;
}

export type FuentePropia = {
  /** `${surveyId}~${questionId}` */
  id: string;
  surveyId: string;
  surveyTitle: string;
  questionId: string;
  questionText: string;
  /** Fecha del último relevamiento (ISO) o null. */
  fecha: string | null;
  n: number;
  decididos: number;
  indecisos: number | null;
  provincia: Shares;
  mapeo: DistribucionVoto["mapeo"];
};

export const idFuente = (surveyId: string, questionId: string) => `${surveyId}~${questionId}`;

export function entradaDesdeFuente(f: FuentePropia, deptos: EncuestaEntrada["deptos"] = {}): EncuestaEntrada {
  return {
    origen: "propia",
    etiqueta: f.surveyTitle,
    n: f.decididos,
    fecha: f.fecha,
    provincia: f.provincia,
    indecisos: f.indecisos,
    deptos,
  };
}
