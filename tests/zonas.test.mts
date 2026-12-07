import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { resumenProvincia } from "../src/lib/electoral/agg";
import type { ElectionRaw, EspacioKey, Partido, Territorio } from "../src/lib/electoral/types";
import {
  CLASES,
  PRINCIPALES,
  UMBRAL_BASTION,
  UMBRAL_DISPUTADO,
  analizarZonas,
  bandas,
  clasificar,
  contarClases,
  filtrarZonas,
  leerFiltrosZonas,
  liderYSegundo,
  movimientoEntre,
  movimientoMedio,
  ordenarZonas,
  resumenProvincial,
  votosParaDarVuelta,
} from "../src/lib/electoral/zonas";

const dir = new URL("../src/data/electoral/san-juan/", import.meta.url);
const read = <T,>(file: string) => JSON.parse(readFileSync(new URL(file, dir), "utf8")) as T;

// ---------------------------------------------------------------- datos sintéticos

const partidos: Partido[] = [
  { id: "pe", nombre: "Peronismo", corto: "PE", espacio: "peronismo", color: "#000" },
  { id: "ca", nombre: "Cambio", corto: "CA", espacio: "cambio", color: "#000" },
  { id: "li", nombre: "Libertario", corto: "LI", espacio: "libertario", color: "#000" },
];

const territorioSint: Territorio = {
  departamentos: [
    { id: 1, nombre: "Uno", slug: "uno" },
    { id: 2, nombre: "Dos", slug: "dos" },
  ],
  circuitos: [
    { id: "A", nombre: "Circuito A", depto: 1 },
    { id: "B", nombre: "Circuito B", depto: 1 },
    { id: "C", nombre: "Circuito C", depto: 2 },
    { id: "D", nombre: "Circuito D", depto: 2 },
  ],
};

/** Una mesa por circuito: [blancos, nulos, otros, pe, ca, li]. Un circuito ausente no tiene mesa en esa elección. */
function eleccion(id: string, fecha: string, votos: Record<string, [number, number, number]>): ElectionRaw {
  const circ = Object.keys(votos);
  return {
    id,
    nombre: id,
    fecha,
    tipo: "GENERAL",
    recuento: "",
    fuente: "",
    cargos: [{ id: "diputados", label: "Diputados", partidos, filas: circ.map((c) => [0, 0, 0, ...votos[c]]) }],
    mesas: circ.map((c, i) => [i + 1, c, 400, 1, -1]),
    locales: [],
  };
}

const e1 = eleccion("e1", "2021-10-31", { A: [700, 200, 100], B: [600, 300, 100], C: [330, 340, 330], D: [500, 400, 100] });
const e2 = eleccion("e2", "2023-10-22", { A: [720, 180, 100], B: [300, 600, 100], C: [340, 330, 330], D: [450, 450, 100] });
const e3 = eleccion("e3", "2025-10-26", { A: [750, 150, 100], B: [520, 430, 50], C: [336, 334, 330], D: [100, 300, 600] });

describe("votos para dar vuelta", () => {
  it("cada votante que cambia de lado acorta la distancia en dos", () => {
    assert.equal(votosParaDarVuelta(0), 1);
    assert.equal(votosParaDarVuelta(1), 1);
    assert.equal(votosParaDarVuelta(2), 2);
    assert.equal(votosParaDarVuelta(3), 2);
    assert.equal(votosParaDarVuelta(10), 6);
    assert.equal(votosParaDarVuelta(-5), 1);
  });

  it("es la menor cantidad que invierte el resultado, no una menos ni una más", () => {
    for (let ventaja = 0; ventaja <= 40; ventaja++) {
      const n = votosParaDarVuelta(ventaja);
      assert.ok(ventaja - 2 * n < 0, `con ${n} cambios todavía lidera el primero (ventaja ${ventaja})`);
      assert.ok(ventaja - 2 * (n - 1) >= 0, `con ${n - 1} cambios ya alcanzaba (ventaja ${ventaja})`);
    }
  });
});

describe("líder y segundo", () => {
  it("toma el primero y el segundo entre los espacios principales y mide la ventaja sobre positivos", () => {
    const r = liderYSegundo({ peronismo: 400, cambio: 300, libertario: 200, izquierda: 0, otros: 100 }, 1000);
    assert.equal(r.lider, "peronismo");
    assert.equal(r.segundo, "cambio");
    assert.equal(r.ventaja, 100);
    assert.equal(r.margen, 10);
  });

  it("«otros» no se toma como favorito aunque sea lo más votado", () => {
    const r = liderYSegundo({ peronismo: 100, cambio: 90, libertario: 0, izquierda: 0, otros: 500 }, 690);
    assert.equal(r.lider, "peronismo");
  });

  it("el desempate no depende del orden de los datos", () => {
    const a = liderYSegundo({ peronismo: 50, cambio: 50, libertario: 0, izquierda: 0, otros: 0 }, 100);
    const b = liderYSegundo({ otros: 0, izquierda: 0, libertario: 0, cambio: 50, peronismo: 50 }, 100);
    assert.deepEqual(a, b);
    assert.equal(a.ventaja, 0);
    assert.equal(a.margen, 0);
  });

  it("sin votos no hay ventaja ni división por cero", () => {
    const r = liderYSegundo({ peronismo: 0, cambio: 0, libertario: 0, izquierda: 0, otros: 0 }, 0);
    assert.equal(r.margen, 0);
    assert.ok(Number.isFinite(r.margen));
  });
});

describe("clases", () => {
  it("aplica los umbrales en el orden: disputado, pendular, bastión, inclinado", () => {
    assert.equal(clasificar(UMBRAL_DISPUTADO - 0.1, 0), "disputado");
    assert.equal(clasificar(UMBRAL_DISPUTADO - 0.1, 2), "disputado");
    assert.equal(clasificar(10, 1), "pendular");
    assert.equal(clasificar(UMBRAL_BASTION, 0), "bastion");
    assert.equal(clasificar(UMBRAL_BASTION - 0.1, 0), "inclinado");
    assert.equal(clasificar(UMBRAL_DISPUTADO, 0), "inclinado");
    // Cambió de líder pero hoy tiene una ventaja amplia: ya no es pendular.
    assert.equal(clasificar(30, 1), "inclinado");
  });
});

describe("movimiento entre elecciones", () => {
  const base = { peronismo: 50, cambio: 30, libertario: 10, izquierda: 5, otros: 5 } as Record<EspacioKey, number>;

  it("es cero si nada cambió y 100 si todo el electorado cambió de espacio", () => {
    assert.equal(movimientoEntre(base, base), 0);
    const a = { peronismo: 100, cambio: 0, libertario: 0, izquierda: 0, otros: 0 } as Record<EspacioKey, number>;
    const b = { peronismo: 0, cambio: 100, libertario: 0, izquierda: 0, otros: 0 } as Record<EspacioKey, number>;
    assert.equal(movimientoEntre(a, b), 100);
  });

  it("es simétrico y cuenta una sola vez los votos que se mudaron", () => {
    const otra = { peronismo: 40, cambio: 40, libertario: 10, izquierda: 5, otros: 5 } as Record<EspacioKey, number>;
    assert.equal(movimientoEntre(base, otra), 10);
    assert.equal(movimientoEntre(otra, base), 10);
  });
});

describe("análisis de zonas con datos sintéticos", () => {
  // Se pasan desordenadas a propósito: el análisis ordena por fecha.
  const zonas = analizarZonas([e3, e1, e2], territorioSint, "circuito");
  const por = (id: string) => zonas.find((z) => z.id === id)!;

  it("ordena la serie por fecha y arma una zona por circuito", () => {
    assert.equal(zonas.length, 4);
    assert.deepEqual(
      por("A").serie.map((p) => p.eleccion),
      ["e1", "e2", "e3"],
    );
    assert.equal(por("A").electores, 400);
    assert.equal(por("A").depto.slug, "uno");
  });

  it("un bastión no cambia de líder y tiene mucha ventaja", () => {
    const a = por("A");
    assert.equal(a.lider, "peronismo");
    assert.equal(a.cambiosDeLider, 0);
    assert.equal(a.clase, "bastion");
    assert.equal(a.ventaja, 600);
    assert.equal(a.paraDarVuelta, 301);
  });

  it("un circuito que cambió de líder y sigue ajustado es pendular", () => {
    const b = por("B");
    assert.equal(b.cambiosDeLider, 2);
    assert.equal(b.lider, "peronismo");
    assert.equal(b.clase, "pendular");
    assert.ok((b.movimiento ?? 0) > (por("A").movimiento ?? 0));
  });

  it("un empate técnico es disputado y se da vuelta con un solo votante", () => {
    const c = por("C");
    assert.equal(c.clase, "disputado");
    assert.ok(c.paraDarVuelta <= 2);
    assert.ok(c.margen < UMBRAL_DISPUTADO);
  });

  it("el movimiento promedia los saltos entre elecciones consecutivas", () => {
    const d = por("D");
    const [p1, p2, p3] = d.serie;
    const esperado = (movimientoEntre(p1.pct, p2.pct) + movimientoEntre(p2.pct, p3.pct)) / 2;
    assert.ok(Math.abs((d.movimiento ?? 0) - esperado) < 1e-9);
    assert.ok(d.movimiento! > 20 && d.movimiento! < 30); // (5 + 50) / 2
  });

  it("una zona sin votos en la última elección se omite y una nueva tiene serie corta", () => {
    const sinC = eleccion("e4", "2027-10-01", { A: [10, 5, 5], B: [10, 5, 5], D: [10, 5, 5], E: [10, 5, 5] });
    const t = { ...territorioSint, circuitos: [...territorioSint.circuitos, { id: "E", nombre: "Circuito E", depto: 2 }] };
    const z = analizarZonas([e1, e2, e3, sinC], t, "circuito");
    assert.equal(z.find((x) => x.id === "C"), undefined);
    const nueva = z.find((x) => x.id === "E")!;
    assert.equal(nueva.serie.length, 1);
    assert.equal(nueva.movimiento, null);
    assert.equal(nueva.cambiosDeLider, 0);
  });

  it("devuelve vacío si ninguna elección tiene cargo de diputados", () => {
    const sin: ElectionRaw = { ...e1, cargos: [] };
    assert.deepEqual(analizarZonas([sin], territorioSint, "circuito"), []);
  });

  it("el nivel departamento suma sus circuitos", () => {
    const deptos = analizarZonas([e1, e2, e3], territorioSint, "departamento");
    assert.equal(deptos.length, 2);
    const uno = deptos.find((d) => d.id === "uno")!;
    assert.equal(uno.electores, 800);
    assert.equal(uno.votos, 2000);
  });

  it("el resumen provincial suma los departamentos y cuenta cuántos lidera cada espacio", () => {
    const deptos = analizarZonas([e1, e2, e3], territorioSint, "departamento");
    const p = resumenProvincial(deptos)!;
    assert.equal(p.votos, deptos.reduce((s, d) => s + d.votos, 0));
    assert.equal(Object.values(p.deptosPorEspacio).reduce((s, n) => s + n, 0), deptos.length);
    assert.equal(resumenProvincial([]), null);
  });
});

// ---------------------------------------------------------------- datos reales

describe("zonas con los resultados reales de San Juan", () => {
  const territorio = read<Territorio>("territorio.json");
  const elecciones = ["e-2021-generales.json", "e-2023-generales.json", "e-2025-legislativas.json"].map((f) => read<ElectionRaw>(f));
  const deptos = analizarZonas(elecciones, territorio, "departamento");
  const circuitos = analizarZonas(elecciones, territorio, "circuito");

  it("cubre los 19 departamentos con las tres elecciones", () => {
    assert.equal(deptos.length, 19);
    for (const d of deptos) assert.equal(d.serie.length, 3, d.nombre);
  });

  it("los circuitos suman el padrón de los departamentos", () => {
    const sumaDeptos = deptos.reduce((s, d) => s + d.electores, 0);
    const sumaCircuitos = circuitos.reduce((s, c) => s + c.electores, 0);
    assert.equal(sumaCircuitos, sumaDeptos);
    assert.ok(circuitos.length > 100);
  });

  it("la ventaja es no negativa y los votos para dar vuelta invierten el resultado justo", () => {
    for (const z of [...deptos, ...circuitos]) {
      assert.ok(z.margen >= 0 && z.ventaja >= 0, z.nombre);
      assert.ok(PRINCIPALES.includes(z.lider) && PRINCIPALES.includes(z.segundo) && z.lider !== z.segundo, z.nombre);
      assert.ok(z.ventaja - 2 * z.paraDarVuelta < 0, `${z.nombre}: no alcanza`);
      assert.ok(z.ventaja - 2 * (z.paraDarVuelta - 1) >= 0, `${z.nombre}: sobra`);
      assert.ok(z.movimiento !== null && z.movimiento >= 0 && z.movimiento <= 100, z.nombre);
    }
  });

  it("las clases reparten todas las zonas y todo el padrón", () => {
    const c = contarClases(circuitos);
    assert.equal(CLASES.reduce((s, k) => s + c[k].zonas, 0), circuitos.length);
    assert.equal(CLASES.reduce((s, k) => s + c[k].electores, 0), circuitos.reduce((s, z) => s + z.electores, 0));
  });

  it("las bandas son crecientes: a menos de 10 puntos hay al menos tantas zonas como a menos de 3", () => {
    const b = bandas(deptos);
    assert.ok(b[0].zonas <= b[1].zonas && b[1].zonas <= b[2].zonas);
    assert.ok(b[0].electores <= b[2].electores);
  });

  it("el total provincial coincide con el que sale de sumar las mesas", () => {
    const p = resumenProvincial(deptos)!;
    const directo = resumenProvincia(elecciones[2], "diputados")!;
    assert.equal(p.votos, directo.positivos);
    const rk = liderYSegundo(directo.espacios, directo.positivos);
    assert.equal(p.lider, rk.lider);
    assert.equal(p.segundo, rk.segundo);
    assert.equal(p.ventaja, rk.ventaja);
    assert.equal(Object.values(p.deptosPorEspacio).reduce((s, n) => s + n, 0), 19);
  });

  it("el movimiento medio es un porcentaje razonable", () => {
    const m = movimientoMedio(circuitos)!;
    assert.ok(m > 0 && m < 100);
  });
});

// ---------------------------------------------------------------- filtros

describe("filtros de la pantalla", () => {
  const slugs = ["capital", "rawson"];

  it("lo que no se reconoce vuelve al valor inicial", () => {
    const f = leerFiltrosZonas({ depto: "../../etc", clase: "<script>", orden: "cualquiera", todos: "si" }, slugs);
    assert.deepEqual(f, { depto: "", clase: "todas", orden: "cercanos", todos: false });
  });

  it("acepta valores válidos, de un objeto o de URLSearchParams", () => {
    const a = leerFiltrosZonas({ depto: "rawson", clase: "pendular", orden: "padron", todos: "1" }, slugs);
    assert.deepEqual(a, { depto: "rawson", clase: "pendular", orden: "padron", todos: true });
    const b = leerFiltrosZonas(new URLSearchParams("depto=capital&clase=bastion"), slugs);
    assert.equal(b.depto, "capital");
    assert.equal(b.clase, "bastion");
    assert.equal(leerFiltrosZonas({ depto: ["rawson", "capital"] }, slugs).depto, "rawson");
  });

  it("filtra y ordena sin tocar la lista original", () => {
    const zonas = analizarZonas([e1, e2, e3], territorioSint, "circuito");
    const copia = zonas.map((z) => z.id);
    const cercanos = ordenarZonas(zonas, "cercanos");
    assert.deepEqual(
      zonas.map((z) => z.id),
      copia,
    );
    for (let i = 1; i < cercanos.length; i++) assert.ok(cercanos[i - 1].paraDarVuelta <= cercanos[i].paraDarVuelta);
    assert.equal(filtrarZonas(zonas, { depto: "dos", clase: "todas" }).length, 2);
    assert.ok(filtrarZonas(zonas, { depto: "", clase: "bastion" }).every((z) => z.clase === "bastion"));
    const porPadron = ordenarZonas(zonas, "padron");
    assert.equal(porPadron.length, zonas.length);
  });
});
