/**
 * Lectura en lenguaje natural de una proyección: hallazgos automáticos («comparaciones inteligentes»),
 * el resumen que se le pasa a la IA y las respuestas locales cuando no hay IA disponible. Todo es
 * determinístico: las cifras salen del modelo, la IA solo las interpreta.
 */
import { ESPACIOS } from "./espacios";
import { pct1, puntos } from "./format";
import {
  ESPACIOS_PROY,
  aCoord,
  type CalibracionEncuestas,
  type DeptoProy,
  type Proyeccion,
} from "./proyeccion";
import type { EspacioKey } from "./types";

export type Hallazgo = {
  id: string;
  tono: "ok" | "alerta" | "info";
  titulo: string;
  detalle: string;
};

/** Contexto que el modelo no lleva adentro: calibración de encuestas públicas y rendimiento libertario municipal. */
export type ContextoTexto = {
  calibracion: CalibracionEncuestas | null;
  /** % provincial de los libertarios en las municipales y en las generales de 2023 (misma población, distinto tipo de elección). */
  libertariosMunicipal: { municipal: number; nacional: number } | null;
};

export const etiqueta = (k: EspacioKey) => ESPACIOS[k].label;
const pct0 = (v: number) => `${Math.round(v)} %`;

const sinTildes = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function textoControl(c: EspacioKey | null) {
  return c ? `mayoría de ${etiqueta(c)}` : "sin mayoría propia";
}

export function hallazgosDe(p: Proyeccion, ctx: ContextoTexto): Hallazgo[] {
  const out: Hallazgo[] = [];
  const prov = p.provincia;
  const lid = prov.lider;
  const seg = prov.segundo;

  out.push({
    id: "provincia",
    tono: prov.probGana[lid] >= 70 ? "ok" : "alerta",
    titulo: `${etiqueta(lid)} llega adelante en el total provincial`,
    detalle:
      `La proyección le da ${pct1(prov.proy[lid])} frente a ${pct1(prov.proy[seg])} de ${etiqueta(seg)} (${puntos(prov.margen)}). ` +
      `En las simulaciones gana ${pct0(prov.probGana[lid])} de las veces; ${etiqueta(seg)}, ${pct0(prov.probGana[seg])}.` +
      (prov.probGana[lid] < 70 ? " Es una ventaja que el error típico del modelo puede dar vuelta." : ""),
  });

  const cambios = ESPACIOS_PROY.map((k) => ({ k, d: prov.proy[k] - prov.ultima[k] }))
    .filter((x) => Math.abs(x.d) >= 1.5)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  if (cambios.length && p.ultimaEleccion) {
    out.push({
      id: "vs-ultima",
      tono: "info",
      titulo: `Qué cambia respecto de ${p.ultimaEleccion.label.split(" (")[0]}`,
      detalle:
        cambios.map((c) => `${etiqueta(c.k)} ${puntos(c.d)}`).join(" · ") +
        ". El modelo promedia varias elecciones (las municipales de 2023 fueron más favorables al peronismo que las nacionales de 2025), por eso no repite el último resultado.",
    });
  }

  const vuelcos = p.deptos.filter((d) => d.vuelco);
  out.push({
    id: "vuelcos",
    tono: vuelcos.length ? "alerta" : "ok",
    titulo: vuelcos.length ? `${vuelcos.length} departamento${vuelcos.length === 1 ? "" : "s"} cambiaría${vuelcos.length === 1 ? "" : "n"} de signo` : "Ningún departamento cambia de signo",
    detalle: vuelcos.length
      ? vuelcos
          .map((d) => `${d.nombre}: del espacio del intendente 2023 (${etiqueta(d.ganador2023 as EspacioKey)}) a ${etiqueta(d.lider)} con ${pct0(d.probLider)} de probabilidad`)
          .join(". ") + "."
      : "En todos los departamentos el espacio que lidera la proyección es el mismo del intendente electo en 2023.",
  });

  const disputa = p.deptos.filter((d) => d.probLider < 65).sort((a, b) => a.probLider - b.probLider);
  if (disputa.length) {
    out.push({
      id: "disputa",
      tono: "alerta",
      titulo: `${disputa.length} departamento${disputa.length === 1 ? "" : "s"} en disputa`,
      detalle:
        `Donde el favorito gana menos de dos de cada tres simulaciones: ` +
        disputa.map((d) => `${d.nombre} (${etiqueta(d.lider)} ${pct0(d.probLider)}, ${puntos(d.margen)})`).join("; ") +
        ".",
    });
  }

  const seguros = p.deptos.filter((d) => d.probLider >= 95);
  if (seguros.length) {
    out.push({
      id: "bastiones",
      tono: "info",
      titulo: "Departamentos que se ven definidos",
      detalle: seguros.map((d) => `${d.nombre} (${etiqueta(d.lider)}, ${pct0(d.probLider)})`).join("; ") + ".",
    });
  }

  const cambiosControl = p.deptos.filter((d) => d.bancas && d.bancas.control !== d.bancas.control2023);
  const b = p.bancas;
  const dif = ESPACIOS_PROY.filter((k) => (b.proy[k] ?? 0) - (b.actual[k] ?? 0) !== 0 && ((b.proy[k] ?? 0) > 0 || (b.actual[k] ?? 0) > 0));
  out.push({
    id: "concejos",
    tono: cambiosControl.length ? "alerta" : "info",
    titulo: `Concejos Deliberantes: ${b.total2023} bancas en 2023, ${b.total2027} desde diciembre de 2027`,
    detalle:
      dif.map((k) => `${etiqueta(k)} ${b.actual[k] ?? 0} → ${b.proy[k] ?? 0}`).join(" · ") +
      (cambiosControl.length
        ? `. Cambia el control en ${cambiosControl.length}: ` +
          cambiosControl
            .map((d) => `${d.nombre} (${textoControl(d.bancas?.control2023 ?? null)} → ${textoControl(d.bancas?.control ?? null)})`)
            .join("; ")
        : ". No cambia el control de ningún Concejo.") +
      ".",
  });

  const lib = ctx.libertariosMunicipal;
  if (lib && prov.proy.libertario >= 10) {
    const base = `En 2023 los libertarios sacaron ${pct1(lib.nacional)} en las generales pero solo ${pct1(lib.municipal)} en las municipales de los mismos departamentos: en elecciones locales rindieron mucho menos. `;
    out.push(
      p.parametros.libConcejos === "municipal"
        ? {
            id: "libertarios-municipal",
            tono: "info",
            titulo: "Bancas: los libertarios se miden con su rendimiento municipal",
            detalle:
              base +
              `Como los Concejos se eligen en elecciones locales, para repartir las bancas su porcentaje se reduce a ${pct0(p.parametros.ratioLib * 100)} del proyectado (la proporción de 2023) y lo que pierden se reparte entre los demás. ` +
              "Esto no cambia el favorito de cada departamento. El selector «Bancas de concejales» permite ver el otro extremo: los libertarios con su porcentaje nacional completo.",
          }
        : {
            id: "libertarios-municipal",
            tono: "alerta",
            titulo: "Las bancas libertarias son un techo",
            detalle:
              base +
              `Con este modo las bancas se reparten con su porcentaje nacional completo, así que sus ${b.proy.libertario ?? 0} bancas conviene leerlas como el máximo razonable, no como el escenario central.`,
          },
    );
  }

  if (p.encuesta && p.parametros.encuesta) {
    const e = p.parametros.encuesta;
    const a = p.encuesta.ajuste;
    const peso = p.encuesta.peso;
    out.push({
      id: "encuesta",
      tono: "info",
      titulo: `Qué cambió al sumar la encuesta «${e.etiqueta}»`,
      detalle:
        `Con ${e.n.toLocaleString("es-AR")} casos con voto definido, la encuesta pesa ${pct0(peso.m * 100)} en la ventaja del peronismo y ${pct0(peso.lib * 100)} en los libertarios. ` +
        `Movió la ventaja del peronismo ${puntos(a.m)} y a los libertarios ${puntos(a.lib)} respecto de la base` +
        (p.encuesta.deptosConDato ? `; corrigió además ${p.encuesta.deptosConDato} departamento${p.encuesta.deptosConDato === 1 ? "" : "s"} con su propio desglose` : "") +
        (e.indecisos !== null ? `. Había ${pct0(e.indecisos)} sin voto definido, que no se reparten: el modelo trabaja sobre quienes ya eligieron.` : "."),
    });
    const desvios = p.deptos
      .filter((d) => d.encuesta)
      .map((d) => ({ d, gap: aCoord(d.encuesta!.shares).m - aCoord(d.base).m }))
      .filter((x) => Math.abs(x.gap) >= 10)
      .sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));
    if (desvios.length) {
      out.push({
        id: "encuesta-vs-base",
        tono: "alerta",
        titulo: "Departamentos donde la encuesta se aleja de la historia",
        detalle:
          desvios
            .map((x) => `${x.d.nombre}: la encuesta ubica la ventaja del peronismo en ${puntos(aCoord(x.d.encuesta!.shares).m)} y la historia en ${puntos(aCoord(x.d.base).m)}`)
            .join("; ") + ". Con pocos casos por departamento conviene tomarlo como señal, no como dato.",
      });
    }
  }

  const bt = p.backtest;
  if (bt.aciertoGanador !== null && bt.maeMargen !== null) {
    out.push({
      id: "backtest",
      tono: "info",
      titulo: "Qué tan bien habría funcionado este método",
      detalle:
        `Aplicado a elecciones pasadas (prediciendo cada una con las anteriores) acertó el ganador en ${pct0(bt.aciertoGanador)} de los departamentos, con un error medio de ${puntos(bt.maeMargen).replace("+", "")} en la ventaja entre peronismo y cambio. ` +
        "Es un margen de error grande, y la simulación lo incorpora: por eso los favoritos rara vez pasan del 90 %.",
    });
  }

  const cal = ctx.calibracion;
  if (cal && cal.n > 0 && cal.sesgoMargen !== null && cal.rmseMargen !== null) {
    out.push({
      id: "encuestas-publicas",
      tono: "info",
      titulo: "Cuánto se equivocaron las encuestas públicas",
      detalle:
        `En ${cal.n} encuestas públicas de 2023 y 2025 la ventaja publicada entre peronismo y cambio difirió del resultado en ${puntos(cal.rmseMargen).replace("+", "")} (error cuadrático medio), ` +
        `con un sesgo medio de ${puntos(cal.sesgoMargen)} (${cal.sesgoMargen >= 0 ? "favorable al peronismo" : "favorable al cambio"}). ` +
        "Ese error se suma al de muestreo cuando una encuesta se mezcla con la historia.",
    });
  }

  return out;
}

// ------------------------------------------------------------------ resumen para la IA

function lineaDepto(d: DeptoProy) {
  const u = d.ultima;
  const ult = u ? `última ${pct1(u.peronismo)}/${pct1(u.cambio)}/${pct1(u.libertario)}` : "sin última";
  const conc = d.bancas
    ? `; Concejo ${d.bancas.total} bancas, 2023 ${textoControl(d.bancas.control2023)}, proyectado ${textoControl(d.bancas.control)}`
    : "";
  return (
    `- ${d.nombre}: proyectado ${pct1(d.proy.peronismo)}/${pct1(d.proy.cambio)}/${pct1(d.proy.libertario)} (${ult}); ` +
    `favorito ${etiqueta(d.lider)} por ${puntos(d.margen).replace("+", "")} con ${pct0(d.probLider)} de probabilidad; ` +
    `intendente 2023: ${d.ganador2023 ? etiqueta(d.ganador2023) : "s/d"}${d.vuelco ? " (VUELCO)" : ""}${conc}`
  );
}

/** Todo lo que la IA necesita saber, en texto plano y con las cifras ya calculadas. */
export function briefingParaIA(p: Proyeccion, ctx: ContextoTexto): string {
  const prov = p.provincia;
  const L: string[] = [];
  L.push("PROYECCIÓN ELECTORAL DE SAN JUAN (modelo estadístico propio; NO es una encuesta ni un dato oficial).");
  L.push(`Fecha de cálculo: ${p.hoy}. Simulaciones: ${p.simulaciones.toLocaleString("es-AR")}.`);
  L.push(
    "Orden de las cifras de cada departamento: % Peronismo / % Juntos-Orreguismo / % La Libertad Avanza, sobre votos positivos. " +
      "Izquierda y otros se omiten por su tamaño.",
  );
  L.push("");
  L.push("MÉTODO");
  L.push(
    "Base = promedio ponderado de elecciones anteriores por departamento (" +
      p.fotos.map((f) => `${f.label}: peso ${f.peso}`).join("; ") +
      "). Los libertarios solo se promedian en elecciones donde ya competían con peso. " +
      "La incertidumbre sale de un backtest (predecir cada elección con las anteriores).",
  );
  if (p.parametros.encuesta) {
    const e = p.parametros.encuesta;
    L.push(
      `Encuesta incorporada: «${e.etiqueta}» (${e.origen === "propia" ? "relevamiento propio de la organización" : "carga manual"}), ` +
        `${e.n} casos con voto definido${e.fecha ? `, campo hasta ${e.fecha}` : ""}${e.indecisos !== null ? `, ${pct0(e.indecisos)} sin voto definido` : ""}.`,
    );
  } else {
    L.push("No hay encuesta incorporada: la proyección es solo histórica.");
  }
  const m = p.parametros.mov;
  if (m.m || m.lib || m.izq) {
    L.push(
      `Escenario «qué pasaría si»: ventaja del peronismo ${puntos(m.m)}, libertarios ${puntos(m.lib)}, izquierda ${puntos(m.izq)} aplicados a todos los departamentos.`,
    );
  }
  L.push("");
  L.push("TOTAL PROVINCIAL");
  L.push(
    `Última elección (${p.ultimaEleccion?.label ?? "s/d"}): ` +
      ESPACIOS_PROY.map((k) => `${etiqueta(k)} ${pct1(prov.ultima[k])}`).join(", ") +
      ".",
  );
  L.push(`Base histórica: ${ESPACIOS_PROY.map((k) => `${etiqueta(k)} ${pct1(prov.base[k])}`).join(", ")}.`);
  L.push(`Proyección: ${ESPACIOS_PROY.map((k) => `${etiqueta(k)} ${pct1(prov.proy[k])}`).join(", ")}.`);
  L.push(
    `Probabilidad de ganar la provincia: ${ESPACIOS_PROY.filter((k) => prov.probGana[k] >= 0.5)
      .map((k) => `${etiqueta(k)} ${pct0(prov.probGana[k])}`)
      .join(", ")}.`,
  );
  L.push(
    `Departamentos que lidera cada espacio (proyección puntual): ${ESPACIOS_PROY.filter((k) => prov.deptosGanados[k] > 0)
      .map((k) => `${etiqueta(k)} ${prov.deptosGanados[k]}`)
      .join(", ")}.`,
  );
  L.push("");
  L.push("DEPARTAMENTOS");
  for (const d of p.deptos) L.push(lineaDepto(d));
  L.push("");
  L.push("CONCEJOS DELIBERANTES (D'Hondt entre espacios; 6 Concejos crecen en diciembre de 2027 por el Censo 2022)");
  L.push(
    p.parametros.libConcejos === "municipal"
      ? `Para las bancas, los libertarios se reducen a ${pct0(p.parametros.ratioLib * 100)} de su porcentaje proyectado (su rendimiento en las municipales de 2023 respecto de las generales).`
      : "Para las bancas, los libertarios se miden con su porcentaje nacional completo (es un techo: en elecciones locales rindieron mucho menos).",
  );
  L.push(
    `Bancas 2023 (${p.bancas.total2023}): ${ESPACIOS_PROY.filter((k) => (p.bancas.actual[k] ?? 0) > 0)
      .map((k) => `${etiqueta(k)} ${p.bancas.actual[k]}`)
      .join(", ")}.`,
  );
  L.push(
    `Bancas proyectadas (${p.bancas.total2027}): ${ESPACIOS_PROY.filter((k) => (p.bancas.proy[k] ?? 0) > 0)
      .map((k) => `${etiqueta(k)} ${p.bancas.proy[k]} (esperadas ${(p.bancas.esperadas[k] ?? 0).toFixed(1)})`)
      .join(", ")}.`,
  );
  L.push("");
  L.push("CALIBRACIÓN");
  if (p.backtest.aciertoGanador !== null && p.backtest.maeMargen !== null) {
    L.push(
      `Backtest: ganador acertado en ${pct0(p.backtest.aciertoGanador)} de los departamentos; error medio de la ventaja ${p.backtest.maeMargen.toFixed(1)} puntos.`,
    );
  }
  if (ctx.calibracion?.rmseMargen != null && ctx.calibracion.sesgoMargen !== null) {
    L.push(
      `Encuestas públicas 2023–2025: error cuadrático medio de la ventaja ${ctx.calibracion.rmseMargen.toFixed(1)} puntos; sesgo medio ${puntos(ctx.calibracion.sesgoMargen)} (positivo = favorece al peronismo).`,
    );
  }
  if (ctx.libertariosMunicipal) {
    L.push(
      `Los libertarios sacaron ${pct1(ctx.libertariosMunicipal.nacional)} en las generales de 2023 y ${pct1(ctx.libertariosMunicipal.municipal)} en las municipales de los mismos departamentos.`,
    );
  }
  L.push("");
  L.push("HALLAZGOS AUTOMÁTICOS");
  for (const h of hallazgosDe(p, ctx)) L.push(`- ${h.titulo}: ${h.detalle}`);
  L.push("");
  L.push(
    "LÍMITES: no modela candidatos, alianzas ni internas (sistema SIPAD/lemas); mezcla elecciones de distinto tipo; " +
      "con tres elecciones para calibrar, el error real puede ser mayor al estimado.",
  );
  return L.join("\n");
}

// ------------------------------------------------------------------ lectura y respuestas locales

const AVISO =
  "_Es una estimación orientativa del equilibrio de fuerzas con los datos disponibles, no un pronóstico de candidatos ni de alianzas._";

export function lecturaLocal(p: Proyeccion, ctx: ContextoTexto): string {
  const hs = hallazgosDe(p, ctx);
  const claves = ["provincia", "vuelcos", "disputa", "concejos", "libertarios-municipal", "encuesta"];
  const lineas = hs.filter((h) => claves.includes(h.id)).map((h) => `- **${h.titulo}.** ${h.detalle}`);
  return [`**Lectura de la proyección**`, "", ...lineas, "", AVISO].join("\n");
}

function detalleDepto(d: DeptoProy): string {
  const partes = [
    `**${d.nombre}.** La proyección ubica a ${etiqueta(d.lider)} primero con ${pct1(d.proy[d.lider])}, ${puntos(d.margen).replace("+", "")} sobre ${etiqueta(d.segundo)} (${pct1(d.proy[d.segundo])}); gana ${pct0(d.probLider)} de las simulaciones.`,
  ];
  if (d.ultima) {
    partes.push(
      `En la última elección el peronismo sacó ${pct1(d.ultima.peronismo)}, el cambio ${pct1(d.ultima.cambio)} y los libertarios ${pct1(d.ultima.libertario)}.`,
    );
  }
  partes.push(
    d.ganador2023
      ? `El intendente electo en 2023 es del espacio ${etiqueta(d.ganador2023)}${d.vuelco ? ", así que la proyección implica un cambio de signo" : ""}.`
      : "",
  );
  if (d.bancas) {
    const rep = ESPACIOS_PROY.filter((k) => (d.bancas!.proy[k] ?? 0) > 0)
      .map((k) => `${etiqueta(k)} ${d.bancas!.proy[k]}`)
      .join(", ");
    partes.push(`Concejo de ${d.bancas.total} bancas: ${rep} (${textoControl(d.bancas.control)}).`);
  }
  if (d.encuesta) {
    partes.push(`Hay ${d.encuesta.n} casos de la encuesta en este departamento.`);
  }
  return partes.filter(Boolean).join(" ");
}

/** Respuesta sin IA: reconoce departamentos y algunos temas; si no, resume. */
export function respuestaLocal(p: Proyeccion, ctx: ContextoTexto, pregunta: string): string {
  const q = sinTildes(pregunta);
  const mencionados = p.deptos.filter((d) => q.includes(sinTildes(d.nombre)));
  if (mencionados.length) return [...mencionados.slice(0, 3).map(detalleDepto), "", AVISO].join("\n\n");

  const hs = hallazgosDe(p, ctx);
  const pick = (...ids: string[]) =>
    hs
      .filter((h) => ids.includes(h.id))
      .map((h) => `**${h.titulo}.** ${h.detalle}`)
      .join("\n\n");

  let cuerpo = "";
  if (/concej|banca|deliberante/.test(q)) cuerpo = pick("concejos", "libertarios-municipal");
  else if (/encuesta/.test(q)) cuerpo = pick("encuesta", "encuesta-vs-base", "encuestas-publicas");
  else if (/vuelco|cambia|pierde|gana|perd/.test(q)) cuerpo = pick("vuelcos", "disputa");
  else if (/riesgo|disput|compet|reñid|renid/.test(q)) cuerpo = pick("disputa", "bastiones");
  else if (/confia|error|margen|calibr|acierto|backtest/.test(q)) cuerpo = pick("backtest", "encuestas-publicas");
  else if (/provincia|gobern|total/.test(q)) cuerpo = pick("provincia", "vs-ultima");
  if (!cuerpo) return `${lecturaLocal(p, ctx)}\n\n_Sin conexión con el modelo de IA, esta es la lectura automática: probá nombrar un departamento o preguntar por concejos, encuestas o riesgos._`;
  return `${cuerpo}\n\n${AVISO}`;
}
