/**
 * Concejos Deliberantes de San Juan tras las municipales del 14 de mayo de 2023.
 *
 * El Tribunal Electoral publicó el escrutinio con votos por agrupación, subagrupación y lista, pero no
 * una planilla abierta con las bancas. Acá se reconstruyen aplicando la fórmula del sistema SIPAD:
 *   1. las bancas del Concejo se reparten entre las agrupaciones por D'Hondt sobre sus votos positivos;
 *   2. dentro de cada agrupación, por D'Hondt entre las listas que alcanzaron el 10 % de los votos de
 *      su agrupación (el piso que la prensa menciona al explicar las bancas que se cayeron).
 * El tamaño de cada Concejo y las excepciones salen de lo publicado por Diario de Cuyo, Tiempo de San Juan,
 * Los Andes y San Juan 8; el resultado se contrastó departamento por departamento con los repartos y las
 * nóminas que informaron esos medios (ver tests/electoral.test.mts).
 */
import type { CargoMunicipal } from "./municipales";
import type { EspacioKey } from "./types";

export type ConcejoInfo = {
  /** Cantidad de concejales del departamento. */
  bancas: number;
  /** «informado»: surge de lo que publicó la prensa. «estimado»: no hay dato publicado y se supone el mínimo legal. */
  origen: "informado" | "estimado";
  /** Agrupaciones a las que el Tribunal no les asignó banca aunque la fórmula pura se la daría. */
  excluir?: string[];
  nota?: string;
};

export const CONCEJOS_2023: Record<string, ConcejoInfo> = {
  capital: {
    bancas: 12,
    origen: "informado",
    excluir: ["Desarrollo y Libertad"],
    nota: "Según el recuento definitivo del Tribunal, Cambia San Juan se quedó con 7 de las 12 bancas. Aplicada sola, la fórmula le daba una banca a Desarrollo y Libertad; se respeta lo que informó la prensa.",
  },
  rawson: { bancas: 12, origen: "informado" },
  chimbas: { bancas: 10, origen: "informado" },
  rivadavia: { bancas: 10, origen: "informado" },
  pocito: { bancas: 8, origen: "informado" },
  "santa-lucia": { bancas: 8, origen: "informado" },
  caucete: { bancas: 7, origen: "informado" },
  albardon: { bancas: 6, origen: "informado" },
  sarmiento: {
    bancas: 6,
    origen: "informado",
    nota: "Dos dirigentes (Mauricio Cendón y José Calderón) pidieron al Tribunal revisar el reparto de este Concejo; la nota de 2023 no dice cómo terminó, aunque Calderón no figura entre los seis ediles que nombran las notas de 2025 y 2026.",
  },
  jachal: { bancas: 6, origen: "informado" },
  "25-de-mayo": { bancas: 6, origen: "informado" },
  "9-de-julio": { bancas: 5, origen: "informado" },
  "san-martin": { bancas: 5, origen: "informado" },
  calingasta: { bancas: 5, origen: "informado" },
  ullum: { bancas: 5, origen: "informado" },
  zonda: { bancas: 5, origen: "informado" },
  angaco: {
    bancas: 5,
    origen: "informado",
    nota: "Cinco concejales: así lo informó Tiempo de San Juan en 2022 y la nota de octubre de 2026 sobre el Censo dice que seguirá con cinco. Con ese tamaño la fórmula coincide con los cuatro del frente oficialista que cuenta la prensa. No se publicó el reparto por lista.",
  },
  iglesia: {
    bancas: 5,
    origen: "informado",
    nota: "Cinco concejales, según una nota de 2017 y la de octubre de 2026 sobre el Censo, que dice que seguirá con cinco. No se publicó el reparto de 2023: el que se muestra es el calculado con los votos.",
  },
  "valle-fertil": {
    bancas: 5,
    origen: "informado",
    nota: "Cinco concejales: la nota de octubre de 2026 sobre el Censo dice que seguirá con cinco y la de septiembre de 2025 nombra a cinco. La fórmula da cuatro bancas de San Juan por Todos en cuatro internas distintas y una de Unidos por San Juan, como cuenta la prensa.",
  },
};

/** Una lista debe reunir al menos este porcentaje de los votos de su agrupación para recibir bancas. */
export const PISO_LISTA = 0.1;

export type BancasAgrupacion = { nombre: string; corto: string; espacio: EspacioKey; votos: number; bancas: number };
export type BancasLista = {
  agrupacion: string;
  corto: string;
  espacio: EspacioKey;
  sub: string;
  candidato: string;
  lista?: number;
  votos: number;
  /** % sobre los votos de su agrupación. */
  pctAgrupacion: number;
  bancas: number;
};
export type RepartoConcejo = { total: number; agrupaciones: BancasAgrupacion[]; listas: BancasLista[] };

/** D'Hondt: devuelve cuántas bancas recibe cada elemento. Ante empate, el de más votos. */
export function dhondt(votos: number[], bancas: number): number[] {
  const out = votos.map(() => 0);
  for (let i = 0; i < bancas; i++) {
    let mejor = -1;
    let q = -1;
    votos.forEach((v, j) => {
      const c = v / (out[j] + 1);
      if (c > q || (c === q && mejor >= 0 && v > votos[mejor])) {
        q = c;
        mejor = j;
      }
    });
    if (mejor >= 0 && q > 0) out[mejor]++;
  }
  return out;
}

export function repartirBancas(c: CargoMunicipal, bancas: number, excluir: string[] = []): RepartoConcejo {
  const candidatas = c.agrupaciones.filter((a) => !excluir.includes(a.nombre));
  const porAgrupacion = dhondt(candidatas.map((a) => a.votos), bancas);
  const agrupaciones: BancasAgrupacion[] = [];
  const listas: BancasLista[] = [];

  candidatas.forEach((a, i) => {
    const n = porAgrupacion[i];
    agrupaciones.push({ nombre: a.nombre, corto: a.corto, espacio: a.espacio, votos: a.votos, bancas: n });
  });

  for (const a of c.agrupaciones) {
    const n = agrupaciones.find((x) => x.nombre === a.nombre)?.bancas ?? 0;
    const todas = a.subs.flatMap((s) => s.listas.map((l) => ({ ...l, sub: s.nombre })));
    const conPiso = todas.filter((l) => a.votos > 0 && l.votos / a.votos >= PISO_LISTA);
    const habilitadas = conPiso.length > 0 ? conPiso : todas;
    const reparto = new Map<(typeof todas)[number], number>();
    if (n > 0) dhondt(habilitadas.map((l) => l.votos), n).forEach((b, k) => reparto.set(habilitadas[k], b));
    for (const l of todas) {
      listas.push({
        agrupacion: a.nombre,
        corto: a.corto,
        espacio: a.espacio,
        sub: l.sub,
        candidato: l.candidato,
        lista: l.lista,
        votos: l.votos,
        pctAgrupacion: a.votos > 0 ? (l.votos / a.votos) * 100 : 0,
        bancas: reparto.get(l) ?? 0,
      });
    }
  }
  listas.sort((x, y) => y.bancas - x.bancas || y.votos - x.votos);
  agrupaciones.sort((x, y) => y.bancas - x.bancas || y.votos - x.votos);
  return { total: bancas, agrupaciones, listas };
}

/** Reparto de un departamento; nulo si no se conoce el tamaño de su Concejo. */
export function repartoDelDepartamento(slug: string, c: CargoMunicipal): { info: ConcejoInfo; reparto: RepartoConcejo } | null {
  const info = CONCEJOS_2023[slug];
  if (!info) return null;
  return { info, reparto: repartirBancas(c, info.bancas, info.excluir) };
}

/** Bancas por subagrupación (las internas de cada frente) dentro de un reparto. */
export function bancasPorSub(r: RepartoConcejo): { agrupacion: string; sub: string; bancas: number }[] {
  const m = new Map<string, { agrupacion: string; sub: string; bancas: number }>();
  for (const l of r.listas) {
    if (!l.bancas) continue;
    const k = `${l.agrupacion}|${l.sub}`;
    const prev = m.get(k) ?? { agrupacion: l.agrupacion, sub: l.sub, bancas: 0 };
    prev.bancas += l.bancas;
    m.set(k, prev);
  }
  return [...m.values()].sort((a, b) => b.bancas - a.bancas);
}

// ------------------------------------------------------------------ 2027

/**
 * Concejos que crecen en diciembre de 2027: el Censo 2022 subió la población de seis departamentos y la
 * ley fija la cantidad de concejales según los habitantes. El resto mantiene su tamaño.
 */
export const CAMBIOS_2027: Record<string, number> = {
  chimbas: 12,
  rivadavia: 11,
  pocito: 9,
  "santa-lucia": 9,
  albardon: 7,
  "san-martin": 6,
};

/** Bancas de un Concejo en el período que empieza en diciembre de 2027. */
export const bancas2027 = (slug: string): number => CAMBIOS_2027[slug] ?? CONCEJOS_2023[slug]?.bancas ?? 0;

// ------------------------------------------------------------------ nombres

export type Fuente = { label: string; url: string };
export type Concejal = { nombre: string; detalle?: string };
export type NominaConcejo = {
  /** true: están todos los concejales del departamento; false: solo los que la prensa nombró. */
  completa: boolean;
  concejales: Concejal[];
  nota?: string;
  fuentes: Fuente[];
};

const TIEMPO = "https://www.tiempodesanjuan.com/";
const DDC = "https://www.diariodecuyo.com.ar/";

const F = {
  sanJuan8Rawson: {
    label: "San Juan 8 · Así quedó conformado el Concejo Deliberante de Rawson (10/12/2023)",
    url: "https://www.sanjuan8.com/san-juan/asi-quedo-conformado-el-concejo-deliberante-rawson-n1261086",
  },
  ddcAliados: {
    label: "Diario de Cuyo · De los cuatro partidos socios de Orrego, el PRO fue el único que perdió concejales (23/05/2023)",
    url: DDC + "noticias/de-los-cuatro-partidos-socios-de-orrego-el-pro-fue-el-unico-que-perdio-concejales-45431.html",
  },
  tiempoConcejos2024: {
    label: "Tiempo de San Juan · Lo que dejó el 2024 y los desafíos para el año que viene de cinco Concejos Deliberantes (15/12/2024)",
    url: TIEMPO + "politica/lo-que-dejo-el-2024-y-los-desafios-el-ano-que-viene-cinco-concejos-deliberantes-n391279/amp",
  },
  tiempoGranSJ: {
    label: "Tiempo de San Juan · Cómo quedó distribuido el poder político en los Concejos Deliberantes del Gran San Juan (28/09/2023)",
    url: TIEMPO + "politica/como-quedo-distribuido-el-poder-politico-los-concejos-deliberantes-del-gran-san-juan-n359359",
  },
  tiempoCapital: {
    label: "Tiempo de San Juan · Quiénes serán los concejales que asumirán en Capital (17/05/2023)",
    url: TIEMPO + "politica/quienes-seran-los-concejales-que-asumiran-capital-n349881",
  },
  tiempoChimbas: {
    label: "Tiempo de San Juan · El tironeo por un concejal de Chimbas que le terminó saliendo a Daniela Rodríguez (24/05/2023)",
    url: TIEMPO + "politica/el-tironeo-un-concejal-chimbas-que-le-termino-saliendo-daniela-rodriguez-n350418",
  },
  tiempoCenso2027: {
    label: "Tiempo de San Juan · El Censo redibuja la representación política de San Juan: qué cambiará en 2027 (08/10/2026)",
    url: TIEMPO + "politica/el-censo-redibuja-la-representacion-politica-de-san-juan-que-cambiara-en-2027_1791416805",
  },
  ddcLLA: {
    label: "Diario de Cuyo · La Libertad Avanza exhibió los concejales que controla en San Juan (19/01/2026)",
    url: DDC + "politica/la-libertad-avanza-exhibio-los-concejales-que-controla-en-san-juan-y-saco-la-calculadora-para-la-proyeccion-al-2027-1821760.html",
  },
  ddcSarmiento2023: {
    label: "Diario de Cuyo · Un concejal electo pelea por el ingreso de otro candidato (26/05/2023)",
    url: "https://diariodecuyo.com.ar/politica/Un-concejal-electo-pelea-por-el-ingreso-de-otro-candidato-20230526-0064.html",
  },
  tiempoSarmiento2026: {
    label: "Tiempo de San Juan · Sarmiento: mapa político de un departamento con frentes en duda tras el salto de un concejal (03/02/2026)",
    url: TIEMPO + "politica/sarmiento-mapa-politico-un-departamento-frentes-duda-el-salto-un-concejal-n430453",
  },
  tiempoSarmiento2025: {
    label: "Tiempo de San Juan · Otro Concejo Deliberante de San Juan, en guerra judicial por la presidencia",
    url: TIEMPO + "politica/otro-concejo-deliberante-san-juan-guerra-judicial-la-presidencia-n422346",
  },
  ddcCaucete2023: {
    label: "Diario de Cuyo · Cómo piensa el militante radical de 21 años que fue electo concejal en Caucete (18/05/2023)",
    url: "https://diariodecuyo.com.ar/politica/Como-piensa-el-militante-radical-de-21-anos-que-fue-electo-concejal-en-Caucete-20230518-0039.html",
  },
  ddcCaucete2023b: {
    label: "Diario de Cuyo · Caucete: renuncia de una edil y pelea de suplentes por una banca clave (02/12/2023)",
    url: DDC + "noticias/caucete-renuncia-de-una-edil-y-pelea-de-suplentes-por-una-banca-clave-1577750.html",
  },
  tiempoCaucete2025: {
    label: "Tiempo de San Juan · La sesión del antes y después en Caucete: los concejales rosistas armaron bloque propio (27/11/2025)",
    url: TIEMPO + "politica/la-sesion-del-antes-y-despues-caucete-los-concejales-rosas-armaron-bloque-propio-incluida-la-edil-bloquista-n417665",
  },
  tiempoExodo2025: {
    label: "Tiempo de San Juan · El éxodo de concejales bloquistas al orreguismo: se suman Caucete y 25 de Mayo a Valle Fértil (23/09/2025)",
    url: TIEMPO + "politica/el-exodo-concejales-bloquistas-al-orreguismo-se-suman-caucete-y-25-mayo-valle-fertil-n412385",
  },
  tiempoCalingasta2024: {
    label: "Tiempo de San Juan · Calingasta tiene voluntad política de adherir al RIGI pese al conflicto interno (30/08/2024)",
    url: TIEMPO + "politica/calingasta-tiene-voluntad-politica-adherir-al-rigi-pese-al-conflicto-interno-carbajal-n383222",
  },
  tiempoCalingasta2026: {
    label: "Tiempo de San Juan · Sorpresiva paz en Calingasta: qué hay detrás de la nueva relación entre el Concejo y el intendente (15/02/2026)",
    url: TIEMPO + "politica/sorpresiva-paz-calingasta-que-hay-detras-la-nueva-relacion-el-concejo-y-el-intendente-n423202",
  },
  ddcAngaco2026: {
    label: "Diario de Cuyo · Caso José Castro: los concejales señalados por la polémica ordenanza en Angaco se defendieron (13/03/2026)",
    url: DDC + "politica/caso-jose-castro-los-concejales-senalados-la-polemica-ordenanza-angaco-se-defendieron-n6568129",
  },
  tiempoAngaco2022: {
    label: "Tiempo de San Juan · La convulsión institucional en Angaco suma nuevos rounds (03/07/2022)",
    url: TIEMPO + "politica/la-convulsion-institucional-angaco-suma-nuevos-rounds-y-el-panorama-es-vidrioso-las-internas-n329788/amp",
  },
  tiempoJachal2024: {
    label: "Tiempo de San Juan · Alerta y preocupación tras declarar a Pampa del Chañar como zona libre de minería (12/09/2024)",
    url: TIEMPO + "politica/alerta-y-preocupacion-declarar-pampa-del-chanar-como-zona-libre-mineria-n384114",
  },
  tiempoSanMartin2025: {
    label: "Tiempo de San Juan · San Juan cuenta con un nuevo playón deportivo que homenajea a una leyenda del ciclismo (05/06/2025)",
    url: TIEMPO + "departamentales/san-juan-cuenta-un-nuevo-playon-deportivo-que-homenajea-una-leyenda-del-ciclismo-n403781",
  },
  tiempoSanMartin2026: {
    label: "Tiempo de San Juan · Jóvenes sanjuaninos manifestaron su fe en San Martín (07/09/2026)",
    url: TIEMPO + "departamentales/jovenes-sanjuaninos-manifestaron-su-fe-en-san-martin_1788781564",
  },
  tiempoZonda2026: {
    label: "Tiempo de San Juan · Zonda, con el regreso de un viejo conocido y el cierre de la primera alianza para el 2027 (10/05/2026)",
    url: TIEMPO + "politica/zonda-el-regreso-un-viejo-conocido-y-el-cierre-la-primera-alianza-el-2027-n429903",
  },
  ddcSantaLucia2026: {
    label: "Diario de Cuyo · ¿Quién es la nueva concejal de Santa Lucía? (04/03/2026)",
    url: DDC + "politica/quien-es-la-nueva-concejal-santa-lucia-una-funcionaria-del-rinon-del-kanki-orrego-n6567329",
  },
} satisfies Record<string, Fuente>;

/** Fuentes con las que se contrastó el reparto de bancas de cada departamento. */
export const FUENTES_BANCAS: Fuente[] = [
  {
    label: "Diario de Cuyo · Concejos: en la mayoría deberá haber acuerdos entre aliados (20/05/2023)",
    url: "https://diariodecuyo.com.ar/politica/Concejos-en-la-mayoria-debera-haber-acuerdos-entre-aliados-en-los-frentes-20230520-0062.html",
  },
  {
    label: "Los Andes · Laciar gobernará Capital con mayoría en el Concejo Deliberante (17/05/2023)",
    url: "https://www.losandes.com.ar/politica/laciar-gobernara-capital-con-mayoria-en-el-concejo-deliberante",
  },
  {
    label: "Los Andes · Rodríguez amplió su dominio en el Concejo Deliberante chimbero (23/05/2023)",
    url: "https://www.losandes.com.ar/politica/recalculando-rodriguez-amplio-su-dominio-en-el-concejo-deliberante-chimbero",
  },
  F.tiempoGranSJ,
  F.tiempoCenso2027,
  F.sanJuan8Rawson,
];

const ALIADOS = "Dato de la prensa: concejal de un partido aliado de Orrego (PRO, UCR, Actuar o Dignidad Ciudadana)";

export const NOMINAS_CONCEJOS: Record<string, NominaConcejo> = {
  rawson: {
    completa: true,
    fuentes: [F.sanJuan8Rawson, F.tiempoGranSJ],
    nota: "Concejales que asumieron el 10 de diciembre de 2023. Somos Rawson (5) y San Juan Vuelve (3) son las dos internas de San Juan por Todos; Cambia San Juan tiene 3 y Libertarios de Rawson, 1. Algunos nombres se escriben distinto según el medio.",
    concejales: [
      { nombre: "Ignacio Coronado Sáez", detalle: "Peronismo · preside el Concejo" },
      { nombre: "Daniel Poblete", detalle: "Peronismo · presidente del bloque Somos Rawson" },
      { nombre: "Adriana Díaz", detalle: "Peronismo" },
      { nombre: "Vanina Andino Gilabert", detalle: "Peronismo" },
      { nombre: "Gustavo Sosa", detalle: "Peronismo" },
      { nombre: "Gabriela Sosa", detalle: "Peronismo · presidenta del bloque San Juan Vuelve" },
      { nombre: "Azucena Ríos", detalle: "Peronismo" },
      { nombre: "Maximiliano Alessi", detalle: "Peronismo" },
      { nombre: "Pedro Calvo", detalle: "Juntos por el Cambio · presidente del bloque Cambia San Juan" },
      { nombre: "Antonio Ruíz", detalle: "Juntos por el Cambio" },
      { nombre: "Modesto Fernández", detalle: "Juntos por el Cambio" },
      { nombre: "Luciano de la Presilla", detalle: "La Libertad Avanza · bloque Libertarios de Rawson" },
    ],
  },
  capital: {
    completa: true,
    fuentes: [F.tiempoCapital, F.tiempoGranSJ, F.tiempoConcejos2024, F.ddcAliados],
    nota: "Siete de Cambia San Juan (tres de Susana Laciar, tres de Rodolfo Colombo y uno de Eduardo Cerimedo) y cinco del peronismo, según el reparto que informó la prensa. Lucero pasó después a Hacemos por San Juan, según Tiempo de San Juan (12/2024).",
    concejales: [
      { nombre: "Elio Martos", detalle: "Cambia San Juan · lista de Susana Laciar · preside el Concejo" },
      { nombre: "Mónica Lobos", detalle: "Cambia San Juan · lista de Susana Laciar · vicepresidenta" },
      { nombre: "Alberto Dávila", detalle: "Cambia San Juan · lista de Susana Laciar" },
      { nombre: "Pablo Usín", detalle: "Cambia San Juan · Actuar, lista de Rodolfo Colombo" },
      { nombre: "Mariano Domínguez", detalle: "Cambia San Juan · Actuar, lista de Rodolfo Colombo" },
      { nombre: "Eliana Luján", detalle: "Cambia San Juan · PRO, lista de Rodolfo Colombo" },
      { nombre: "Mirtha Ríos", detalle: "Cambia San Juan · lista de Eduardo Cerimedo" },
      { nombre: "Horacio Lucero", detalle: "Peronismo · lista de Emilio Baistrocchi" },
      { nombre: "Ariel Palma", detalle: "Peronismo · lista de Emilio Baistrocchi" },
      { nombre: "Beatriz Muñoz", detalle: "Peronismo · lista de Emilio Baistrocchi" },
      { nombre: "Dante Javier García", detalle: "Peronismo · San Juan Vuelve (Leonardo Gioja)" },
      { nombre: "Alejandra González Moscheni", detalle: "Peronismo · San Juan Vuelve (Leonardo Gioja)" },
    ],
  },
  chimbas: {
    completa: true,
    fuentes: [F.tiempoChimbas, F.tiempoGranSJ, F.tiempoConcejos2024, F.ddcLLA],
    nota: "Seis de Chimbas Te Quiero (la lista de Daniela Rodríguez), uno de San Juan Vuelve (Daiana Luna), dos de Cambia San Juan y uno de Desarrollo y Libertad. Julio Godoy renunció y ocupó su banca Leonela Yúdica. Un medio escribe «Isidro» y otro «Ariel» Rivero.",
    concejales: [
      { nombre: "Ivana Cortez", detalle: "Peronismo · Chimbas Te Quiero (Daniela Rodríguez)" },
      { nombre: "Leonela Yúdica", detalle: "Peronismo · Chimbas Te Quiero · ocupó la banca de Julio Godoy, que renunció" },
      { nombre: "Noelia Tortarolo", detalle: "Peronismo · Chimbas Te Quiero · preside el Concejo" },
      { nombre: "Ariel Rivero", detalle: "Peronismo · Chimbas Te Quiero · presidente provisorio" },
      { nombre: "María Arredondo", detalle: "Peronismo · Chimbas Te Quiero" },
      { nombre: "Augusto Bernabé Neira", detalle: "Peronismo · Chimbas Te Quiero" },
      { nombre: "Luciano Cano", detalle: "Peronismo · San Juan Vuelve, lista de Daiana Luna" },
      { nombre: "Eduardo Rodríguez", detalle: "Cambia San Juan · PRO, lista de Mauricio Camacho" },
      { nombre: "Eduardo Núñez", detalle: "Cambia San Juan · lista de Ricardo Buteler" },
      { nombre: "Griselda Chávez", detalle: "La Libertad Avanza · lema Desarrollo y Libertad" },
    ],
  },
  "santa-lucia": {
    completa: true,
    fuentes: [F.tiempoGranSJ, F.tiempoConcejos2024, F.ddcSantaLucia2026],
    nota: "Cinco del orreguismo y tres del peronismo. En marzo de 2026 asumió Noelia Rivero en lugar de Analía Vilches, vicepresidenta del Concejo que pasó a la Secretaría de Cultura provincial; esa nota no aclara a quién de la lista de 2023 corresponde Vilches.",
    concejales: [
      { nombre: "Juan Manuel Roca", detalle: "Cambia San Juan · orreguismo · preside el Concejo" },
      { nombre: "Silvia Fuentes", detalle: "Cambia San Juan · orreguismo" },
      { nombre: "Luis Estévez", detalle: "Cambia San Juan · orreguismo" },
      { nombre: "Natalia Sánchez", detalle: "Cambia San Juan · orreguismo" },
      { nombre: "Héctor Martínez", detalle: "Cambia San Juan · orreguismo" },
      { nombre: "Guillermo González", detalle: "Peronismo · lista de Lucio González" },
      { nombre: "Etel Porres", detalle: "Peronismo · lista de Lucio González" },
      { nombre: "Humberto González", detalle: "Peronismo · lista de Lucio González" },
    ],
  },
  rivadavia: {
    completa: true,
    fuentes: [F.tiempoGranSJ, F.tiempoConcejos2024],
    nota: "Seis de Cambia San Juan y cuatro del peronismo. Una nota de 2023 llama «Mónica» a la concejal que en 2024 figura como «Beatriz» Castro.",
    concejales: [
      { nombre: "Carolina Correa Corts", detalle: "Cambia San Juan · lista de Sergio Miodowsky · preside el Concejo" },
      { nombre: "Pedro Ríos", detalle: "Cambia San Juan · lista de Sergio Miodowsky" },
      { nombre: "Cristian Morales", detalle: "Cambia San Juan · lista de Sergio Miodowsky" },
      { nombre: "Marcelo Barros", detalle: "Cambia San Juan · acuerdo con Nancy Picón" },
      { nombre: "Herman Cuk", detalle: "Cambia San Juan · con Luciana Cuk" },
      { nombre: "José Luis Atencio", detalle: "Cambia San Juan" },
      { nombre: "Romina Albarracín", detalle: "Peronismo · línea de Alejandra Venerando" },
      { nombre: "Martín Videla", detalle: "Peronismo · línea de Francisco Guevara" },
      { nombre: "Sergio Carrión", detalle: "Peronismo · giojismo, lista de Facundo Perrone" },
      { nombre: "Beatriz Castro", detalle: "Peronismo · giojismo, lista de Facundo Perrone" },
    ],
  },
  pocito: {
    completa: false,
    fuentes: [F.tiempoGranSJ, F.ddcLLA],
    nota: "De los ocho, cuatro son del intendente Fabián Aballay, uno del giojismo y tres de la oposición: un libertario y dos de Juntos por el Cambio, cuyos nombres no se publicaron.",
    concejales: [
      { nombre: "Flavio Quadri", detalle: "Peronismo · lista de Fabián Aballay · preside el Concejo" },
      { nombre: "Yuliana Romero", detalle: "Peronismo · lista de Fabián Aballay" },
      { nombre: "Oscar Arévalo", detalle: "Peronismo · lista de Fabián Aballay" },
      { nombre: "Mónica Navarro", detalle: "Peronismo · lista de Fabián Aballay" },
      { nombre: "Cristina Orellano", detalle: "Peronismo · giojismo, lista de Gladys Díaz" },
      { nombre: "Juan Alfaro", detalle: "La Libertad Avanza · lema Desarrollo y Libertad" },
    ],
  },
  caucete: {
    completa: true,
    fuentes: [F.ddcCaucete2023, F.ddcCaucete2023b, F.tiempoCaucete2025],
    nota: "Cinco peronistas (tres de la lista de Romina Rosas y dos de la de Sonia Recabarren) y dos de Cambia San Juan. En 2025 los tres de Rosas armaron el bloque Vamos Caucete. Adriana Ginestar renunció en diciembre de 2023 al ser designada fiscal; Miriam Abrego reclamó la banca por paridad de género y en 2025 figura Pedro Gómez como concejal.",
    concejales: [
      { nombre: "José Luis Giménez", detalle: "Peronismo · lista de Romina Rosas · preside el Concejo · Vamos Caucete" },
      { nombre: "Luis Roca", detalle: "Peronismo · lista de Romina Rosas · Vamos Caucete" },
      { nombre: "Marina Poblete", detalle: "Peronismo · lista de Romina Rosas · bloque bloquista, Vamos Caucete" },
      { nombre: "Franco Buffagni", detalle: "Peronismo · lista de Sonia Recabarren" },
      { nombre: "Pedro Gómez", detalle: "Peronismo · lista de Sonia Recabarren · ocupa la banca de Adriana Ginestar" },
      { nombre: "Emanuel Castro", detalle: "Cambia San Juan" },
      { nombre: "Ramiro Fernández", detalle: "Cambia San Juan · UCR · tenía 21 años al ser electo" },
    ],
  },
  "25-de-mayo": {
    completa: false,
    fuentes: [F.tiempoExodo2025],
    nota: "Seis concejales: tres peronistas, dos del orreguismo y una bloquista. Faltan dos peronistas, entre ellos el presidente del Concejo, cuyos nombres la nota no trae completos.",
    concejales: [
      { nombre: "Alfredo Villegas", detalle: "Peronismo" },
      { nombre: "Gabriel Alcaraz", detalle: "Orreguismo · PRO" },
      { nombre: "Daniela Berenguer", detalle: "Orreguismo" },
      { nombre: "Sandra Quiroga", detalle: "Bloquismo" },
    ],
  },
  "valle-fertil": {
    completa: true,
    fuentes: [F.tiempoExodo2025, F.tiempoCenso2027],
    nota: "Tres peronistas, uno del orreguismo y una bloquista que abrió su propio bloque en 2025. La nota no da la cantidad total; los cinco nombres coinciden con las cinco bancas.",
    concejales: [
      { nombre: "Jorge Castro", detalle: "Peronismo · preside el Concejo" },
      { nombre: "Rosana Calívar", detalle: "Peronismo" },
      { nombre: "Sergio Álvarez", detalle: "Peronismo" },
      { nombre: "Pedro Calvo", detalle: "Orreguismo" },
      { nombre: "Mónica Rivero", detalle: "Bloque Bloquista" },
    ],
  },
  calingasta: {
    completa: true,
    fuentes: [F.tiempoCalingasta2024, F.tiempoCalingasta2026],
    nota: "Concejo de cinco miembros. Santos Zárate preside desde diciembre de 2025 y reemplazó a Patricia Castillo. Un medio escribe «Juan» y otro «Sebastián» Ramos.",
    concejales: [
      { nombre: "Santos Zárate", detalle: "Preside el Concejo desde diciembre de 2025" },
      { nombre: "Patricia Castillo", detalle: "Presidenta hasta diciembre de 2025" },
      { nombre: "Heber Tapia", detalle: "Vinculado al diputado provincial Jorge Castañeda" },
      { nombre: "Nora Olivares", detalle: "Entró por Robert Garcés" },
      { nombre: "Juan Ramos", detalle: "Entró por Robert Garcés" },
    ],
  },
  angaco: {
    completa: false,
    fuentes: [F.ddcAngaco2026, F.tiempoAngaco2022, F.ddcAliados],
    nota: "Concejo de cinco miembros. Faltan nombres de uno de los ediles.",
    concejales: [
      { nombre: "Alberto De Los Ríos", detalle: "Preside el Concejo (2026)" },
      { nombre: "Alejandro Paredes" },
      { nombre: "Roberto López" },
      { nombre: "Andrés Olivera", detalle: "Cambia San Juan · UCR" },
    ],
  },
  jachal: {
    completa: true,
    fuentes: [F.tiempoJachal2024, F.ddcAliados],
    nota: "Nómina de septiembre de 2024. Casas y Táñez figuran como concejales de la oposición en notas de 2026.",
    concejales: [
      { nombre: "Héctor Sánchez" },
      { nombre: "Mariela Mesías" },
      { nombre: "Walter Berón" },
      { nombre: "Sonia Araya" },
      { nombre: "Gema Casas", detalle: "Oposición" },
      { nombre: "Felipe Táñez", detalle: "Oposición · UCR" },
    ],
  },
  "san-martin": {
    completa: true,
    fuentes: [F.tiempoSanMartin2025, F.tiempoSanMartin2026],
    nota: "Ninguna nota publica la nómina oficial: los cinco nombres surgen de actos oficiales de 2025 y 2026 y coinciden con las cinco bancas. No se informó a qué bloque pertenece cada uno.",
    concejales: [
      { nombre: "Edgar Orozco", detalle: "Preside el Concejo" },
      { nombre: "Julio Salman" },
      { nombre: "Analía Escudero" },
      { nombre: "María Belén Romero" },
      { nombre: "Roberto Páez" },
    ],
  },
  sarmiento: {
    completa: true,
    fuentes: [F.ddcSarmiento2023, F.tiempoSarmiento2025, F.tiempoSarmiento2026],
    nota: "Tres de la lista del intendente Alfredo Castro (Cambia San Juan) y tres del peronismo. Lucas Gómez dejó Cambia San Juan en diciembre de 2025 y se acercó a La Libertad Avanza. Mauricio Cendón y José Calderón pidieron al Tribunal revisar el reparto en 2023; la nota no dice cómo terminó, pero Calderón no figura entre los seis de 2025 y 2026.",
    concejales: [
      { nombre: "Lucas Gómez", detalle: "Lista de Alfredo Castro · preside el Concejo · hoy cerca de La Libertad Avanza" },
      { nombre: "José Luis Fernández", detalle: "Cambia San Juan · lista de Alfredo Castro" },
      { nombre: "Valeria Ríos", detalle: "Cambia San Juan · lista de Alfredo Castro" },
      { nombre: "Diego Cortéz", detalle: "Peronismo · Vamos San Juan, lista de David Mortensen" },
      { nombre: "Mauricio Cendón", detalle: "Peronismo · Vamos San Juan, lista de Alberto Hensel" },
      { nombre: "Marcela González", detalle: "Peronismo · Vamos San Juan, lista de Alberto Hensel" },
    ],
  },
  albardon: {
    completa: false,
    fuentes: [F.ddcAliados, F.tiempoCenso2027],
    nota: ALIADOS,
    concejales: [
      { nombre: "Natacha Cereceda", detalle: "PRO" },
      { nombre: "Jorge Colomer", detalle: "UCR" },
    ],
  },
  iglesia: { completa: false, fuentes: [F.ddcAliados], nota: ALIADOS, concejales: [{ nombre: "Paulo Esquivel", detalle: "UCR" }] },
  zonda: {
    completa: false,
    fuentes: [F.tiempoZonda2026],
    nota: "Referente de la oposición en el Concejo, según Tiempo de San Juan (05/2026).",
    concejales: [{ nombre: "Víctor Montaño", detalle: "Oposición" }],
  },
};
