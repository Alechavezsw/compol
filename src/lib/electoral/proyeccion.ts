/**
 * Modelo de proyección electoral para San Juan (2027). Es puro: recibe los resultados históricos ya
 * resumidos por departamento y devuelve la estimación, su incertidumbre y las bancas de los Concejos.
 *
 * Idea del modelo (deliberadamente simple y auditable):
 *  1. Base por departamento = promedio ponderado de las elecciones anteriores (las más recientes pesan más).
 *  2. Se trabaja en coordenadas "compositivas": la ventaja del peronismo sobre el cambio (M) y, aparte, los
 *     libertarios, la izquierda y otros. Así los dos grandes espacios se mueven en sentido opuesto, que es lo
 *     que se observa en la práctica, y las demás fuerzas no se descuentan unas de otras.
 *  3. La incertidumbre sale de un backtest: se «predice» cada elección con las anteriores y se mide el error
 *     provincial (común a todos los departamentos) y el error propio de cada departamento.
 *  4. Una encuesta (propia o cargada a mano) se mezcla con la base por ponderación de varianzas: pesa más
 *     cuanto más grande y reciente es, y siempre menos de lo que sugiere su margen de error, porque se le suma
 *     el error típico de las encuestas públicas.
 *  5. Se simula miles de veces (semilla fija: el mismo escenario da siempre el mismo resultado) para obtener
 *     la probabilidad de que cada espacio gane cada departamento, la provincia y la mayoría de cada Concejo.
 *
 * Es una estimación orientativa del equilibrio de fuerzas, no un pronóstico de candidatos ni de alianzas.
 */
import { dhondt } from "./concejos";
import type { Encuesta } from "./encuestas";
import type { EspacioKey } from "./types";

export type Shares = Record<EspacioKey, number>;

export const ESPACIOS_PROY: EspacioKey[] = ["peronismo", "cambio", "libertario", "izquierda", "otros"];
/** Espacios que compiten por bancas en la simulación (el resto se reparte como un bloque sin banca propia). */
const ESPACIOS_BANCAS: EspacioKey[] = ["peronismo", "cambio", "libertario", "izquierda"];

export const vacio = (): Shares => ({ peronismo: 0, cambio: 0, libertario: 0, izquierda: 0, otros: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Escala a 100 (descarta negativos). Si no hay nada, devuelve ceros. */
export function normalizar(s: Partial<Record<EspacioKey, number>>): Shares {
  const out = vacio();
  let total = 0;
  for (const k of ESPACIOS_PROY) {
    const v = Math.max(0, Number.isFinite(s[k]) ? (s[k] as number) : 0);
    out[k] = v;
    total += v;
  }
  if (total <= 0) return out;
  for (const k of ESPACIOS_PROY) out[k] = (out[k] / total) * 100;
  return out;
}

// ------------------------------------------------------------------ coordenadas

/** m = peronismo − cambio; lib, izq y otr son los % de cada fuerza. El resto (100 − lib − izq − otr) lo reparten los dos grandes. */
export type Coord = { m: number; lib: number; izq: number; otr: number };
const EJES: (keyof Coord)[] = ["m", "lib", "izq", "otr"];

export const aCoord = (s: Shares): Coord => ({ m: s.peronismo - s.cambio, lib: s.libertario, izq: s.izquierda, otr: s.otros });

export function deCoord(c: Coord): Shares {
  let lib = Math.max(0, c.lib);
  let izq = Math.max(0, c.izq);
  let otr = Math.max(0, c.otr);
  const chicas = lib + izq + otr;
  if (chicas > 100) {
    lib = (lib / chicas) * 100;
    izq = (izq / chicas) * 100;
    otr = (otr / chicas) * 100;
  }
  const resto = Math.max(0, 100 - lib - izq - otr);
  const m = clamp(c.m, -resto, resto);
  return { peronismo: (resto + m) / 2, cambio: (resto - m) / 2, libertario: lib, izquierda: izq, otros: otr };
}

const sumaCoord = (a: Coord, b: Coord): Coord => ({ m: a.m + b.m, lib: a.lib + b.lib, izq: a.izq + b.izq, otr: a.otr + b.otr });
const difCoord = (a: Coord, b: Coord): Coord => ({ m: a.m - b.m, lib: a.lib - b.lib, izq: a.izq - b.izq, otr: a.otr - b.otr });
const ceroCoord = (): Coord => ({ m: 0, lib: 0, izq: 0, otr: 0 });

/** Espacio con más votos (empate: el primero en el orden de ESPACIOS_PROY). */
export function espacioLider(s: Shares): EspacioKey {
  let mejor: EspacioKey = ESPACIOS_PROY[0];
  for (const k of ESPACIOS_PROY) if (s[k] > s[mejor]) mejor = k;
  return mejor;
}

export function espacioSegundo(s: Shares): EspacioKey {
  const lider = espacioLider(s);
  let mejor: EspacioKey | null = null;
  for (const k of ESPACIOS_PROY) if (k !== lider && (mejor === null || s[k] > s[mejor])) mejor = k;
  return mejor ?? lider;
}

// ------------------------------------------------------------------ elecciones históricas

/** Resultado de una elección, resumido por departamento (clave: slug). */
export type Foto = {
  id: string;
  label: string;
  fecha: string;
  /** Peso en la base: las elecciones más recientes pesan más. */
  peso: number;
  shares: Record<string, Shares>;
  /** Votos positivos por departamento (para ponderar el total provincial). */
  votos: Record<string, number>;
};

/** Peso de cada elección en la base. Documentado en la pantalla de metodología. */
export const PESOS_ELECCION: Record<string, number> = {
  "2025-legislativas": 0.5,
  "2023-municipales": 0.3,
  "2023-generales": 0.2,
  "2021-generales": 0.1,
};

/** Una elección solo informa sobre los libertarios si la fuerza ya competía con peso (≥ 10 % provincial). */
const MIN_ACTIVA_LIB = 10;
const libCache = new WeakMap<Foto, number>();

function libProvincial(f: Foto): number {
  let v = libCache.get(f);
  if (v === undefined) {
    v = agregar(f.shares, f.votos).libertario;
    libCache.set(f, v);
  }
  return v;
}

/**
 * Promedio ponderado por eje. En el eje libertario se descartan las elecciones en que La Libertad Avanza
 * todavía no competía con peso: promediarlas con ceros subestimaría a la fuerza.
 */
export function mezclarCoord(fotos: Foto[], slug: string): Coord | null {
  const todas = fotos.filter((f) => f.peso > 0 && f.shares[slug]);
  if (todas.length === 0) return null;
  const out = ceroCoord();
  for (const j of EJES) {
    let usa = j === "lib" ? todas.filter((f) => libProvincial(f) >= MIN_ACTIVA_LIB) : todas;
    if (usa.length === 0) usa = todas;
    const w = usa.reduce((s, f) => s + f.peso, 0);
    out[j] = usa.reduce((s, f) => s + aCoord(f.shares[slug])[j] * f.peso, 0) / w;
  }
  return out;
}

export function mezclar(fotos: Foto[], slug: string): Shares | null {
  const c = mezclarCoord(fotos, slug);
  return c ? deCoord(c) : null;
}

/** Promedio ponderado de los departamentos (por votos); si falta algún peso, cuenta como 1. */
export function agregar(porDepto: Record<string, Shares>, pesos: Record<string, number>): Shares {
  const acc = vacio();
  let w = 0;
  for (const [slug, s] of Object.entries(porDepto)) {
    const p = pesos[slug] && pesos[slug] > 0 ? pesos[slug] : 1;
    w += p;
    for (const k of ESPACIOS_PROY) acc[k] += s[k] * p;
  }
  if (w <= 0) return acc;
  for (const k of ESPACIOS_PROY) acc[k] /= w;
  return acc;
}

/** Peso de cada departamento: los votos positivos de la elección más reciente. */
export function pesosTerritoriales(fotos: Foto[]): Record<string, number> {
  const orden = [...fotos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const out: Record<string, number> = {};
  for (const f of orden) {
    for (const [slug, v] of Object.entries(f.votos)) if (out[slug] === undefined && v > 0) out[slug] = v;
  }
  return out;
}

// ------------------------------------------------------------------ backtest

export type SigmaEje = { prov: number; dep: number };
export type Sigmas = Record<keyof Coord, SigmaEje>;

export const PISOS_SIGMA: Sigmas = {
  m: { prov: 4, dep: 3 },
  lib: { prov: 2.5, dep: 1.5 },
  izq: { prov: 0.8, dep: 0.5 },
  otr: { prov: 1.5, dep: 1 },
};
const TECHOS_SIGMA: Sigmas = {
  m: { prov: 12, dep: 16 },
  lib: { prov: 8, dep: 6 },
  izq: { prov: 2, dep: 1.5 },
  otr: { prov: 5, dep: 4 },
};

export type CasoBacktest = {
  objetivo: string;
  label: string;
  /** Elecciones que se usaron para «predecirla». */
  desde: string[];
  deptos: number;
  /** Error provincial con signo (predicho − real), por eje. */
  errorProvincial: Coord;
  /** Error medio absoluto de la ventaja peronismo − cambio en los departamentos, en puntos. */
  maeMargen: number;
  /** Departamentos donde el ganador predicho coincidió con el real. */
  aciertos: number;
  /** Si cuenta para calibrar los desvíos (hace falta haberla «predicho» con al menos dos elecciones previas). */
  usado: boolean;
};

export type Backtest = {
  casos: CasoBacktest[];
  /** Desvíos que usa el modelo (con piso y techo). */
  sigmas: Sigmas;
  /** Desvíos tal como salieron del backtest, sin piso ni techo. */
  crudo: Sigmas;
  aciertoGanador: number | null;
  maeMargen: number | null;
};

export function backtest(fotos: Foto[]): Backtest {
  const orden = [...fotos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const casos: CasoBacktest[] = [];
  const acum: { prov: Coord; dep: Coord; n: number; fiable: boolean }[] = [];

  for (let i = 1; i < orden.length; i++) {
    const objetivo = orden[i];
    const previos = orden.slice(0, i);
    const filas: { e: Coord; w: number; ok: boolean }[] = [];
    for (const [slug, real] of Object.entries(objetivo.shares)) {
      const pred = mezclarCoord(previos, slug);
      if (!pred) continue;
      const e = difCoord(pred, aCoord(real));
      filas.push({ e, w: objetivo.votos[slug] > 0 ? objetivo.votos[slug] : 1, ok: espacioLider(deCoord(pred)) === espacioLider(real) });
    }
    if (filas.length === 0) continue;
    const wTot = filas.reduce((s, f) => s + f.w, 0);
    const prov = ceroCoord();
    for (const f of filas) for (const j of EJES) prov[j] += (f.e[j] * f.w) / wTot;
    const dep = ceroCoord();
    let mae = 0;
    for (const f of filas) {
      for (const j of EJES) dep[j] += (f.e[j] - prov[j]) ** 2;
      mae += Math.abs(f.e.m);
    }
    // Predecir con una sola elección vieja y de otro tipo no representa la situación actual: no cuenta para los desvíos.
    const fiable = previos.length >= 2;
    acum.push({ prov, dep, n: filas.length, fiable });
    casos.push({
      objetivo: objetivo.id,
      label: objetivo.label,
      desde: previos.map((p) => p.id),
      deptos: filas.length,
      errorProvincial: prov,
      maeMargen: mae / filas.length,
      aciertos: filas.filter((f) => f.ok).length,
      usado: fiable,
    });
  }

  const hayFiables = acum.some((a) => a.fiable);
  const base = hayFiables ? acum.filter((a) => a.fiable) : acum;
  const nCasos = base.length;
  const nDep = base.reduce((s, a) => s + a.n, 0);
  const crudo = {} as Sigmas;
  const sigmas = {} as Sigmas;
  for (const j of EJES) {
    const prov = nCasos ? Math.sqrt(base.reduce((s, a) => s + a.prov[j] ** 2, 0) / nCasos) : 0;
    const dep = nDep ? Math.sqrt(base.reduce((s, a) => s + a.dep[j], 0) / nDep) : 0;
    crudo[j] = { prov, dep };
    sigmas[j] = {
      prov: clamp(prov, PISOS_SIGMA[j].prov, TECHOS_SIGMA[j].prov),
      dep: clamp(dep, PISOS_SIGMA[j].dep, TECHOS_SIGMA[j].dep),
    };
  }
  const usados = casos.filter((c) => c.usado || !hayFiables);
  const nU = usados.reduce((s, c) => s + c.deptos, 0);
  return {
    casos,
    sigmas,
    crudo,
    aciertoGanador: nU ? (usados.reduce((s, c) => s + c.aciertos, 0) / nU) * 100 : null,
    maeMargen: nU ? usados.reduce((s, c) => s + c.maeMargen * c.deptos, 0) / nU : null,
  };
}

// ------------------------------------------------------------------ encuestas públicas

export type CalibracionEncuestas = {
  n: number;
  /** Sesgo medio de la ventaja peronismo − cambio (encuesta − resultado). Positivo: subestimó al cambio. */
  sesgoMargen: number | null;
  rmseMargen: number | null;
  casos: { id: string; consultora: string; eleccion: string; fecha: string; muestra: number; errorMargen: number }[];
  /** Error «de casa» que se suma al error de muestreo de una encuesta nueva, por eje. */
  casa: Coord;
};

export const CASA_POR_DEFECTO: Coord = { m: 3.5, lib: 2, izq: 0.8, otr: 1.5 };

/**
 * Compara las encuestas públicas con el resultado real de la elección que medían. Solo mira la ventaja
 * peronismo − cambio entre quienes ya tenían decidido su voto: es lo que mejor se puede comparar entre
 * consultoras que publican con o sin indecisos.
 */
export function calibrarEncuestas(encuestas: Encuesta[], reales: Record<string, Shares>): CalibracionEncuestas {
  const casos: CalibracionEncuestas["casos"] = [];
  for (const enc of encuestas) {
    const real = reales[enc.eleccion];
    if (!real) continue;
    const suma = vacio();
    for (const o of enc.opciones) suma[o.espacio] += o.valor;
    const poll = normalizar(suma);
    if (poll.peronismo + poll.cambio <= 0) continue;
    casos.push({
      id: enc.id,
      consultora: enc.consultora,
      eleccion: enc.eleccion,
      fecha: enc.fecha,
      muestra: enc.muestra,
      errorMargen: aCoord(poll).m - aCoord(real).m,
    });
  }
  if (casos.length === 0) return { n: 0, sesgoMargen: null, rmseMargen: null, casos, casa: { ...CASA_POR_DEFECTO } };
  const sesgo = casos.reduce((s, c) => s + c.errorMargen, 0) / casos.length;
  const rmse = Math.sqrt(casos.reduce((s, c) => s + c.errorMargen ** 2, 0) / casos.length);
  // Parte del error ya es de muestreo (unos 2,5 puntos en la ventaja): se resta para no contarla dos veces.
  const casaM = clamp(Math.sqrt(Math.max(0, rmse ** 2 - 2.5 ** 2)), 2.5, 7);
  return { n: casos.length, sesgoMargen: sesgo, rmseMargen: rmse, casos, casa: { ...CASA_POR_DEFECTO, m: casaM } };
}

// ------------------------------------------------------------------ proyección

export type EncuestaEntrada = {
  origen: "propia" | "manual";
  etiqueta: string;
  /** Casos válidos (con voto definido). */
  n: number;
  /** Fecha de campo (ISO) o null si no se conoce. */
  fecha: string | null;
  /** % entre quienes ya definieron su voto (suma 100). */
  provincia: Shares;
  /** % de la muestra sin voto definido (si se conoce). */
  indecisos: number | null;
  /** Desglose por departamento (slug) cuando la encuesta trae zona. */
  deptos: Record<string, { n: number; shares: Shares }>;
};

export type Concejo = { bancas: number; porEspacio: Partial<Record<EspacioKey, number>> };

export type Entradas = {
  fotos: Foto[];
  deptos: { slug: string; nombre: string }[];
  /** Espacio del intendente electo en 2023. */
  ganador2023: Record<string, EspacioKey | null>;
  /** Reparto reconstruido de los Concejos de 2023. */
  concejos2023: Record<string, Concejo | null>;
  /** Tamaño de cada Concejo desde diciembre de 2027. */
  bancas2027: Record<string, number>;
  /** Resultado real provincial de las elecciones que midieron las encuestas públicas. */
  reales: Record<string, Shares>;
  /** Lo que sacaron los libertarios en las municipales de 2023 en relación con las generales de ese año (0–1); null si no se conoce. */
  ratioLibMunicipal: number | null;
};

export type Parametros = {
  encuesta: EncuestaEntrada | null;
  /** Qué pasaría si… (puntos): ventaja del peronismo, libertarios e izquierda. */
  mov: { m?: number; lib?: number; izq?: number };
  /** Hoy (ISO), para medir la antigüedad de la encuesta. */
  hoy: string;
  casa?: Coord;
  simulaciones?: number;
  semilla?: number;
  /**
   * Cómo se tratan los libertarios al repartir las bancas de los Concejos (se eligen en elecciones locales):
   * «municipal» los mide con la proporción que lograron en las municipales de 2023 respecto de las nacionales;
   * «nacional» usa su porcentaje proyectado tal cual.
   */
  libConcejos?: LibConcejos;
};

export type LibConcejos = "municipal" | "nacional";

export type BancasProyectadas = {
  total: number;
  mayoria: number;
  /** Reparto con la proyección puntual (D'Hondt entre los espacios con banca). */
  proy: Partial<Record<EspacioKey, number>>;
  /** Promedio de bancas en las simulaciones. */
  esperadas: Partial<Record<EspacioKey, number>>;
  /** % de simulaciones en que cada espacio alcanza la mayoría del Concejo. */
  probMayoria: Partial<Record<EspacioKey, number>>;
  /** Espacio con mayoría en la proyección puntual (null: nadie la alcanza). */
  control: EspacioKey | null;
  actual: Concejo | null;
  control2023: EspacioKey | null;
};

export type DeptoProy = {
  slug: string;
  nombre: string;
  /** Última elección (la más reciente con datos del departamento). */
  ultima: Shares | null;
  base: Shares;
  proy: Shares;
  lider: EspacioKey;
  segundo: EspacioKey;
  /** Diferencia entre primero y segundo, en puntos. */
  margen: number;
  /** % de simulaciones que gana cada espacio. */
  probGana: Record<EspacioKey, number>;
  probLider: number;
  ganador2023: EspacioKey | null;
  /** El líder proyectado no es el espacio del intendente electo en 2023. */
  vuelco: boolean;
  encuesta: { n: number; shares: Shares } | null;
  bancas: BancasProyectadas | null;
};

export type Proyeccion = {
  hoy: string;
  parametros: {
    mov: { m: number; lib: number; izq: number };
    encuesta: Pick<EncuestaEntrada, "origen" | "etiqueta" | "n" | "fecha" | "indecisos"> | null;
    libConcejos: LibConcejos;
    /** Proporción aplicada a los libertarios en las bancas (1 si no se aplica). */
    ratioLib: number;
  };
  ultimaEleccion: { id: string; label: string; fecha: string } | null;
  fotos: { id: string; label: string; fecha: string; peso: number }[];
  provincia: {
    ultima: Shares;
    base: Shares;
    proy: Shares;
    lider: EspacioKey;
    segundo: EspacioKey;
    margen: number;
    probGana: Record<EspacioKey, number>;
    /** Departamentos que gana cada espacio en la proyección puntual. */
    deptosGanados: Record<EspacioKey, number>;
    deptosEsperados: Record<EspacioKey, number>;
  };
  deptos: DeptoProy[];
  bancas: {
    total2023: number;
    total2027: number;
    actual: Record<EspacioKey, number>;
    proy: Record<EspacioKey, number>;
    esperadas: Record<EspacioKey, number>;
  };
  encuesta: {
    /** Cuánto pesa la encuesta en cada eje (0–1). */
    peso: Coord;
    /** Corrección provincial que la encuesta le aplica a la base, por eje. */
    ajuste: Coord;
    sigmaEncuesta: Coord;
    /** Departamentos corregidos con su propio desglose. */
    deptosConDato: number;
  } | null;
  /** Desvíos que usa la simulación (ya combinados con la encuesta). */
  incertidumbre: { prov: Coord; dep: Coord };
  backtest: Backtest;
  simulaciones: number;
};

// --- números pseudoaleatorios con semilla (el mismo escenario da siempre el mismo resultado)

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalEstandar(rand: () => number) {
  let u = 0;
  while (u === 0) u = rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const DEFF = 1.5;

/** Error de muestreo (desvío, en puntos) de cada eje para una muestra de n casos válidos. */
function sigmaMuestreo(s: Shares, n: number): Coord {
  const k = Math.max(1, n);
  const pa = s.peronismo / 100;
  const pb = s.cambio / 100;
  const v = (p: number) => Math.sqrt(Math.max(0, (p * (1 - p)) / k) * DEFF) * 100;
  return {
    m: Math.sqrt(Math.max(0, (pa + pb - (pa - pb) ** 2) / k) * DEFF) * 100,
    lib: v(s.libertario / 100),
    izq: v(s.izquierda / 100),
    otr: v(s.otros / 100),
  };
}

function mesesEntre(desde: string | null, hasta: string): number {
  if (!desde) return 0;
  const a = Date.parse(desde);
  const b = Date.parse(hasta);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, (b - a) / (1000 * 60 * 60 * 24 * 30.4));
}

const bancasVacias = (): Record<EspacioKey, number> => vacio();

/**
 * Porcentajes con los que se reparten las bancas. En el modo «municipal» los libertarios se reducen a la
 * proporción que lograron en 2023 en las municipales respecto de las generales, y lo que pierden se reparte
 * entre los demás en proporción a su tamaño. Siempre suma 100.
 */
export function sharesParaBancas(s: Shares, ratio: number | null, modo: LibConcejos): Shares {
  if (modo !== "municipal" || ratio === null || ratio >= 1 || ratio < 0) return s;
  const resto = 100 - s.libertario;
  if (resto <= 0) return s;
  const libre = s.libertario * (1 - ratio);
  const out = { ...s, libertario: s.libertario * ratio };
  for (const k of ESPACIOS_PROY) if (k !== "libertario") out[k] = s[k] + libre * (s[k] / resto);
  return out;
}

function repartoPuntual(s: Shares, total: number): Partial<Record<EspacioKey, number>> {
  const votos = ESPACIOS_BANCAS.map((k) => s[k]);
  const out: Partial<Record<EspacioKey, number>> = {};
  dhondt(votos, total).forEach((b, i) => {
    if (b > 0) out[ESPACIOS_BANCAS[i]] = b;
  });
  return out;
}

/** Espacio con mayoría absoluta del Concejo (null si nadie la alcanza). */
export function controlDe(reparto: Partial<Record<EspacioKey, number>>, total: number): EspacioKey | null {
  const mayoria = Math.floor(total / 2) + 1;
  for (const k of ESPACIOS_PROY) if ((reparto[k] ?? 0) >= mayoria) return k;
  return null;
}

export function proyectar(entradas: Entradas, params: Parametros): Proyeccion {
  const { fotos, deptos } = entradas;
  const bt = backtest(fotos);
  const pesos = pesosTerritoriales(fotos);
  const ordenadas = [...fotos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultimaFoto = ordenadas[ordenadas.length - 1] ?? null;
  const sims = Math.max(200, Math.min(10000, Math.round(params.simulaciones ?? 3000)));
  const casa = params.casa ?? CASA_POR_DEFECTO;
  const modoLib: LibConcejos = params.libConcejos ?? "municipal";
  const ratioLib = modoLib === "municipal" && entradas.ratioLibMunicipal !== null ? entradas.ratioLibMunicipal : 1;
  const paraBancas = (s: Shares) => sharesParaBancas(s, ratioLib, "municipal");
  const mov: Coord = { m: params.mov.m ?? 0, lib: params.mov.lib ?? 0, izq: params.mov.izq ?? 0, otr: 0 };

  // 1. Base: promedio ponderado de las elecciones anteriores, por departamento.
  const baseDepto: Record<string, Shares> = {};
  for (const d of deptos) {
    const m = mezclar(fotos, d.slug);
    if (m) baseDepto[d.slug] = normalizar(m);
  }
  const baseProv = agregar(baseDepto, pesos);
  const cBaseProv = aCoord(baseProv);

  // 2. Encuesta: ponderación de varianzas entre la base (error del backtest) y la encuesta (muestreo + casa + antigüedad).
  const sigP: Coord = { m: bt.sigmas.m.prov, lib: bt.sigmas.lib.prov, izq: bt.sigmas.izq.prov, otr: bt.sigmas.otr.prov };
  const sigD: Coord = { m: bt.sigmas.m.dep, lib: bt.sigmas.lib.dep, izq: bt.sigmas.izq.dep, otr: bt.sigmas.otr.dep };
  const enc = params.encuesta && params.encuesta.n >= 1 ? params.encuesta : null;
  const peso: Coord = ceroCoord();
  const ajuste: Coord = ceroCoord();
  const sigEnc: Coord = ceroCoord();
  const sigPEf: Coord = { ...sigP };
  if (enc) {
    const S = aCoord(normalizar(enc.provincia));
    const samp = sigmaMuestreo(normalizar(enc.provincia), enc.n);
    const meses = mesesEntre(enc.fecha, params.hoy);
    for (const j of EJES) {
      const deriva = (j === "m" ? 0.4 : 0.15) * meses;
      sigEnc[j] = Math.sqrt(samp[j] ** 2 + casa[j] ** 2 + deriva ** 2);
      peso[j] = sigP[j] ** 2 / (sigP[j] ** 2 + sigEnc[j] ** 2);
      ajuste[j] = peso[j] * (S[j] - cBaseProv[j]);
      sigPEf[j] = Math.sqrt((1 - peso[j]) * sigP[j] ** 2);
    }
  }

  // 3. Coordenadas proyectadas por departamento (ajuste provincial + encuesta propia del departamento + "qué pasaría si").
  const coordDepto: Record<string, Coord> = {};
  const sigDepto: Record<string, Coord> = {};
  let deptosConDato = 0;
  for (const d of deptos) {
    const base = baseDepto[d.slug];
    if (!base) continue;
    let c = sumaCoord(aCoord(base), ajuste);
    const sd: Coord = { ...sigD };
    const local = enc?.deptos[d.slug];
    if (enc && local && local.n >= 30) {
      const sh = normalizar(local.shares);
      const S = aCoord(sh);
      const samp = sigmaMuestreo(sh, local.n);
      const nuevo = { ...c };
      for (const j of EJES) {
        const vPrior = sigPEf[j] ** 2 + sigD[j] ** 2;
        const vEnc = samp[j] ** 2 + casa[j] ** 2;
        const a = vPrior / (vPrior + vEnc);
        nuevo[j] = c[j] + a * (S[j] - c[j]);
        sd[j] = sigD[j] * Math.sqrt(1 - a);
      }
      c = nuevo;
      deptosConDato += 1;
    }
    coordDepto[d.slug] = sumaCoord(c, mov);
    sigDepto[d.slug] = sd;
  }

  const protoDepto: Record<string, Shares> = {};
  for (const [slug, c] of Object.entries(coordDepto)) protoDepto[slug] = deCoord(c);
  const proyProv = agregar(protoDepto, pesos);

  // 4. Simulación.
  const rand = mulberry32(params.semilla ?? 2027);
  const ganadas: Record<string, Record<EspacioKey, number>> = {};
  const bancasEsp: Record<string, Record<EspacioKey, number>> = {};
  const mayoriaCnt: Record<string, Record<EspacioKey, number>> = {};
  const provGana = vacio();
  const deptosEsp = vacio();
  const slugs = Object.keys(coordDepto);
  for (const s of slugs) {
    ganadas[s] = vacio();
    bancasEsp[s] = vacio();
    mayoriaCnt[s] = vacio();
  }
  for (let it = 0; it < sims; it++) {
    const shock: Coord = {
      m: normalEstandar(rand) * sigPEf.m,
      lib: normalEstandar(rand) * sigPEf.lib,
      izq: normalEstandar(rand) * sigPEf.izq,
      otr: normalEstandar(rand) * sigPEf.otr,
    };
    const sharesSim: Record<string, Shares> = {};
    for (const slug of slugs) {
      const sd = sigDepto[slug];
      const c = coordDepto[slug];
      const sh = deCoord({
        m: c.m + shock.m + normalEstandar(rand) * sd.m,
        lib: c.lib + shock.lib + normalEstandar(rand) * sd.lib,
        izq: c.izq + shock.izq + normalEstandar(rand) * sd.izq,
        otr: c.otr + shock.otr + normalEstandar(rand) * sd.otr,
      });
      sharesSim[slug] = sh;
      const lider = espacioLider(sh);
      ganadas[slug][lider] += 1;
      deptosEsp[lider] += 1 / sims;
      const total = entradas.bancas2027[slug] ?? 0;
      if (total > 0) {
        const bancasSh = paraBancas(sh);
        const reparto = dhondt(ESPACIOS_BANCAS.map((k) => bancasSh[k]), total);
        const may = Math.floor(total / 2) + 1;
        reparto.forEach((b, i) => {
          bancasEsp[slug][ESPACIOS_BANCAS[i]] += b;
          if (b >= may) mayoriaCnt[slug][ESPACIOS_BANCAS[i]] += 1;
        });
      }
    }
    provGana[espacioLider(agregar(sharesSim, pesos))] += 1;
  }

  // 5. Armado del resultado.
  const resultados: DeptoProy[] = [];
  const bancasActual = bancasVacias();
  const bancasProy = bancasVacias();
  const bancasEsper = bancasVacias();
  const deptosGanados = vacio();
  let total2023 = 0;
  let total2027 = 0;
  for (const d of deptos) {
    const base = baseDepto[d.slug];
    if (!base) continue;
    const proy = protoDepto[d.slug];
    const lider = espacioLider(proy);
    const segundo = espacioSegundo(proy);
    const probGana = vacio();
    for (const k of ESPACIOS_PROY) probGana[k] = (ganadas[d.slug][k] / sims) * 100;
    const ultimaShares = ultimaFoto?.shares[d.slug] ?? null;
    const ganador2023 = entradas.ganador2023[d.slug] ?? null;
    const actual = entradas.concejos2023[d.slug] ?? null;
    const total = entradas.bancas2027[d.slug] ?? 0;

    let bancas: BancasProyectadas | null = null;
    if (total > 0) {
      const puntual = repartoPuntual(paraBancas(proy), total);
      const esperadas: Partial<Record<EspacioKey, number>> = {};
      const probMayoria: Partial<Record<EspacioKey, number>> = {};
      for (const k of ESPACIOS_BANCAS) {
        esperadas[k] = bancasEsp[d.slug][k] / sims;
        probMayoria[k] = (mayoriaCnt[d.slug][k] / sims) * 100;
        bancasEsper[k] += esperadas[k] as number;
        bancasProy[k] += puntual[k] ?? 0;
      }
      bancas = {
        total,
        mayoria: Math.floor(total / 2) + 1,
        proy: puntual,
        esperadas,
        probMayoria,
        control: controlDe(puntual, total),
        actual,
        control2023: actual ? controlDe(actual.porEspacio, actual.bancas) : null,
      };
      total2027 += total;
    }
    if (actual) {
      total2023 += actual.bancas;
      for (const k of ESPACIOS_PROY) bancasActual[k] += actual.porEspacio[k] ?? 0;
    }
    deptosGanados[lider] += 1;
    const loc = enc?.deptos[d.slug];
    resultados.push({
      slug: d.slug,
      nombre: d.nombre,
      ultima: ultimaShares,
      base,
      proy,
      lider,
      segundo,
      margen: proy[lider] - proy[segundo],
      probGana,
      probLider: probGana[lider],
      ganador2023,
      vuelco: ganador2023 !== null && ganador2023 !== lider,
      encuesta: loc && loc.n >= 30 ? { n: loc.n, shares: normalizar(loc.shares) } : null,
      bancas,
    });
  }

  const pcts = vacio();
  for (const k of ESPACIOS_PROY) pcts[k] = (provGana[k] / sims) * 100;
  const ultimaProv = ultimaFoto ? agregar(ultimaFoto.shares, pesos) : baseProv;

  return {
    hoy: params.hoy,
    parametros: {
      mov: { m: mov.m, lib: mov.lib, izq: mov.izq },
      encuesta: enc ? { origen: enc.origen, etiqueta: enc.etiqueta, n: enc.n, fecha: enc.fecha, indecisos: enc.indecisos } : null,
      libConcejos: modoLib,
      ratioLib,
    },
    ultimaEleccion: ultimaFoto ? { id: ultimaFoto.id, label: ultimaFoto.label, fecha: ultimaFoto.fecha } : null,
    fotos: ordenadas.map((f) => ({ id: f.id, label: f.label, fecha: f.fecha, peso: f.peso })),
    provincia: {
      ultima: ultimaProv,
      base: baseProv,
      proy: proyProv,
      lider: espacioLider(proyProv),
      segundo: espacioSegundo(proyProv),
      margen: proyProv[espacioLider(proyProv)] - proyProv[espacioSegundo(proyProv)],
      probGana: pcts,
      deptosGanados,
      deptosEsperados: deptosEsp,
    },
    deptos: resultados.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    bancas: { total2023, total2027, actual: bancasActual, proy: bancasProy, esperadas: bancasEsper },
    encuesta: enc ? { peso, ajuste, sigmaEncuesta: sigEnc, deptosConDato } : null,
    incertidumbre: { prov: sigPEf, dep: sigD },
    backtest: bt,
    simulaciones: sims,
  };
}
