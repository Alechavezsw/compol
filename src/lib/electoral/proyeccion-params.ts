/**
 * Parámetros de la pantalla de proyecciones (viajan en la URL, así un escenario se puede compartir y la
 * acción del servidor recalcula exactamente lo mismo). Todo se valida y se acota: la URL es entrada del usuario.
 */
import { normalizar, vacio, type EncuestaEntrada, type LibConcejos } from "./proyeccion";

export const MOV_MAX = 15;

export type ParamsProyeccion = {
  /** «ninguna», «manual» o `${surveyId}~${questionId}` de una encuesta propia. */
  enc: string;
  mov: { m: number; lib: number; izq: number };
  manual: { pe: number; ca: number; li: number; iz: number; ot: number; n: number; fecha: string };
  /** Cómo se miden los libertarios al repartir las bancas de los Concejos. */
  libConcejos: LibConcejos;
  /** Organización a mirar (solo la usa la administración central). */
  org: string;
};

export const PARAMS_INICIALES: ParamsProyeccion = {
  enc: "auto",
  mov: { m: 0, lib: 0, izq: 0 },
  manual: { pe: 0, ca: 0, li: 0, iz: 0, ot: 0, n: 600, fecha: "" },
  libConcejos: "municipal",
  org: "",
};

type Fuente = URLSearchParams | Record<string, string | string[] | undefined>;

function leer(src: Fuente, key: string): string {
  if (src instanceof URLSearchParams) return src.get(key) ?? "";
  const v = src[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Número decimal con coma o punto, acotado; si no es válido devuelve `def`. */
export function numero(v: string, min: number, max: number, def: number): number {
  const n = Number(v.trim().replace(",", "."));
  if (!v.trim() || !Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

const RE_FUENTE = /^[A-Za-z0-9_-]{1,64}~[A-Za-z0-9_-]{1,64}$/;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_UUID = /^[0-9a-f-]{36}$/i;

export function leerParams(src: Fuente): ParamsProyeccion {
  const enc = leer(src, "enc");
  const fecha = leer(src, "man_f");
  const org = leer(src, "org");
  return {
    enc: enc === "ninguna" || enc === "manual" || RE_FUENTE.test(enc) ? enc : "auto",
    mov: {
      m: numero(leer(src, "mov_m"), -MOV_MAX, MOV_MAX, 0),
      lib: numero(leer(src, "mov_lib"), -MOV_MAX, MOV_MAX, 0),
      izq: numero(leer(src, "mov_izq"), -MOV_MAX, MOV_MAX, 0),
    },
    manual: {
      pe: numero(leer(src, "man_pe"), 0, 100, 0),
      ca: numero(leer(src, "man_ca"), 0, 100, 0),
      li: numero(leer(src, "man_li"), 0, 100, 0),
      iz: numero(leer(src, "man_iz"), 0, 100, 0),
      ot: numero(leer(src, "man_ot"), 0, 100, 0),
      n: Math.round(numero(leer(src, "man_n"), 1, 100000, 600)),
      fecha: RE_FECHA.test(fecha) ? fecha : "",
    },
    libConcejos: leer(src, "lc") === "nacional" ? "nacional" : "municipal",
    org: RE_UUID.test(org) ? org : "",
  };
}

/** Querystring con solo lo que se apartó del valor inicial. */
export function aQuery(p: ParamsProyeccion): string {
  const q = new URLSearchParams();
  if (p.org) q.set("org", p.org);
  if (p.enc !== "auto") q.set("enc", p.enc);
  if (p.mov.m) q.set("mov_m", String(p.mov.m));
  if (p.mov.lib) q.set("mov_lib", String(p.mov.lib));
  if (p.mov.izq) q.set("mov_izq", String(p.mov.izq));
  if (p.libConcejos === "nacional") q.set("lc", "nacional");
  if (p.enc === "manual") {
    q.set("man_pe", String(p.manual.pe));
    q.set("man_ca", String(p.manual.ca));
    q.set("man_li", String(p.manual.li));
    q.set("man_iz", String(p.manual.iz));
    q.set("man_ot", String(p.manual.ot));
    q.set("man_n", String(p.manual.n));
    if (p.manual.fecha) q.set("man_f", p.manual.fecha);
  }
  return q.toString();
}

/** Encuesta cargada a mano: porcentajes entre quienes ya definieron su voto (se reescalan a 100). */
export function entradaManual(m: ParamsProyeccion["manual"]): EncuestaEntrada | null {
  const suma = m.pe + m.ca + m.li + m.iz + m.ot;
  if (suma <= 0) return null;
  const acc = vacio();
  acc.peronismo = m.pe;
  acc.cambio = m.ca;
  acc.libertario = m.li;
  acc.izquierda = m.iz;
  acc.otros = m.ot;
  return {
    origen: "manual",
    etiqueta: "Carga manual",
    n: m.n,
    fecha: m.fecha || null,
    provincia: normalizar(acc),
    indecisos: null,
    deptos: {},
  };
}
