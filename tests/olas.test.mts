import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareWaves, normalizeText, waveBriefing } from "../src/lib/wave-compare";
import type { QuestionAnalytics, SurveyAnalytics } from "../src/lib/analytics";

type Opt = [name: string, percent: number];

function question(text: string, answered: number, opts: Opt[], extra: Partial<QuestionAnalytics> = {}): QuestionAnalytics {
  return {
    question: { id: text, text, type: extra.average != null ? "escala" : "opcion_unica" },
    answered,
    distribution: opts.map(([name, percent]) => ({ key: name, name, value: Math.round((percent * answered) / 100), percent })),
    average: null,
    stdDev: null,
    net: null,
    ...extra,
  } as unknown as QuestionAnalytics;
}

function wave(title: string, questions: QuestionAnalytics[]): SurveyAnalytics {
  return { survey: { title }, questions } as unknown as SurveyAnalytics;
}

describe("comparación entre olas", () => {
  it("empareja preguntas aunque cambien tildes, mayúsculas o signos", () => {
    assert.equal(normalizeText("¿Cómo evalúa la GESTIÓN?"), normalizeText("como evalua la gestion"));
  });

  it("un cambio grande con muestras grandes es significativo; uno chico no", () => {
    const prev = wave("Ola 2", [question("¿Principal problema?", 600, [["Seguridad", 40], ["Empleo", 30]])]);
    const curr = wave("Ola 3", [question("¿Principal problema?", 600, [["Seguridad", 52], ["Empleo", 31]])]);
    const c = compareWaves(curr, prev);
    assert.equal(c.matched, 1);
    const seg = c.deltas.find((d) => d.label === "Seguridad")!;
    const emp = c.deltas.find((d) => d.label === "Empleo")!;
    assert.equal(Math.round(seg.delta), 12);
    assert.equal(seg.significant, true);
    assert.equal(emp.significant, false);
    // Ordenadas por cuánto se movieron.
    assert.equal(c.deltas[0]!.label, "Seguridad");
  });

  it("el mismo cambio con muestras chicas no es concluyente", () => {
    const prev = wave("A", [question("P", 40, [["Sí", 40]])]);
    const curr = wave("B", [question("P", 40, [["Sí", 52]])]);
    assert.equal(compareWaves(curr, prev).deltas[0]!.significant, false);
  });

  it("compara el saldo de las preguntas de evaluación", () => {
    const net = (positive: number, negative: number) => ({ net: { positive, negative, net: positive - negative } });
    const prev = wave("A", [question("Gestión", 500, [["Buena", 30]], net(30, 45))]);
    const curr = wave("B", [question("Gestión", 500, [["Buena", 42]], net(42, 38))]);
    const [d] = compareWaves(curr, prev).deltas;
    assert.equal(d!.kind, "saldo");
    assert.equal(d!.delta, 19);
    assert.equal(d!.significant, true);
  });

  it("compara promedios de escala con su error", () => {
    const prev = wave("A", [question("Servicios 1 a 10", 400, [], { average: 5.5, stdDev: 2 })]);
    const curr = wave("B", [question("Servicios 1 a 10", 400, [], { average: 5.6, stdDev: 2 })]);
    const [d] = compareWaves(curr, prev).deltas;
    assert.equal(d!.kind, "promedio");
    assert.equal(d!.significant, false);
  });

  it("sin preguntas en común lo dice y no inventa variaciones", () => {
    const c = compareWaves(wave("B", [question("Otra", 100, [["x", 50]])]), wave("A", [question("Una", 100, [["x", 50]])]));
    assert.equal(c.matched, 0);
    assert.deepEqual(c.deltas, []);
    assert.match(waveBriefing(c), /No hay preguntas en comun/);
  });

  it("el texto para el informe marca lo significativo", () => {
    const prev = wave("Ola 2", [question("P", 800, [["Seguridad", 40]])]);
    const curr = wave("Ola 3", [question("P", 800, [["Seguridad", 55]])]);
    const text = waveBriefing(compareWaves(curr, prev));
    assert.match(text, /«Ola 3» frente a «Ola 2»/);
    assert.match(text, /40,0% -> 55,0% \(\+15,0 pp\) \[SIGNIFICATIVO\]/);
  });
});
