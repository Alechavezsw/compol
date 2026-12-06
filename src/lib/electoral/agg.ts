/**
 * Agregaciones puras sobre los datos por mesa (sin acceso a archivos): se pueden
 * probar con `node --test` y se reutilizan en cualquier nivel del territorio.
 */
import type { CargoId, ElectionCargoRaw, ElectionRaw, EspacioKey, MesaRaw, Partido, Territorio } from "./types";

export type Fila = { partido: Partido; votos: number; pct: number };

export type Resumen = {
  mesas: number;
  mesasEscrutadas: number;
  /** Padrón de todas las mesas del alcance. */
  electores: number;
  /** Padrón de las mesas ya escrutadas (base de la participación). */
  electoresEscrutados: number;
  votantes: number;
  positivos: number;
  blancos: number;
  nulos: number;
  /** Impugnados, recurridos y de comando. */
  otros: number;
  /** % de votantes sobre el padrón de mesas escrutadas. */
  participacion: number | null;
  /** Ordenadas de mayor a menor; el % es sobre votos positivos. */
  filas: Fila[];
  ganador: Fila | null;
  segundo: Fila | null;
  /** Diferencia en puntos porcentuales entre primero y segundo. */
  margen: number | null;
  espacios: Record<EspacioKey, number>;
};

const ESPACIOS_VACIOS = (): Record<EspacioKey, number> => ({
  peronismo: 0,
  cambio: 0,
  libertario: 0,
  izquierda: 0,
  otros: 0,
});

type Acc = {
  mesas: number;
  escrutadas: number;
  electores: number;
  electoresEscrutados: number;
  blancos: number;
  nulos: number;
  otros: number;
  partidos: number[];
};

const nuevoAcc = (n: number): Acc => ({
  mesas: 0,
  escrutadas: 0,
  electores: 0,
  electoresEscrutados: 0,
  blancos: 0,
  nulos: 0,
  otros: 0,
  partidos: new Array(n).fill(0),
});

export function cargoDe(e: ElectionRaw, cargoId: CargoId): ElectionCargoRaw | null {
  return e.cargos.find((c) => c.id === cargoId) ?? null;
}

function cerrar(acc: Acc, cargo: ElectionCargoRaw): Resumen {
  const positivos = acc.partidos.reduce((s, v) => s + v, 0);
  const votantes = positivos + acc.blancos + acc.nulos + acc.otros;
  const filas: Fila[] = cargo.partidos
    .map((partido, i) => ({
      partido,
      votos: acc.partidos[i] ?? 0,
      pct: positivos > 0 ? ((acc.partidos[i] ?? 0) / positivos) * 100 : 0,
    }))
    .sort((a, b) => b.votos - a.votos);
  const espacios = ESPACIOS_VACIOS();
  for (const f of filas) espacios[f.partido.espacio] += f.votos;
  const ganador = positivos > 0 ? (filas[0] ?? null) : null;
  const segundo = positivos > 0 ? (filas[1] ?? null) : null;
  return {
    mesas: acc.mesas,
    mesasEscrutadas: acc.escrutadas,
    electores: acc.electores,
    electoresEscrutados: acc.electoresEscrutados,
    votantes,
    positivos,
    blancos: acc.blancos,
    nulos: acc.nulos,
    otros: acc.otros,
    participacion: acc.electoresEscrutados > 0 ? (votantes / acc.electoresEscrutados) * 100 : null,
    filas,
    ganador,
    segundo,
    margen: ganador && segundo ? ganador.pct - segundo.pct : null,
    espacios,
  };
}

/** Agrupa las mesas con `keyOf` (devolver null descarta la mesa) y resume cada grupo. */
export function agrupar<K extends string | number>(
  e: ElectionRaw,
  cargoId: CargoId,
  keyOf: (m: MesaRaw) => K | null,
): Map<K, Resumen> {
  const cargo = cargoDe(e, cargoId);
  const out = new Map<K, Resumen>();
  if (!cargo) return out;
  const accs = new Map<K, Acc>();
  e.mesas.forEach((m, i) => {
    const key = keyOf(m);
    if (key === null) return;
    let acc = accs.get(key);
    if (!acc) {
      acc = nuevoAcc(cargo.partidos.length);
      accs.set(key, acc);
    }
    acc.mesas += 1;
    acc.electores += m[2];
    const fila = cargo.filas[i];
    if (!m[3] || !fila) return; // mesa no escrutada: cuenta en el padrón, no en los votos
    acc.escrutadas += 1;
    acc.electoresEscrutados += m[2];
    acc.blancos += fila[0];
    acc.nulos += fila[1];
    acc.otros += fila[2];
    for (let p = 0; p < acc.partidos.length; p++) acc.partidos[p] += fila[3 + p] ?? 0;
  });
  for (const [key, acc] of accs) out.set(key, cerrar(acc, cargo));
  return out;
}

const vacio = (e: ElectionRaw, cargoId: CargoId): Resumen | null => {
  const cargo = cargoDe(e, cargoId);
  return cargo ? cerrar(nuevoAcc(cargo.partidos.length), cargo) : null;
};

/** Resumen de toda la provincia. */
export function resumenProvincia(e: ElectionRaw, cargoId: CargoId): Resumen | null {
  return agrupar(e, cargoId, () => "sj").get("sj") ?? vacio(e, cargoId);
}

export function mapaCircuitoADepto(t: Territorio): Map<string, number> {
  return new Map(t.circuitos.map((c) => [c.id, c.depto]));
}

export function resumenPorDepartamento(e: ElectionRaw, cargoId: CargoId, t: Territorio): Map<number, Resumen> {
  const depto = mapaCircuitoADepto(t);
  return agrupar(e, cargoId, (m) => depto.get(m[1]) ?? null);
}

export function resumenPorCircuito(
  e: ElectionRaw,
  cargoId: CargoId,
  t: Territorio,
  deptoId?: number,
): Map<string, Resumen> {
  const depto = mapaCircuitoADepto(t);
  return agrupar(e, cargoId, (m) => (deptoId === undefined || depto.get(m[1]) === deptoId ? m[1] : null));
}

export function resumenDeDepartamento(e: ElectionRaw, cargoId: CargoId, t: Territorio, deptoId: number) {
  const depto = mapaCircuitoADepto(t);
  return agrupar(e, cargoId, (m) => (depto.get(m[1]) === deptoId ? deptoId : null)).get(deptoId) ?? vacio(e, cargoId);
}

export function resumenDeCircuito(e: ElectionRaw, cargoId: CargoId, circuitoId: string) {
  return agrupar(e, cargoId, (m) => (m[1] === circuitoId ? circuitoId : null)).get(circuitoId) ?? vacio(e, cargoId);
}

export type PadronGrupo = { mesas: number; electores: number };

/** Padrón (electores y mesas) por grupo, sin mirar los votos: sirve para cualquier elección. */
export function padronPor<K extends string | number>(
  e: ElectionRaw,
  keyOf: (m: MesaRaw) => K | null,
): Map<K, PadronGrupo> {
  const out = new Map<K, PadronGrupo>();
  for (const m of e.mesas) {
    const key = keyOf(m);
    if (key === null) continue;
    const g = out.get(key) ?? { mesas: 0, electores: 0 };
    g.mesas += 1;
    g.electores += m[2];
    out.set(key, g);
  }
  return out;
}

export type MesaFila = {
  mesa: number;
  electores: number;
  escrutada: boolean;
  /** Nombre del local de votación (solo 2025). */
  local: string | null;
  votantes: number;
  participacion: number | null;
  positivos: number;
  blancos: number;
  nulos: number;
  otros: number;
  /** Votos por partido en el orden de `partidos` del cargo. */
  votos: number[];
  /** Índice (en `partidos`) del más votado de la mesa. */
  ganador: number | null;
};

/** Detalle mesa por mesa de un circuito. */
export function mesasDeCircuito(e: ElectionRaw, cargoId: CargoId, circuitoId: string): MesaFila[] {
  const cargo = cargoDe(e, cargoId);
  if (!cargo) return [];
  const out: MesaFila[] = [];
  e.mesas.forEach((m, i) => {
    if (m[1] !== circuitoId) return;
    const fila = cargo.filas[i];
    const escrutada = Boolean(m[3]) && fila !== null;
    const votos = escrutada && fila ? fila.slice(3) : cargo.partidos.map(() => 0);
    const positivos = votos.reduce((s, v) => s + v, 0);
    const blancos = escrutada && fila ? fila[0] : 0;
    const nulos = escrutada && fila ? fila[1] : 0;
    const otros = escrutada && fila ? fila[2] : 0;
    const votantes = positivos + blancos + nulos + otros;
    let ganador: number | null = null;
    if (positivos > 0) {
      let best = 0;
      votos.forEach((v, idx) => {
        if (v > votos[best]) best = idx;
      });
      ganador = best;
    }
    out.push({
      mesa: m[0],
      electores: m[2],
      escrutada,
      local: m[4] >= 0 ? (e.locales[m[4]]?.nombre ?? null) : null,
      votantes,
      participacion: escrutada && m[2] > 0 ? (votantes / m[2]) * 100 : null,
      positivos,
      blancos,
      nulos,
      otros,
      votos,
      ganador,
    });
  });
  return out.sort((a, b) => a.mesa - b.mesa);
}

/** Cargo "principal" para series históricas: diputados si existe, si no el que haya. */
export function cargoPrincipal(e: { cargos: { id: CargoId }[] }, preferido?: CargoId): CargoId | null {
  if (preferido && e.cargos.some((c) => c.id === preferido)) return preferido;
  if (e.cargos.some((c) => c.id === "diputados")) return "diputados";
  return e.cargos[0]?.id ?? null;
}

/** Votos de un resumen en el orden de `partidos` del cargo (para tablas con una columna por partido). */
export function votosPorPartido(r: Resumen, cargo: { partidos: Partido[] }): number[] {
  const byId = new Map(r.filas.map((f) => [f.partido.id, f.votos]));
  return cargo.partidos.map((p) => byId.get(p.id) ?? 0);
}

/** Índice (en `partidos` del cargo) del partido ganador de un resumen. */
export function indiceGanador(r: Resumen, cargo: { partidos: Partido[] }): number | null {
  if (!r.ganador) return null;
  const i = cargo.partidos.findIndex((p) => p.id === r.ganador!.partido.id);
  return i >= 0 ? i : null;
}

/** % de cada espacio sobre votos positivos. */
export function pctEspacios(r: Resumen): Record<EspacioKey, number> {
  const out = { peronismo: 0, cambio: 0, libertario: 0, izquierda: 0, otros: 0 } as Record<EspacioKey, number>;
  if (r.positivos <= 0) return out;
  for (const k of Object.keys(out) as EspacioKey[]) out[k] = (r.espacios[k] / r.positivos) * 100;
  return out;
}

/** Espacio con más votos (null si no hay votos positivos). */
export function espacioGanador(r: Resumen): EspacioKey | null {
  if (r.positivos <= 0) return null;
  let best: EspacioKey | null = null;
  for (const k of Object.keys(r.espacios) as EspacioKey[]) {
    if (best === null || r.espacios[k] > r.espacios[best]) best = k;
  }
  return best;
}
