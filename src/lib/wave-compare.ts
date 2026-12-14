import type { QuestionAnalytics, SurveyAnalytics } from "@/lib/analytics";

/**
 * Comparación entre dos olas de un mismo monitor (por ejemplo, Ola 3 contra
 * Ola 2). Las preguntas se emparejan por texto, sin importar mayúsculas, tildes
 * ni signos: así sirve también para una nueva ola armada con "Nueva ola" o
 * copiando el cuestionario. Cada diferencia trae si supera el margen de error
 * combinado de las dos muestras (prueba de diferencia de proporciones al 95%).
 */

export type WaveDelta = {
  question: string;
  /** Qué se compara: saldo de evaluación, promedio de escala o el % de una opción. */
  kind: "saldo" | "promedio" | "opcion";
  label: string;
  previous: number;
  current: number;
  delta: number;
  /** La diferencia es mayor que el margen combinado de las dos olas. */
  significant: boolean;
};

export type WaveComparison = {
  previousTitle: string;
  currentTitle: string;
  matched: number;
  deltas: WaveDelta[];
};

const Z95 = 1.96;

export function normalizeText(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Margen al 95% de la diferencia de dos proporciones (en puntos porcentuales). */
function proportionGap(p1: number, n1: number, p2: number, n2: number) {
  if (n1 <= 0 || n2 <= 0) return Infinity;
  const a = p1 / 100;
  const b = p2 / 100;
  return Z95 * Math.sqrt((a * (1 - a)) / n1 + (b * (1 - b)) / n2) * 100;
}

/** Margen al 95% de la diferencia de dos saldos (positivas − negativas). */
function netGap(prev: QuestionAnalytics, curr: QuestionAnalytics) {
  const variance = (q: QuestionAnalytics) => {
    const pos = (q.net?.positive ?? 0) / 100;
    const neg = (q.net?.negative ?? 0) / 100;
    return q.answered > 0 ? (pos + neg - (pos - neg) ** 2) / q.answered : Infinity;
  };
  return Z95 * Math.sqrt(variance(prev) + variance(curr)) * 100;
}

function meanGap(prev: QuestionAnalytics, curr: QuestionAnalytics) {
  const se = (q: QuestionAnalytics) =>
    q.stdDev !== null && q.answered > 1 ? q.stdDev ** 2 / q.answered : Infinity;
  return Z95 * Math.sqrt(se(prev) + se(curr));
}

export function compareWaves(
  current: SurveyAnalytics,
  previous: SurveyAnalytics,
  { optionsPerQuestion = 3 }: { optionsPerQuestion?: number } = {},
): WaveComparison {
  const byText = new Map(previous.questions.map((q) => [normalizeText(q.question.text), q]));
  const deltas: WaveDelta[] = [];
  let matched = 0;

  for (const curr of current.questions) {
    const prev = byText.get(normalizeText(curr.question.text));
    if (!prev || prev.question.type !== curr.question.type || !prev.answered || !curr.answered) continue;
    matched++;
    const question = curr.question.text;

    if (curr.net && prev.net) {
      const delta = curr.net.net - prev.net.net;
      deltas.push({
        question,
        kind: "saldo",
        label: "Saldo (positivas − negativas)",
        previous: prev.net.net,
        current: curr.net.net,
        delta,
        significant: Math.abs(delta) > netGap(prev, curr),
      });
      continue;
    }

    if (curr.average !== null && prev.average !== null) {
      const delta = curr.average - prev.average;
      deltas.push({
        question,
        kind: "promedio",
        label: "Promedio",
        previous: prev.average,
        current: curr.average,
        delta,
        significant: Math.abs(delta) > meanGap(prev, curr),
      });
      continue;
    }

    // Opciones: las que existen en las dos olas, ordenadas por cuánto se movieron.
    const prevByName = new Map(prev.distribution.map((d) => [normalizeText(d.name), d]));
    const options = curr.distribution
      .map((d) => {
        const p = prevByName.get(normalizeText(d.name));
        if (!p) return null;
        const delta = d.percent - p.percent;
        return {
          question,
          kind: "opcion" as const,
          label: d.name,
          previous: p.percent,
          current: d.percent,
          delta,
          significant: Math.abs(delta) > proportionGap(d.percent, curr.answered, p.percent, prev.answered),
        };
      })
      .filter((d): d is NonNullable<typeof d> => d !== null)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, optionsPerQuestion);
    deltas.push(...options);
  }

  return {
    previousTitle: previous.survey.title,
    currentTitle: current.survey.title,
    matched,
    deltas,
  };
}

const num = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");
const signed = (n: number, digits = 1) => `${n >= 0 ? "+" : "−"}${num(Math.abs(n), digits)}`;

/** Texto para el briefing del informe: es parte de los datos, con la misma regla de no inventar. */
export function waveBriefing(c: WaveComparison): string {
  const lines = [
    `COMPARACION CON OTRA OLA: «${c.currentTitle}» frente a «${c.previousTitle}».`,
    `Preguntas en comun (mismo texto y tipo): ${c.matched}.`,
  ];
  if (!c.matched) {
    lines.push("No hay preguntas en comun: no se puede comparar entre olas. No inventes variaciones.");
    return lines.join("\n");
  }
  lines.push(
    "Cada linea: ola anterior -> ola actual (diferencia). [SIGNIFICATIVO] = supera el margen de error combinado al 95%; el resto no es concluyente y no debe presentarse como cambio.",
  );
  let lastQuestion = "";
  for (const d of c.deltas) {
    if (d.question !== lastQuestion) {
      lines.push(`- ${d.question}`);
      lastQuestion = d.question;
    }
    const unit = d.kind === "promedio" ? "" : d.kind === "saldo" ? " pp" : "%";
    const digits = d.kind === "promedio" ? 2 : 1;
    lines.push(
      `    ${d.label}: ${num(d.previous, digits)}${unit} -> ${num(d.current, digits)}${unit} (${signed(d.delta, digits)}${d.kind === "promedio" ? "" : " pp"})${d.significant ? " [SIGNIFICATIVO]" : ""}`,
    );
  }
  return lines.join("\n");
}
