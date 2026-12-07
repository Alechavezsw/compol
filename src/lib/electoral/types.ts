/**
 * Tipos del módulo Electoral (San Juan). Los JSON de `src/data/electoral/san-juan`
 * los genera `scripts/electoral/build-san-juan.mjs` a partir de los resultados
 * provisorios por mesa de la Dirección Nacional Electoral.
 */

/** Clasificación orientativa propia para poder comparar elecciones con alianzas distintas. */
export type EspacioKey = "peronismo" | "cambio" | "libertario" | "izquierda" | "otros";

export type CargoId = "presidente" | "senador" | "diputados";

export type Partido = {
  id: string;
  /** Nombre oficial de la agrupación. */
  nombre: string;
  /** Nombre corto para tablas y gráficos. */
  corto: string;
  espacio: EspacioKey;
  color: string;
};

export type ElectionCargoRaw = {
  id: CargoId;
  label: string;
  partidos: Partido[];
  /** Una fila por mesa (mismo orden que `mesas`): [blancos, nulos, otros, ...votos por partido]. */
  filas: (number[] | null)[];
};

/** [número de mesa, id de circuito, electores, escrutada (0/1), índice en `locales` (-1 si no hay)] */
export type MesaRaw = [mesa: number, circuito: string, electores: number, escrutada: 0 | 1, local: number];

export type LocalRaw = {
  codigo: string;
  nombre: string;
  direccion: string;
  localidad: string;
};

export type TipoEleccion = "PASO" | "GENERAL" | "BALOTAJE";

export type ElectionRaw = {
  id: string;
  nombre: string;
  fecha: string;
  tipo: TipoEleccion;
  recuento: string;
  fuente: string;
  cargos: ElectionCargoRaw[];
  mesas: MesaRaw[];
  locales: LocalRaw[];
};

export type ElectionIndexItem = {
  id: string;
  nombre: string;
  fecha: string;
  tipo: TipoEleccion;
  fuente: string;
  cargos: { id: CargoId; label: string }[];
  mesas: number;
  electores: number;
};

export type Departamento = { id: number; nombre: string; slug: string };
/** `id` es texto: algunos circuitos llevan sufijo ("90A"). */
export type Circuito = { id: string; nombre: string; depto: number };
export type Territorio = { departamentos: Departamento[]; circuitos: Circuito[] };
