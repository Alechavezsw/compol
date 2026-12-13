import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchAll, mapLimit } from "../src/lib/supabase/fetch-all";

/** Tabla falsa de `total` filas que responde como PostgREST con `.range`. */
function table(total: number) {
  const calls: number[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const build = async (from: number, to: number) => {
    calls.push(from);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 2));
    inFlight--;
    const data = Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => from + i);
    return { data, error: null };
  };
  return { build, calls, maxInFlight: () => maxInFlight };
}

describe("fetchAll", () => {
  it("trae todas las filas, en orden y sin repetir, para cualquier tamaño", async () => {
    for (const total of [0, 1, 999, 1000, 1001, 4000, 4001, 9999, 12_000]) {
      const t = table(total);
      const rows = await fetchAll<number>(t.build);
      assert.deepEqual(rows, Array.from({ length: total }, (_, i) => i), `total ${total}`);
    }
  });

  it("una consulta chica es un solo viaje", async () => {
    const t = table(300);
    await fetchAll<number>(t.build);
    assert.deepEqual(t.calls, [0]);
  });

  it("pide las páginas siguientes en paralelo", async () => {
    const t = table(10_000);
    await fetchAll<number>(t.build, { parallel: 4 });
    assert.equal(t.maxInFlight(), 4);
    // 10 páginas llenas + como mucho una tanda con vacías.
    assert.ok(t.calls.length <= 14, `pidió ${t.calls.length} páginas`);
  });

  it("respeta el máximo de filas", async () => {
    const t = table(50_000);
    const rows = await fetchAll<number>(t.build, { max: 3000 });
    assert.equal(rows.length, 3000);
  });

  it("propaga el error de cualquier página", async () => {
    await assert.rejects(
      fetchAll<number>(async (from) => (from >= 2000 ? { data: null, error: { message: "boom" } } : { data: Array(1000).fill(0), error: null })),
      /boom/,
    );
  });
});

describe("mapLimit", () => {
  it("devuelve en orden y no pasa del límite en vuelo", async () => {
    let inFlight = 0;
    let max = 0;
    const out = await mapLimit([5, 1, 4, 2, 3, 0, 6], 3, async (n) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, n));
      inFlight--;
      return n * 10;
    });
    assert.deepEqual(out, [50, 10, 40, 20, 30, 0, 60]);
    assert.equal(max, 3);
  });

  it("con lista vacía no hace nada", async () => {
    assert.deepEqual(await mapLimit([], 4, async () => 1), []);
  });
});
