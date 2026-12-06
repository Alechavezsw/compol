/**
 * Registro de encuestas públicas sobre San Juan.
 *
 * Solo entran mediciones que se pudieron contrastar con su fuente (nota de
 * prensa o informe de la consultora). Las cifras se transcriben tal como se
 * publicaron: no se reponderan ni se corrigen. Si falta un año es porque no se
 * encontró ningún sondeo público verificable, no porque no se hayan hecho.
 *
 * Para sumar una medición: agregarla a ENCUESTAS (o a IMAGEN_GOBERNADOR) con su
 * fuente. Las comparaciones contra el resultado real se calculan solas.
 */
import type { EspacioKey } from "./types";

export type Fuente = { label: string; url: string };

export type EleccionEncuestada = "provincial-2023" | "legislativas-2025";

export type Encuesta = {
  id: string;
  eleccion: EleccionEncuestada;
  consultora: string;
  /** Fecha de trabajo de campo, para mostrar. */
  campo: string;
  /** Último día de campo (ISO), para ordenar. */
  fecha: string;
  muestra: number;
  ambito: string;
  metodo?: string;
  tipo: "Intención de voto" | "Proyección";
  opciones: { label: string; valor: number; espacio: EspacioKey }[];
  blanco?: number;
  indecisos: number | null;
  fuentes: Fuente[];
  nota?: string;
};

const WIKI_2023: Fuente = {
  label: "Wikipedia · tabla de encuestas de las provinciales 2023",
  url: "https://es.wikipedia.org/wiki/Elecciones_provinciales_de_San_Juan_de_2023#Encuestas_de_opini%C3%B3n",
};

const opciones2023 = (sjxt: number, unidos: number, lla: number, fit: number) => [
  { label: "San Juan por Todos", valor: sjxt, espacio: "peronismo" as const },
  { label: "Unidos por San Juan", valor: unidos, espacio: "cambio" as const },
  { label: "Desarrollo y Libertad (LLA)", valor: lla, espacio: "libertario" as const },
  { label: "FIT – Unidad", valor: fit, espacio: "izquierda" as const },
];

export const ENCUESTAS: Encuesta[] = [
  // ── Provinciales 2023 (gobernador, 2 de julio) ──────────────────────────
  {
    id: "dyt-2023-06",
    eleccion: "provincial-2023",
    consultora: "Datos y Tendencias",
    campo: "17–21 jun 2023",
    fecha: "2023-06-21",
    muestra: 1200,
    ambito: "Provincia",
    tipo: "Intención de voto",
    opciones: opciones2023(39.2, 48.1, 6.4, 0.6),
    blanco: 1.9,
    indecisos: 3.8,
    fuentes: [
      {
        label: "Clarín · Nuevas encuestas anticipan otra posible sorpresa de Juntos",
        url: "https://www.clarin.com/politica/nuevas-encuestas-anticipan-posible-sorpresa-juntos-provincia-pj_0_qjAKnLgZce.html",
      },
      WIKI_2023,
    ],
  },
  {
    id: "aresco-2023-06",
    eleccion: "provincial-2023",
    consultora: "ARESCO",
    campo: "1–10 jun 2023",
    fecha: "2023-06-10",
    muestra: 2000,
    ambito: "Provincia",
    tipo: "Intención de voto",
    opciones: opciones2023(47.9, 42.0, 3.8, 1.8),
    blanco: 2.4,
    indecisos: null,
    fuentes: [
      {
        label: "Diario de Cuyo · Sondeo reveló que el frente oficialista está casi 6 puntos arriba",
        url: "https://www.diariodecuyo.com.ar/noticias/sondeo-revelo-que-el-frente-oficialista-esta-casi-6-puntos-arriba-del-de-orrego-49727.html",
      },
      {
        label: "Página 12 · Uñac, el favorito para imponerse",
        url: "https://www.pagina12.com.ar/563034-unac-el-favorito-para-imponerse-en-las-elecciones-del-proxim",
      },
      WIKI_2023,
    ],
  },
  {
    id: "tres-punto-cero-2023-04",
    eleccion: "provincial-2023",
    consultora: "Tres Punto Cero",
    campo: "21–24 abr 2023",
    fecha: "2023-04-24",
    muestra: 1010,
    ambito: "Provincia",
    tipo: "Intención de voto",
    opciones: opciones2023(48.5, 34.5, 6.7, 2.9),
    blanco: 1.7,
    indecisos: 5.8,
    fuentes: [
      {
        label: "Tiempo de San Juan · Aparecieron tres encuestas para gobernador",
        url: "https://www.tiempodesanjuan.com/politica/aparecieron-tres-encuestas-gobernador-san-juan-que-dicen-n348667",
      },
      WIKI_2023,
    ],
    nota: "Se midió cuando la elección estaba prevista para el 14 de mayo; después la Corte la suspendió y se votó el 2 de julio.",
  },
  {
    id: "iopps-2023-04",
    eleccion: "provincial-2023",
    consultora: "IOPPS",
    campo: "1–10 abr 2023",
    fecha: "2023-04-10",
    muestra: 6950,
    ambito: "Provincia",
    metodo: "Presencial",
    tipo: "Intención de voto",
    opciones: opciones2023(46.7, 41.4, 2.2, 0.5),
    indecisos: 9.2,
    fuentes: [
      {
        label: "Tiempo de San Juan · Aparecieron tres encuestas para gobernador",
        url: "https://www.tiempodesanjuan.com/politica/aparecieron-tres-encuestas-gobernador-san-juan-que-dicen-n348667",
      },
      WIKI_2023,
    ],
    nota: "Según la nota, proyectaba a Uñac ganando en 14 de los 19 departamentos.",
  },
  {
    id: "punto-clave-2023-04",
    eleccion: "provincial-2023",
    consultora: "Punto Clave",
    campo: "1–7 abr 2023",
    fecha: "2023-04-07",
    muestra: 3250,
    ambito: "Provincia",
    tipo: "Intención de voto",
    opciones: opciones2023(35, 49.2, 2.5, 6),
    blanco: 2,
    indecisos: 5.3,
    fuentes: [
      {
        label: "Noticias Argentinas · Sin la Ley de Lemas, Uñac quedaría segundo",
        url: "https://noticiasargentinas.com/politica/sin-la-ley-de-lemas-unac-quedaria-segundo-en-las-elecciones-de-san-juan/amp",
      },
      WIKI_2023,
    ],
    nota: "Medición sin sistema de lemas (candidato contra candidato). Cifras tal como figuran en la tabla de Wikipedia.",
  },

  // ── Legislativas 2025 (diputados nacionales, 26 de octubre) ─────────────
  {
    id: "ethos-2025-08",
    eleccion: "legislativas-2025",
    consultora: "Ethos",
    campo: "20–22 ago 2025",
    fecha: "2025-08-22",
    muestra: 612,
    ambito: "Gran San Juan",
    metodo: "Presencial · margen de error 5%",
    tipo: "Proyección",
    opciones: [
      { label: "Por San Juan (Martín)", valor: 34, espacio: "cambio" },
      { label: "Fuerza San Juan (Andino)", valor: 30, espacio: "peronismo" },
      { label: "La Libertad Avanza (Chiconi)", valor: 15, espacio: "libertario" },
      { label: "Provincias Unidas (Baistrocchi)", valor: 4.2, espacio: "otros" },
      { label: "FIT – Unidad", valor: 2.4, espacio: "izquierda" },
      { label: "Cruzada Renovadora (Avelín)", valor: 1.6, espacio: "otros" },
    ],
    indecisos: null,
    fuentes: [
      {
        label: "La Mecha · Encuesta en San Juan: el orreguismo y el peronismo se polarizan",
        url: "https://lamecha.ar/encuesta-san-juan-ethos-polarizacion-elecciones-2025/",
      },
    ],
    nota: "Son las cifras proyectadas por Ethos; el informe indica además 42% de indecisos y 9% que no iría a votar.",
  },
  {
    id: "dyt-2025-09",
    eleccion: "legislativas-2025",
    consultora: "Datos y Tendencias",
    campo: "4–8 sep 2025",
    fecha: "2025-09-08",
    muestra: 1200,
    ambito: "Provincia",
    tipo: "Intención de voto",
    opciones: [
      { label: "Por San Juan (Martín)", valor: 38.7, espacio: "cambio" },
      { label: "Fuerza San Juan (Andino)", valor: 29.6, espacio: "peronismo" },
      { label: "La Libertad Avanza (Chiconi)", valor: 9.5, espacio: "libertario" },
      { label: "Cruzada Renovadora (Avelín)", valor: 2.7, espacio: "otros" },
      { label: "Provincias Unidas (Baistrocchi)", valor: 2.5, espacio: "otros" },
      { label: "Jurado", valor: 2, espacio: "izquierda" },
      { label: "Otros espacios", valor: 4.6, espacio: "otros" },
    ],
    indecisos: 10.4,
    fuentes: [
      {
        label: "La Mecha · ¿Qué dicen las encuestas sobre las elecciones del 26 de octubre?",
        url: "https://lamecha.ar/encuestas-elecciones-26-octubre-san-juan/",
      },
      {
        label: "Infocaucete · Fabián Martín lidera la intención de voto",
        url: "https://www.infocaucete.com.ar/politica/02/10/2025/fabian-martin-lidera-la-intencion-de-voto/",
      },
    ],
    nota: "La Mecha presenta estas cifras como las que difunde el orreguismo (“desde el orreguismo aseguran…”).",
  },
  {
    id: "ethos-2025-09",
    eleccion: "legislativas-2025",
    consultora: "Ethos",
    campo: "23–26 sep 2025",
    fecha: "2025-09-26",
    muestra: 735,
    ambito: "Gran San Juan, Albardón, Pocito y Caucete",
    tipo: "Proyección",
    opciones: [
      { label: "Por San Juan (Martín)", valor: 31.8, espacio: "cambio" },
      { label: "Fuerza San Juan (Andino)", valor: 30.3, espacio: "peronismo" },
      { label: "La Libertad Avanza (Chiconi)", valor: 15.2, espacio: "libertario" },
    ],
    indecisos: null,
    fuentes: [
      {
        label: "La Mecha · ¿Qué dicen las encuestas sobre las elecciones del 26 de octubre?",
        url: "https://lamecha.ar/encuestas-elecciones-26-octubre-san-juan/",
      },
    ],
    nota: "Intención directa: Andino 26,3% y Martín 15,7% con 34,6% de indecisos. Las cifras de la tabla son el escenario de Ethos repartiendo a los indecisos según su afinidad política.",
  },
];

export const ELECCIONES_ENCUESTADAS: Record<
  EleccionEncuestada,
  { label: string; fecha: string; descripcion: string }
> = {
  "provincial-2023": {
    label: "Provinciales 2023 · gobernador",
    fecha: "2 de julio de 2023",
    descripcion: "Elección con sistema de lemas: Unidos por San Juan (Orrego) contra San Juan por Todos (Gioja / Uñac).",
  },
  "legislativas-2025": {
    label: "Legislativas 2025 · diputados nacionales",
    fecha: "26 de octubre de 2025",
    descripcion: "Se renovaban tres bancas: Fuerza San Juan, Por San Juan y La Libertad Avanza.",
  },
};

export type MedicionImagen = {
  id: string;
  consultora: string;
  /** Último día de campo, o la fecha de publicación si no se informó el campo. */
  fecha: string;
  campo: string;
  muestra: string;
  positiva: number;
  regular?: number;
  negativa?: number;
  /** Puesto entre los 24 gobernadores (solo mediciones comparativas). */
  puesto?: number;
  aproximado?: boolean;
  fuentes: Fuente[];
  nota?: string;
};

/** Imagen / aprobación de la gestión del gobernador Marcelo Orrego. */
export const IMAGEN_GOBERNADOR: MedicionImagen[] = [
  {
    id: "dyt-imagen-2025-09",
    consultora: "Datos y Tendencias",
    fecha: "2025-09-08",
    campo: "4–8 sep 2025",
    muestra: "1.200 casos · provincia",
    positiva: 66.5,
    regular: 23.4,
    negativa: 10.1,
    fuentes: [
      {
        label: "La Mecha · ¿Qué dicen las encuestas sobre las elecciones del 26 de octubre?",
        url: "https://lamecha.ar/encuestas-elecciones-26-octubre-san-juan/",
      },
    ],
    nota: "Escala de tres opciones (positiva, regular, negativa): no es comparable punto a punto con las de CB.",
  },
  {
    id: "cb-2026-02",
    consultora: "CB Global Data",
    fecha: "2026-02-04",
    campo: "1–4 feb 2026",
    muestra: "969 a 1.207 casos por provincia",
    positiva: 60.1,
    negativa: 34.8,
    puesto: 1,
    fuentes: [
      {
        label: "Diario de Cuyo · Orrego, el número uno en imagen",
        url: "https://www.diariodecuyo.com.ar/politica/marcelo-orrego-el-numero-uno-en-imagen-el-sanjuanino-quedo-primero-en-el-ranking-de-gobernadores-segun-una-consultora-1829838.html",
      },
    ],
  },
  {
    id: "cb-2026-03",
    consultora: "CB Global Data",
    fecha: "2026-03-05",
    campo: "1–5 mar 2026",
    muestra: "969 a 1.207 casos por distrito · ±2,9 a 3,3%",
    positiva: 58,
    puesto: 2,
    aproximado: true,
    fuentes: [
      {
        label: "Diario de Cuyo · Nuevo ranking de gobernadores",
        url: "https://www.diariodecuyo.com.ar/politica/publicaron-un-nuevo-ranking-gobernadores-que-lugar-quedo-marcelo-orrego-n6567876",
      },
    ],
    nota: "La nota informa “+58%” sin decimales.",
  },
  {
    id: "cb-2026-06",
    consultora: "CB Global Data",
    fecha: "2026-06-15",
    campo: "Junio 2026",
    muestra: "900 a 1.193 casos por distrito",
    positiva: 53.2,
    puesto: 6,
    fuentes: [
      {
        label: "Tiempo de San Juan · Ranking de gobernadores de junio",
        url: "https://www.tiempodesanjuan.com/politica/hay-ranking-de-gobernadores-que-lugar-ocupa-marcelo-orrego-entre-los-mandatarios-con-mejor-imagen-del-pais_1781535830",
      },
    ],
    nota: "La fecha es la de publicación: la nota no indica los días de campo.",
  },
];

const valorEspacio = (enc: Encuesta, espacio: EspacioKey) => {
  const opciones = enc.opciones.filter((o) => o.espacio === espacio);
  return opciones.length ? opciones.reduce((s, o) => s + o.valor, 0) : null;
};

/**
 * Ventaja publicada de Juntos / Orreguismo sobre el peronismo, en puntos
 * (negativa si lidera el peronismo). Se toma tal cual la publicó la encuesta,
 * con sus indecisos: no se reescala.
 */
export function ventajaCambio(enc: Encuesta): number | null {
  const a = valorEspacio(enc, "cambio");
  const b = valorEspacio(enc, "peronismo");
  return a === null || b === null ? null : a - b;
}

/** Valor de la encuesta para un espacio (suma si hubiera varias opciones). */
export const valorDeEspacio = valorEspacio;
