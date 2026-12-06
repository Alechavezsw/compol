/**
 * Zonas pendulares y puntos de quiebre: qué departamentos y circuitos cambiaron de lado entre elecciones, cuáles son
 * bastiones y cuántos votos separan a cada uno de dar vuelta el resultado. Funciones puras sobre los resultados por mesa
 * de las elecciones nacionales (cargo de diputados), así se prueban con los mismos JSON que usa la aplicación.
 */
import { cargoPrincipal, resumenPorCircuito, resumenPorDepartamento, type Resumen } from "./agg";
import type { ElectionRaw, EspacioKey, Territorio } from "./types";

/** Los cuatro espacios que pueden «ganar» una zona; «otros» reúne fuerzas muy distintas y no se trata como favorito. */
export const PRINCIPALES: EspacioKey[] = ["peronismo", "cambio", "libertario", "izquierda"];
const TODOS: EspacioKey[] = [...PRINCIPALES, "otros"];

export type ClaseZona = "disputado" | "pendular" | "inclinado" | "bastion";
export const CLASES: ClaseZona[] = ["disputado", "pendular", "inclinado", "bastion"];

/** Por debajo de esta ventaja (puntos sobre votos positivos) una zona se considera disputada. */
export const UMBRAL_DISPUTADO = 5;
/** Desde esta ventaja, sin haber cambiado de líder, una zona es un bastión. */
export const UMBRAL_BASTION = 15;
/** Una zona que cambió de líder y todavía está por debajo de esta ventaja se considera pendular. */
export const UMBRAL_PENDULAR = 15;

export const CLASE_INFO: Record<ClaseZona, { label: string; detalle: string }> = {
  disputado: {
    label: "Disputado",
    detalle: `Ventaja de menos de ${UMBRAL_DISPUTADO} puntos en la última elección.`,
  },
  pendular: {
    label: "Pendular",
    detalle: `Cambió de espacio líder entre elecciones y la ventaja actual es menor a ${UMBRAL_PENDULAR} puntos.`,
  },
  inclinado: {
    label: "Inclinado",
    detalle: `Se inclina con claridad hacia un espacio (entre ${UMBRAL_DISPUTADO} y ${UMBRAL_BASTION} puntos), o cambió de líder pero con una ventaja amplia.`,
  },
  bastion: {
    label: "Bastión",
    detalle: `Siempre el mismo líder, con ${UMBRAL_BASTION} puntos de ventaja o más.`,
  },
};

export type PuntoZona = {
  eleccion: string;
  label: string;
  fecha: string;
  /** Votos positivos de la zona en esa elección. */
  votos: number;
  /** Votos positivos por espacio. */
  votosPorEspacio: Record<EspacioKey, number>;
  /** % de cada espacio sobre votos positivos. */
  pct: Record<EspacioKey, number>;
  lider: EspacioKey;
  segundo: EspacioKey;
  /** Ventaja del primero sobre el segundo, en puntos sobre votos positivos. */
  margen: number;
};

export type Zona = {
  /** Slug del departamento o id del circuito. */
  id: string;
  nombre: string;
  depto: { id: number; slug: string; nombre: string };
  /** Padrón de la zona en la última elección. */
  electores: number;
  /** De la elección más antigua a la más reciente. */
  serie: PuntoZona[];
  /** Datos de la última elección. */
  votos: number;
  lider: EspacioKey;
  segundo: EspacioKey;
  margen: number;
  ventaja: number;
  /** Cuántos votantes tendrían que cambiar del primero al segundo para invertir el resultado. */
  paraDarVuelta: number;
  /** Veces que cambió el espacio líder entre elecciones consecutivas. */
  cambiosDeLider: number;
  /** Promedio de votos (en puntos) que cambiaron de espacio entre elecciones consecutivas; null con una sola elección. */
  movimiento: number | null;
  clase: ClaseZona;
};

export type Ranking = { lider: EspacioKey; segundo: EspacioKey; ventaja: number; margen: number };

/** Primero y segundo entre los espacios principales, con la ventaja en votos y en puntos sobre positivos. */
export function liderYSegundo(votosPorEspacio: Record<EspacioKey, number>, positivos: number): Ranking {
  // El orden de PRINCIPALES desempata de forma estable: el resultado no depende de cómo vengan los datos.
  const orden = PRINCIPALES.map((k, i) => ({ k, v: votosPorEspacio[k] ?? 0, i })).sort((a, b) => b.v - a.v || a.i - b.i);
  const ventaja = orden[0].v - orden[1].v;
  return { lider: orden[0].k, segundo: orden[1].k, ventaja, margen: positivos > 0 ? (ventaja / positivos) * 100 : 0 };
}

/** Votantes que deben pasarse del primero al segundo para que éste lo supere (cada cambio acorta la distancia en dos). */
export function votosParaDarVuelta(ventaja: number): number {
  return Math.floor(Math.max(0, ventaja) / 2) + 1;
}

export function clasificar(margen: number, cambiosDeLider: number): ClaseZona {
  if (margen < UMBRAL_DISPUTADO) return "disputado";
  if (cambiosDeLider > 0 && margen < UMBRAL_PENDULAR) return "pendular";
  if (cambiosDeLider === 0 && margen >= UMBRAL_BASTION) return "bastion";
  return "inclinado";
}

/** Porcentaje del electorado que cambió de espacio entre dos fotos (distancia de variación total). */
export function movimientoEntre(a: Record<EspacioKey, number>, b: Record<EspacioKey, number>): number {
  return TODOS.reduce((s, k) => s + Math.abs((a[k] ?? 0) - (b[k] ?? 0)), 0) / 2;
}

function punto(e: ElectionRaw, r: Resumen): PuntoZona | null {
  if (r.positivos <= 0) return null;
  const votosPorEspacio = { ...r.espacios };
  const pct = {} as Record<EspacioKey, number>;
  for (const k of TODOS) pct[k] = (votosPorEspacio[k] / r.positivos) * 100;
  const rk = liderYSegundo(votosPorEspacio, r.positivos);
  return {
    eleccion: e.id,
    label: e.nombre,
    fecha: e.fecha,
    votos: r.positivos,
    votosPorEspacio,
    pct,
    lider: rk.lider,
    segundo: rk.segundo,
    margen: rk.margen,
  };
}

function armarZona(
  base: { id: string; nombre: string; depto: Zona["depto"] },
  serie: PuntoZona[],
  electores: number,
): Zona | null {
  const ultima = serie[serie.length - 1];
  if (!ultima) return null;
  let cambios = 0;
  const saltos: number[] = [];
  for (let i = 1; i < serie.length; i++) {
    if (serie[i].lider !== serie[i - 1].lider) cambios += 1;
    saltos.push(movimientoEntre(serie[i - 1].pct, serie[i].pct));
  }
  const rk = liderYSegundo(ultima.votosPorEspacio, ultima.votos);
  return {
    ...base,
    electores,
    serie,
    votos: ultima.votos,
    lider: rk.lider,
    segundo: rk.segundo,
    margen: rk.margen,
    ventaja: rk.ventaja,
    paraDarVuelta: votosParaDarVuelta(rk.ventaja),
    cambiosDeLider: cambios,
    movimiento: saltos.length ? saltos.reduce((s, v) => s + v, 0) / saltos.length : null,
    clase: clasificar(rk.margen, cambios),
  };
}

/**
 * Analiza todas las zonas de un nivel con las elecciones que tengan cargo de diputados, de la más antigua a la más reciente.
 * Una zona sin votos en la última elección se omite; si le faltan elecciones anteriores, su serie es más corta.
 */
export function analizarZonas(elecciones: ElectionRaw[], t: Territorio, nivel: "departamento" | "circuito"): Zona[] {
  const orden = elecciones
    .filter((e) => cargoPrincipal(e, "diputados") !== null)
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (orden.length === 0) return [];

  const resumenes = orden.map((e) => {
    const cargo = cargoPrincipal(e, "diputados")!;
    return nivel === "departamento"
      ? { e, porDepto: resumenPorDepartamento(e, cargo, t), porCircuito: null }
      : { e, porDepto: null, porCircuito: resumenPorCircuito(e, cargo, t) };
  });
  const ultimaId = orden[orden.length - 1].id;
  const deptoDe = new Map(t.departamentos.map((d) => [d.id, d]));
  const defs =
    nivel === "departamento"
      ? t.departamentos.map((d) => ({ clave: d.id as number | string, id: d.slug, nombre: d.nombre, depto: d }))
      : t.circuitos.flatMap((c) => {
          const d = deptoDe.get(c.depto);
          return d ? [{ clave: c.id as number | string, id: c.id, nombre: c.nombre, depto: d }] : [];
        });

  const out: Zona[] = [];
  for (const def of defs) {
    const serie: PuntoZona[] = [];
    let electores = 0;
    for (const x of resumenes) {
      const r = (x.porDepto ? x.porDepto.get(def.clave as number) : x.porCircuito?.get(def.clave as string)) ?? null;
      if (!r) continue;
      const p = punto(x.e, r);
      if (!p) continue;
      serie.push(p);
      electores = r.electores;
    }
    // Una zona que ya no tiene votos en la última elección (por ejemplo, un circuito que se unificó) no entra en el análisis actual.
    if (serie[serie.length - 1]?.eleccion !== ultimaId) continue;
    const zona = armarZona({ id: def.id, nombre: def.nombre, depto: { id: def.depto.id, slug: def.depto.slug, nombre: def.depto.nombre } }, serie, electores);
    if (zona) out.push(zona);
  }
  return out;
}

// ---------------------------------------------------------------- resúmenes

export type ResumenClases = Record<ClaseZona, { zonas: number; electores: number; votos: number }>;

export function contarClases(zonas: Zona[]): ResumenClases {
  const out = Object.fromEntries(CLASES.map((c) => [c, { zonas: 0, electores: 0, votos: 0 }])) as ResumenClases;
  for (const z of zonas) {
    out[z.clase].zonas += 1;
    out[z.clase].electores += z.electores;
    out[z.clase].votos += z.votos;
  }
  return out;
}

export type Banda = { hasta: number; zonas: number; electores: number };

/** Cuántas zonas (y cuánto padrón) están a menos de cada ventaja, en puntos. */
export function bandas(zonas: Zona[], cortes: number[] = [3, 5, 10]): Banda[] {
  return cortes.map((hasta) => {
    const dentro = zonas.filter((z) => z.margen < hasta);
    return { hasta, zonas: dentro.length, electores: dentro.reduce((s, z) => s + z.electores, 0) };
  });
}

export type ResumenProvincial = Ranking & {
  votos: number;
  paraDarVuelta: number;
  /** Departamentos que lidera cada espacio en la última elección. */
  deptosPorEspacio: Record<EspacioKey, number>;
};

/** Total provincial de la última elección, sumando los departamentos. */
export function resumenProvincial(deptos: Zona[]): ResumenProvincial | null {
  if (deptos.length === 0) return null;
  const votosPorEspacio = Object.fromEntries(TODOS.map((k) => [k, 0])) as Record<EspacioKey, number>;
  const deptosPorEspacio = Object.fromEntries(TODOS.map((k) => [k, 0])) as Record<EspacioKey, number>;
  let votos = 0;
  for (const d of deptos) {
    const u = d.serie[d.serie.length - 1];
    for (const k of TODOS) votosPorEspacio[k] += u.votosPorEspacio[k];
    votos += u.votos;
    deptosPorEspacio[d.lider] += 1;
  }
  const rk = liderYSegundo(votosPorEspacio, votos);
  return { ...rk, votos, paraDarVuelta: votosParaDarVuelta(rk.ventaja), deptosPorEspacio };
}

/** Movimiento medio de un conjunto de zonas, ponderado por padrón. */
export function movimientoMedio(zonas: Zona[]): number | null {
  const con = zonas.filter((z) => z.movimiento !== null && z.electores > 0);
  const peso = con.reduce((s, z) => s + z.electores, 0);
  return peso > 0 ? con.reduce((s, z) => s + (z.movimiento as number) * z.electores, 0) / peso : null;
}

// ---------------------------------------------------------------- filtros de la pantalla

export const ORDENES = ["cercanos", "movimiento", "padron"] as const;
export type OrdenZonas = (typeof ORDENES)[number];

export const ORDEN_LABEL: Record<OrdenZonas, string> = {
  cercanos: "Más cerca de cambiar (votos para dar vuelta)",
  movimiento: "Más movimiento entre elecciones",
  padron: "Más padrón",
};

export type FiltrosZonas = { depto: string; clase: ClaseZona | "todas"; orden: OrdenZonas; todos: boolean };

type Fuente = URLSearchParams | Record<string, string | string[] | undefined>;

function leer(src: Fuente, key: string): string {
  if (src instanceof URLSearchParams) return src.get(key) ?? "";
  const v = src[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Lee y valida los filtros de la URL (entrada del usuario: lo que no se reconoce vuelve al valor inicial). */
export function leerFiltrosZonas(src: Fuente, slugs: string[]): FiltrosZonas {
  const depto = leer(src, "depto");
  const clase = leer(src, "clase");
  const orden = leer(src, "orden");
  return {
    depto: slugs.includes(depto) ? depto : "",
    clase: (CLASES as string[]).includes(clase) ? (clase as ClaseZona) : "todas",
    orden: (ORDENES as readonly string[]).includes(orden) ? (orden as OrdenZonas) : "cercanos",
    todos: leer(src, "todos") === "1",
  };
}

const CLAVE_ORDEN: Record<OrdenZonas, (z: Zona) => number> = {
  cercanos: (z) => z.paraDarVuelta,
  movimiento: (z) => -(z.movimiento ?? -1),
  padron: (z) => -z.electores,
};

/** Ordena sin modificar la lista original; el desempate es el nombre, para que el orden sea estable. */
export function ordenarZonas(zonas: Zona[], orden: OrdenZonas): Zona[] {
  const clave = CLAVE_ORDEN[orden];
  return zonas.slice().sort((a, b) => clave(a) - clave(b) || a.nombre.localeCompare(b.nombre, "es"));
}

export function filtrarZonas(zonas: Zona[], f: Pick<FiltrosZonas, "depto" | "clase">): Zona[] {
  return zonas.filter((z) => (!f.depto || z.depto.slug === f.depto) && (f.clase === "todas" || z.clase === f.clase));
}
