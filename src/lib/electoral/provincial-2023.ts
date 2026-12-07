/**
 * Elección provincial del 2 de julio de 2023 (gobernador, San Juan).
 *
 * No hay datos abiertos por mesa de esta elección (la organizó el Tribunal
 * Electoral Provincial, no la DINE). Se cargan solo los totales oficiales y el
 * ganador por departamento, tal como los publicaron el Tribunal y la prensa
 * local; por eso esta elección no tiene detalle por circuito ni por mesa.
 */
import type { EspacioKey } from "./types";

export const PROVINCIAL_2023 = {
  id: "2023-provincial",
  nombre: "Provinciales 2023",
  fecha: "2023-07-02",
  cargo: "Gobernador y vicegobernador",
  /** Sistema de lemas (SiPAD): el lema suma los votos de sus sublemas. */
  nota: "Se votó con sistema de lemas: cada frente (lema) suma los votos de sus fórmulas (sublemas).",
  electoresRegistrados: 603_276,
  votantes: 441_285,
  positivos: 433_456,
  blancos: 2_537,
  nulos: 5_292,
  lemas: [
    {
      nombre: "Unidos por San Juan",
      formula: "Marcelo Orrego – Fabián Martín",
      votos: 223_642,
      espacio: "cambio" as EspacioKey,
    },
    {
      nombre: "San Juan por Todos",
      formula: "José Luis Gioja / Rubén Uñac (sublemas)",
      votos: 190_450,
      espacio: "peronismo" as EspacioKey,
    },
    {
      nombre: "Desarrollo y Libertad",
      formula: "Sublemas libertarios",
      votos: 15_892,
      espacio: "libertario" as EspacioKey,
    },
    {
      nombre: "FIT – Unidad",
      formula: "Cristian Jurado – Gloria Cimino",
      votos: 3_472,
      espacio: "izquierda" as EspacioKey,
    },
  ],
  /** Lema ganador en cada departamento (por slug). 10 para Orrego y 9 para San Juan por Todos. */
  ganadorPorDepto: {
    "25-de-mayo": "peronismo",
    "9-de-julio": "cambio",
    albardon: "peronismo",
    angaco: "cambio",
    calingasta: "peronismo",
    capital: "cambio",
    caucete: "cambio",
    chimbas: "peronismo",
    iglesia: "cambio",
    jachal: "peronismo",
    pocito: "peronismo",
    rawson: "cambio",
    rivadavia: "cambio",
    "san-martin": "peronismo",
    "santa-lucia": "cambio",
    sarmiento: "cambio",
    ullum: "peronismo",
    "valle-fertil": "cambio",
    zonda: "peronismo",
  } as Record<string, EspacioKey>,
  fuentes: [
    {
      label: "Wikipedia · Elecciones provinciales de San Juan de 2023 (cita el escrutinio del Tribunal Electoral)",
      url: "https://es.wikipedia.org/wiki/Elecciones_provinciales_de_San_Juan_de_2023",
    },
    {
      label: "Tiempo de San Juan · Quién ganó, departamento por departamento",
      url: "https://www.tiempodesanjuan.com/politica/elecciones-san-juan-quien-gano-departamento-departamento-n352984",
    },
    {
      label: "Diario de Cuyo · Escrutinio definitivo, departamento por departamento",
      url: "https://www.diariodecuyo.com.ar/noticias/dieron-a-conocer-el-escrutinio-definitivo-departamento-por-departamento-como-termino-la-eleccion-51936.html",
    },
  ],
};

/** % de un lema sobre votos positivos. */
export const pctProvincial = (votos: number) => (votos / PROVINCIAL_2023.positivos) * 100;
