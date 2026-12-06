import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ENCUESTAS } from "../src/lib/electoral/encuestas";
import {
  clasificarDistribucion,
  clasificarOpcion,
  deptoDeZona,
  esPreguntaDeVoto,
  evaluarPregunta,
  mejorPreguntaDeVoto,
} from "../src/lib/electoral/encuestas-propias";
import {
  ESPACIOS_PROY,
  aCoord,
  agregar,
  backtest,
  calibrarEncuestas,
  deCoord,
  espacioLider,
  mezclar,
  normalizar,
  proyectar,
  sharesParaBancas,
  vacio,
  type EncuestaEntrada,
  type Entradas,
  type Foto,
  type Parametros,
  type Shares,
} from "../src/lib/electoral/proyeccion";
import { armarEntradas } from "../src/lib/electoral/proyeccion-entradas";
import { aQuery, entradaManual, leerParams, numero } from "../src/lib/electoral/proyeccion-params";
import { briefingParaIA, hallazgosDe, lecturaLocal, respuestaLocal, type ContextoTexto } from "../src/lib/electoral/proyeccion-texto";
import type { ElectionRaw, Territorio } from "../src/lib/electoral/types";
import type { MunicipalesRaw } from "../src/lib/electoral/municipales";

const dir = new URL("../src/data/electoral/san-juan/", import.meta.url);
const read = <T,>(file: string) => JSON.parse(readFileSync(new URL(file, dir), "utf8")) as T;
const territorio = read<Territorio>("territorio.json");
const municipales = read<MunicipalesRaw>("municipales-2023.json");
const elecciones = ["2021-generales", "2023-generales", "2025-legislativas"].map((id) => read<ElectionRaw>(`e-${id}.json`));
const entradas = armarEntradas(elecciones, territorio, municipales);
const calibracion = calibrarEncuestas(ENCUESTAS, entradas.reales);

const ctx: ContextoTexto = { calibracion, libertariosMunicipal: { municipal: 6.1, nacional: 35.6 } };
const params = (extra: Partial<Parametros> = {}): Parametros => ({
  encuesta: null,
  mov: {},
  hoy: "2026-12-06",
  casa: calibracion.casa,
  simulaciones: 1500,
  ...extra,
});
const sh = (pe: number, ca: number, li = 0, iz = 0, ot = 0): Shares => normalizar({ peronismo: pe, cambio: ca, libertario: li, izquierda: iz, otros: ot });
const suma = (s: Shares) => ESPACIOS_PROY.reduce((a, k) => a + s[k], 0);
const encuesta = (extra: Partial<EncuestaEntrada> = {}): EncuestaEntrada => ({
  origen: "manual",
  etiqueta: "Prueba",
  n: 800,
  fecha: "2026-11-15",
  provincia: sh(45, 35, 12, 3, 5),
  indecisos: null,
  deptos: {},
  ...extra,
});

describe("coordenadas del modelo", () => {
  it("ida y vuelta conserva los porcentajes y siempre suma 100", () => {
    const s = sh(37, 28.5, 29, 1.4, 4.1);
    const r = deCoord(aCoord(s));
    for (const k of ESPACIOS_PROY) assert.ok(Math.abs(r[k] - s[k]) < 1e-9, k);
    assert.ok(Math.abs(suma(r) - 100) < 1e-9);
  });

  it("valores imposibles se acotan: nunca hay porcentajes negativos ni suma distinta de 100", () => {
    for (const c of [
      { m: 500, lib: 10, izq: 1, otr: 1 },
      { m: -500, lib: 80, izq: 30, otr: 10 },
      { m: 0, lib: -20, izq: -3, otr: 150 },
    ]) {
      const r = deCoord(c);
      assert.ok(ESPACIOS_PROY.every((k) => r[k] >= 0));
      assert.ok(Math.abs(suma(r) - 100) < 1e-6, JSON.stringify(c));
    }
  });

  it("normalizar descarta negativos y NaN", () => {
    const r = normalizar({ peronismo: -5, cambio: 30, libertario: Number.NaN, izquierda: 10 });
    assert.equal(r.peronismo, 0);
    assert.equal(r.libertario, 0);
    assert.ok(Math.abs(r.cambio - 75) < 1e-9);
    assert.equal(suma(normalizar({})), 0);
  });
});

describe("entradas con los datos reales", () => {
  it("arma las cuatro elecciones y los 19 departamentos", () => {
    assert.equal(entradas.deptos.length, 19);
    assert.deepEqual(entradas.fotos.map((f) => f.id).sort(), ["2021-generales", "2023-generales", "2023-municipales", "2025-legislativas"]);
    for (const f of entradas.fotos) {
      assert.equal(Object.keys(f.shares).length, 19, f.id);
      assert.ok(f.peso > 0, f.id);
      for (const s of Object.values(f.shares)) assert.ok(Math.abs(suma(s) - 100) < 1e-6, f.id);
    }
  });

  it("los Concejos de 2023 suman 131 bancas y los de 2027, 138", () => {
    const t23 = Object.values(entradas.concejos2023).reduce((s, c) => s + (c?.bancas ?? 0), 0);
    const t27 = Object.values(entradas.bancas2027).reduce((s, b) => s + b, 0);
    assert.equal(t23, 131);
    assert.equal(t27, 138);
    const unidos = Object.values(entradas.concejos2023).reduce((s, c) => s + (c?.porEspacio.cambio ?? 0), 0);
    assert.equal(unidos, 44);
  });

  it("el intendente 2023 de cada departamento tiene espacio", () => {
    for (const d of entradas.deptos) assert.ok(entradas.ganador2023[d.slug], d.slug);
    assert.equal(entradas.ganador2023["capital"], "cambio");
    assert.equal(entradas.ganador2023["ullum"], "peronismo");
  });

  it("los resultados reales provinciales sirven para calibrar encuestas", () => {
    assert.ok(entradas.reales["provincial-2023"]);
    assert.ok(entradas.reales["legislativas-2025"]);
    assert.ok(Math.abs(suma(entradas.reales["legislativas-2025"]) - 100) < 1e-6);
    assert.ok(entradas.reales["provincial-2023"].cambio > entradas.reales["provincial-2023"].peronismo);
  });
});

describe("base y backtest", () => {
  it("el eje libertario ignora las elecciones en que todavía no competían", () => {
    const f = (id: string, fecha: string, lib: number): Foto => ({
      id,
      label: id,
      fecha,
      peso: 1,
      shares: { x: sh(50 - lib / 2, 50 - lib / 2, lib) },
      votos: { x: 100 },
    });
    const base = mezclar([f("a", "2021-01-01", 0), f("b", "2023-01-01", 30), f("c", "2025-01-01", 20)], "x");
    assert.ok(base);
    // Si promediara con el cero de 2021 daría 16,7; ignorándolo, 25.
    assert.ok(Math.abs(base.libertario - 25) < 1e-9, String(base.libertario));
    const sin = mezclar([f("a", "2021-01-01", 0)], "x");
    assert.ok(sin && sin.libertario === 0);
  });

  it("la base de los libertarios no queda por debajo de la menor elección en que ya competían", () => {
    const comp = entradas.fotos.filter((f) => ["2023-generales", "2025-legislativas"].includes(f.id)).map((f) => agregar(f.shares, f.votos).libertario);
    const base = agregar(
      Object.fromEntries(entradas.deptos.map((d) => [d.slug, mezclar(entradas.fotos, d.slug)!])),
      {},
    ).libertario;
    assert.ok(base >= Math.min(...comp) - 1, `${base} vs ${comp}`);
  });

  it("un historial perfectamente estable da errores casi nulos y desvíos en su piso", () => {
    const foto = (id: string, fecha: string): Foto => ({
      id,
      label: id,
      fecha,
      peso: 1,
      shares: { a: sh(55, 35, 10), b: sh(30, 60, 10) },
      votos: { a: 100, b: 100 },
    });
    const bt = backtest([foto("1", "2020-01-01"), foto("2", "2022-01-01"), foto("3", "2024-01-01")]);
    assert.equal(bt.aciertoGanador, 100);
    assert.ok((bt.maeMargen ?? 1) < 1e-9);
    assert.equal(bt.sigmas.m.prov, 4);
    assert.equal(bt.sigmas.m.dep, 3);
  });

  it("con los datos reales, el desvío queda entre el piso y el techo", () => {
    const bt = backtest(entradas.fotos);
    assert.ok(bt.casos.length >= 3);
    assert.equal(bt.casos[0].usado, false, "predecir con una sola elección no cuenta");
    assert.ok(bt.casos.slice(1).every((c) => c.usado));
    assert.ok(bt.sigmas.m.prov >= 4 && bt.sigmas.m.prov <= 12);
    assert.ok(bt.sigmas.m.dep >= 3 && bt.sigmas.m.dep <= 16);
    assert.ok(bt.aciertoGanador !== null && bt.aciertoGanador > 30 && bt.aciertoGanador <= 100);
  });

  it("calibra las encuestas públicas contra los resultados", () => {
    assert.ok(calibracion.n >= 5);
    assert.ok((calibracion.rmseMargen ?? 0) > 0);
    assert.ok(calibracion.casa.m >= 2.5 && calibracion.casa.m <= 7);
    assert.ok(calibracion.casos.every((c) => Number.isFinite(c.errorMargen)));
  });
});

describe("proyección", () => {
  const base = proyectar(entradas, params());

  it("cubre los 19 departamentos con porcentajes válidos", () => {
    assert.equal(base.deptos.length, 19);
    for (const d of base.deptos) {
      assert.ok(Math.abs(suma(d.proy) - 100) < 1e-6, d.slug);
      assert.ok(ESPACIOS_PROY.every((k) => d.proy[k] >= 0));
      assert.ok(Math.abs(ESPACIOS_PROY.reduce((s, k) => s + d.probGana[k], 0) - 100) < 1e-6, d.slug);
      assert.equal(d.lider, espacioLider(d.proy));
      assert.ok(d.probLider > 0 && d.probLider <= 100);
      assert.ok(d.margen >= 0);
    }
    assert.ok(Math.abs(suma(base.provincia.proy) - 100) < 1e-6);
    assert.ok(Math.abs(ESPACIOS_PROY.reduce((s, k) => s + base.provincia.probGana[k], 0) - 100) < 1e-6);
  });

  it("es determinística: el mismo escenario da exactamente lo mismo", () => {
    const otra = proyectar(entradas, params());
    assert.deepEqual(otra.provincia, base.provincia);
    assert.deepEqual(otra.deptos.map((d) => d.probLider), base.deptos.map((d) => d.probLider));
  });

  it("los departamentos ganados suman 19 y las bancas proyectadas, 138", () => {
    assert.equal(ESPACIOS_PROY.reduce((s, k) => s + base.provincia.deptosGanados[k], 0), 19);
    assert.equal(ESPACIOS_PROY.reduce((s, k) => s + (base.bancas.proy[k] ?? 0), 0), 138);
    assert.equal(base.bancas.total2023, 131);
    assert.equal(base.bancas.total2027, 138);
    for (const d of base.deptos) {
      assert.ok(d.bancas);
      assert.equal(Object.values(d.bancas.proy).reduce((s, v) => s + (v ?? 0), 0), d.bancas.total, d.slug);
      assert.equal(d.bancas.mayoria, Math.floor(d.bancas.total / 2) + 1);
    }
  });

  it("los Concejos que crecen en 2027 se proyectan con su nuevo tamaño", () => {
    const tam = Object.fromEntries(base.deptos.map((d) => [d.slug, d.bancas?.total]));
    assert.equal(tam["chimbas"], 12);
    assert.equal(tam["rivadavia"], 11);
    assert.equal(tam["capital"], 12);
    assert.equal(tam["ullum"], 5);
  });

  it("«qué pasaría si» desplaza la ventaja del peronismo en todos los departamentos", () => {
    const sube = proyectar(entradas, params({ mov: { m: 6 } }));
    for (let i = 0; i < base.deptos.length; i++) {
      const a = aCoord(base.deptos[i].proy).m;
      const b = aCoord(sube.deptos[i].proy).m;
      // Salvo cuando el movimiento topa contra el 0 % de un espacio, el corrimiento es exacto.
      assert.ok(b >= a + 5.99 || base.deptos[i].proy.cambio < 3.1, `${base.deptos[i].slug}: ${a} → ${b}`);
    }
    assert.ok(sube.provincia.probGana.peronismo >= base.provincia.probGana.peronismo);
    const baja = proyectar(entradas, params({ mov: { lib: -10 } }));
    assert.ok(baja.provincia.proy.libertario < base.provincia.proy.libertario - 5);
    const nacBase = proyectar(entradas, params({ libConcejos: "nacional" }));
    const nacBaja = proyectar(entradas, params({ libConcejos: "nacional", mov: { lib: -10 } }));
    assert.ok((nacBaja.bancas.proy.libertario ?? 0) < (nacBase.bancas.proy.libertario ?? 0));
  });

  it("una encuesta mueve la proyección hacia ella sin pasarla", () => {
    const e = encuesta();
    const con = proyectar(entradas, params({ encuesta: e }));
    const mBase = aCoord(base.provincia.proy).m;
    const mEnc = aCoord(e.provincia).m;
    const mCon = aCoord(con.provincia.proy).m;
    assert.ok(mEnc > mBase, "la encuesta es más peronista que la historia (dato de la prueba)");
    assert.ok(mCon > mBase && mCon < mEnc, `${mBase} < ${mCon} < ${mEnc}`);
    assert.ok(con.encuesta);
    for (const v of Object.values(con.encuesta.peso)) assert.ok(v > 0 && v < 1);
    // La encuesta reduce la incertidumbre provincial.
    assert.ok(con.incertidumbre.prov.m < base.incertidumbre.prov.m);
  });

  it("pesa más una encuesta grande y reciente que una chica y vieja", () => {
    const grande = proyectar(entradas, params({ encuesta: encuesta({ n: 3000, fecha: "2026-12-01" }) }));
    const chica = proyectar(entradas, params({ encuesta: encuesta({ n: 150, fecha: "2025-12-01" }) }));
    assert.ok(grande.encuesta && chica.encuesta);
    assert.ok(grande.encuesta.peso.m > chica.encuesta.peso.m);
    assert.ok(grande.encuesta.peso.lib > chica.encuesta.peso.lib);
  });

  it("el desglose por departamento corrige solo a ese departamento", () => {
    const local = { n: 400, shares: sh(20, 70, 5, 1, 4) };
    const con = proyectar(entradas, params({ encuesta: encuesta({ deptos: { capital: local } }) }));
    const sin = proyectar(entradas, params({ encuesta: encuesta() }));
    assert.equal(con.encuesta?.deptosConDato, 1);
    const cap = con.deptos.find((d) => d.slug === "capital")!;
    const capSin = sin.deptos.find((d) => d.slug === "capital")!;
    assert.ok(cap.proy.cambio > capSin.proy.cambio, "Capital se acerca a su propia encuesta");
    const otro = con.deptos.find((d) => d.slug === "rawson")!;
    const otroSin = sin.deptos.find((d) => d.slug === "rawson")!;
    assert.ok(Math.abs(otro.proy.peronismo - otroSin.proy.peronismo) < 1e-9, "los demás no se tocan");
    assert.ok(cap.encuesta && cap.encuesta.n === 400);
    // Menos de 30 casos no alcanza para corregir un departamento.
    const poco = proyectar(entradas, params({ encuesta: encuesta({ deptos: { capital: { n: 12, shares: local.shares } } }) }));
    assert.equal(poco.encuesta?.deptosConDato, 0);
  });

  it("una encuesta sin casos se ignora", () => {
    const r = proyectar(entradas, params({ encuesta: encuesta({ n: 0 }) }));
    assert.equal(r.encuesta, null);
  });

  it("un favorito muy amplio se ve casi seguro y uno parejo, en disputa", () => {
    const ullum = base.deptos.find((d) => d.slug === "ullum")!;
    assert.ok(ullum.probLider >= 90);
    const parejos = base.deptos.filter((d) => d.margen < 3);
    for (const d of parejos) assert.ok(d.probLider < 70, d.slug);
  });
});

describe("bancas de los Concejos y rendimiento municipal de los libertarios", () => {
  it("la proporción municipal/nacional sale de los datos de 2023", () => {
    assert.ok(entradas.ratioLibMunicipal !== null);
    assert.ok(entradas.ratioLibMunicipal > 0.1 && entradas.ratioLibMunicipal < 0.3, String(entradas.ratioLibMunicipal));
  });

  it("sharesParaBancas conserva el 100 %, reduce a los libertarios y reparte lo que pierden", () => {
    const s = sh(37, 28.5, 29, 1.4, 4.1);
    const m = sharesParaBancas(s, 0.2, "municipal");
    assert.ok(Math.abs(suma(m) - 100) < 1e-9);
    assert.ok(Math.abs(m.libertario - 5.8) < 1e-9);
    assert.ok(m.peronismo > s.peronismo && m.cambio > s.cambio && m.izquierda > s.izquierda);
    // En proporción a su tamaño: el peronismo, que es más grande, recibe más.
    assert.ok(m.peronismo - s.peronismo > m.cambio - s.cambio);
    assert.deepEqual(sharesParaBancas(s, 0.2, "nacional"), s);
    assert.deepEqual(sharesParaBancas(s, null, "municipal"), s);
    assert.deepEqual(sharesParaBancas(s, 1, "municipal"), s);
    assert.deepEqual(sharesParaBancas(sh(0, 0, 100), 0.2, "municipal"), sh(0, 0, 100), "si todo es libertario no hay a quién repartirle");
  });

  it("el modo municipal le da menos bancas a los libertarios que el nacional, y el total no cambia", () => {
    const mun = proyectar(entradas, params({ libConcejos: "municipal" }));
    const nac = proyectar(entradas, params({ libConcejos: "nacional" }));
    assert.equal(mun.parametros.libConcejos, "municipal");
    assert.ok(mun.parametros.ratioLib < 1);
    assert.equal(nac.parametros.ratioLib, 1);
    assert.ok((mun.bancas.proy.libertario ?? 0) < (nac.bancas.proy.libertario ?? 0));
    assert.equal(ESPACIOS_PROY.reduce((s, k) => s + (mun.bancas.proy[k] ?? 0), 0), 138);
    assert.equal(ESPACIOS_PROY.reduce((s, k) => s + (nac.bancas.proy[k] ?? 0), 0), 138);
    // Es el modo por defecto, y no toca a los favoritos ni a las probabilidades por departamento.
    assert.equal(proyectar(entradas, params()).parametros.libConcejos, "municipal");
    assert.deepEqual(mun.deptos.map((d) => d.lider), nac.deptos.map((d) => d.lider));
    assert.deepEqual(mun.deptos.map((d) => d.probLider), nac.deptos.map((d) => d.probLider));
  });

  it("con los libertarios al nivel municipal, quedan unas pocas bancas (en 2023 fueron 3)", () => {
    const mun = proyectar(entradas, params({ libConcejos: "municipal" }));
    assert.ok((mun.bancas.proy.libertario ?? 0) <= 15, String(mun.bancas.proy.libertario));
  });
});

describe("textos de la proyección", () => {
  const p = proyectar(entradas, params({ encuesta: encuesta({ deptos: { capital: { n: 300, shares: sh(10, 85, 3, 1, 1) } } }) }));
  const sinEnc = proyectar(entradas, params());

  it("los hallazgos traen provincia, vuelcos, Concejos y calibración", () => {
    const ids = hallazgosDe(sinEnc, ctx).map((h) => h.id);
    for (const id of ["provincia", "vuelcos", "concejos", "backtest", "encuestas-publicas"]) assert.ok(ids.includes(id), id);
    assert.ok(!ids.includes("encuesta"));
    const conEnc = hallazgosDe(p, ctx).map((h) => h.id);
    assert.ok(conEnc.includes("encuesta"));
  });

  it("ningún texto trae undefined, NaN ni null", () => {
    for (const t of [
      briefingParaIA(p, ctx),
      briefingParaIA(sinEnc, ctx),
      lecturaLocal(p, ctx),
      ...hallazgosDe(p, ctx).map((h) => `${h.titulo} ${h.detalle}`),
    ]) {
      assert.ok(!/undefined|NaN|\bnull\b|\[object/.test(t), t.slice(0, 200));
    }
  });

  it("el resumen para la IA nombra los 19 departamentos y declara sus límites", () => {
    const b = briefingParaIA(p, ctx);
    for (const d of p.deptos) assert.ok(b.includes(d.nombre), d.nombre);
    assert.match(b, /NO es una encuesta/);
    assert.match(b, /LÍMITES/);
    assert.match(b, /Prueba/);
  });

  it("avisa cómo se midieron los libertarios en las bancas", () => {
    const mun = hallazgosDe(proyectar(entradas, params({ libConcejos: "municipal" })), ctx).find((h) => h.id === "libertarios-municipal");
    const nac = hallazgosDe(proyectar(entradas, params({ libConcejos: "nacional" })), ctx).find((h) => h.id === "libertarios-municipal");
    assert.ok(mun && nac);
    assert.equal(mun.tono, "info");
    assert.equal(nac.tono, "alerta");
    assert.match(nac.titulo, /techo/);
    assert.match(briefingParaIA(proyectar(entradas, params({ libConcejos: "nacional" })), ctx), /techo/);
  });

  it("la respuesta local reconoce departamentos y temas", () => {
    assert.match(respuestaLocal(p, ctx, "¿Qué pasa en Rawson?"), /Rawson/);
    assert.match(respuestaLocal(p, ctx, "como queda santa lucia"), /Santa Lucía/);
    assert.match(respuestaLocal(p, ctx, "¿Cuántas bancas tiene cada espacio?"), /Concejos/);
    assert.match(respuestaLocal(p, ctx, "qué tan confiable es"), /método|acertó/);
    assert.match(respuestaLocal(p, ctx, "hola"), /Lectura de la proyección/);
  });
});

describe("encuestas propias", () => {
  it("reconoce a qué espacio pertenece cada opción", () => {
    const casos: [string, string | null][] = [
      ["Fuerza San Juan", "peronismo"],
      ["Sergio Uñac", "peronismo"],
      ["Frente de Todos / PJ", "peronismo"],
      ["Marcelo Orrego", "cambio"],
      ["Por San Juan", "cambio"],
      ["Unidos por San Juan", "cambio"],
      ["La Libertad Avanza", "libertario"],
      ["LLA (Milei)", "libertario"],
      ["Frente de Izquierda (FIT-U)", "izquierda"],
      ["NS/NC", "indeciso"],
      ["No sabe / no contesta", "indeciso"],
      ["Voto en blanco", "indeciso"],
      ["Otros", "otros"],
      ["Una opción cualquiera", null],
    ];
    for (const [label, esperado] of casos) assert.equal(clasificarOpcion(label), esperado, label);
  });

  it("«San Juan por Todos» es peronismo y no confunde con «Por San Juan»", () => {
    assert.equal(clasificarOpcion("San Juan por Todos"), "peronismo");
    assert.equal(clasificarOpcion("Por San Juan (Martín)"), "cambio");
  });

  it("reconoce el texto de una pregunta de voto", () => {
    assert.ok(esPreguntaDeVoto("Si hoy fueran las elecciones, ¿a quién votaría?"));
    assert.ok(esPreguntaDeVoto("Intención de voto para gobernador"));
    assert.ok(!esPreguntaDeVoto("¿Cómo califica la limpieza de su barrio?"));
  });

  it("calcula los porcentajes entre decididos y deja afuera a indecisos y blancos", () => {
    const d = clasificarDistribucion([
      { name: "Fuerza San Juan", value: 300 },
      { name: "Por San Juan", value: 200 },
      { name: "La Libertad Avanza", value: 100 },
      { name: "NS/NC", value: 150 },
      { name: "Voto en blanco", value: 50 },
    ]);
    assert.equal(d.decididos, 600);
    assert.equal(d.total, 800);
    assert.ok(d.shares);
    assert.ok(Math.abs(d.shares.peronismo - 50) < 1e-9);
    assert.ok(Math.abs(d.shares.cambio - 33.333333) < 1e-4);
    assert.ok(Math.abs((d.indecisos ?? 0) - 25) < 1e-9);
    assert.equal(d.espacios, 3);
  });

  it("solo toma preguntas de opción única con al menos dos espacios", () => {
    const voto = [
      { name: "Fuerza San Juan", value: 40 },
      { name: "Por San Juan", value: 30 },
      { name: "NS/NC", value: 10 },
    ];
    assert.ok(evaluarPregunta({ id: "q1", text: "¿A quién votaría?", type: "opcion_unica", distribution: voto }));
    assert.equal(evaluarPregunta({ id: "q1", text: "¿A quién votaría?", type: "opcion_multiple", distribution: voto }), null);
    assert.equal(evaluarPregunta({ id: "q2", text: "¿Qué barrio?", type: "opcion_unica", distribution: [{ name: "Centro", value: 10 }, { name: "Norte", value: 9 }] }), null);
    assert.equal(
      evaluarPregunta({ id: "q3", text: "x", type: "opcion_unica", distribution: [{ name: "Fuerza San Juan", value: 10 }, { name: "NS/NC", value: 5 }] }),
      null,
      "un solo espacio no alcanza para estimar nada",
    );
    // Si la mayoría de las respuestas no se pudo asignar, no es una pregunta de voto.
    assert.equal(
      evaluarPregunta({
        id: "q4",
        text: "¿Qué candidato le gusta?",
        type: "opcion_unica",
        distribution: [{ name: "Fuerza San Juan", value: 5 }, { name: "Por San Juan", value: 5 }, { name: "Juan Pérez", value: 60 }],
      }),
      null,
    );
  });

  it("elige la mejor pregunta de voto de una encuesta", () => {
    const mejor = mejorPreguntaDeVoto([
      { id: "a", text: "¿Cómo califica la gestión?", type: "escala", distribution: [] },
      { id: "b", text: "Imagen del gobernador", type: "opcion_unica", distribution: [{ name: "Positiva", value: 5 }, { name: "Negativa", value: 4 }] },
      {
        id: "c",
        text: "Si hoy fueran las elecciones, ¿a quién votaría?",
        type: "opcion_unica",
        distribution: [{ name: "Fuerza San Juan", value: 40 }, { name: "Por San Juan", value: 30 }, { name: "La Libertad Avanza", value: 20 }],
      },
    ]);
    assert.equal(mejor?.questionId, "c");
  });

  it("asigna zonas a departamentos", () => {
    const deptos = entradas.deptos;
    assert.equal(deptoDeZona("Rivadavia", deptos), "rivadavia");
    assert.equal(deptoDeZona("Dpto. Santa Lucía", deptos), "santa-lucia");
    assert.equal(deptoDeZona("Capital (Ciudad de San Juan)", deptos), "capital");
    assert.equal(deptoDeZona("25 de Mayo", deptos), "25-de-mayo");
    assert.equal(deptoDeZona("San Martín", deptos), "san-martin");
    assert.equal(deptoDeZona("Valle Fértil", deptos), "valle-fertil");
    assert.equal(deptoDeZona("Centro", deptos), null);
    assert.equal(deptoDeZona("Sin zona", deptos), null);
  });
});

describe("parámetros de la URL", () => {
  it("valores inválidos vuelven al valor inicial y los extremos se acotan", () => {
    const p = leerParams(new URLSearchParams("enc=<script>&mov_m=999&mov_lib=-999&mov_izq=abc&man_n=-4&org=no-es-uuid"));
    assert.equal(p.enc, "auto");
    assert.equal(p.mov.m, 15);
    assert.equal(p.mov.lib, -15);
    assert.equal(p.mov.izq, 0);
    assert.equal(p.manual.n, 1);
    assert.equal(p.org, "");
  });

  it("acepta coma decimal y fuentes con el formato encuesta~pregunta", () => {
    const p = leerParams({ enc: "srv_1~q-9", mov_m: "2,5", man_f: "2026-10-02", org: "123e4567-e89b-12d3-a456-426614174000" });
    assert.equal(p.enc, "srv_1~q-9");
    assert.equal(p.mov.m, 2.5);
    assert.equal(p.manual.fecha, "2026-10-02");
    assert.equal(p.org, "123e4567-e89b-12d3-a456-426614174000");
    assert.equal(leerParams({ enc: "a~b~c" }).enc, "auto");
    assert.equal(leerParams({ man_f: "ayer" }).manual.fecha, "");
    assert.equal(numero("", 0, 10, 7), 7);
  });

  it("el modo de bancas viaja en la URL solo cuando se aparta del valor inicial", () => {
    assert.equal(leerParams(new URLSearchParams("")).libConcejos, "municipal");
    assert.equal(leerParams(new URLSearchParams("lc=nacional")).libConcejos, "nacional");
    assert.equal(leerParams(new URLSearchParams("lc=otra-cosa")).libConcejos, "municipal");
    assert.equal(aQuery(leerParams(new URLSearchParams("lc=nacional"))), "lc=nacional");
    assert.equal(aQuery(leerParams(new URLSearchParams("lc=municipal"))), "");
  });

  it("ida y vuelta por querystring", () => {
    const original = leerParams(new URLSearchParams("enc=manual&mov_m=3&mov_lib=-4&man_pe=44&man_ca=36&man_li=14&man_iz=2&man_ot=4&man_n=900&man_f=2026-11-20"));
    const otra = leerParams(new URLSearchParams(aQuery(original)));
    assert.deepEqual(otra, original);
    assert.equal(aQuery(leerParams(new URLSearchParams(""))), "");
  });

  it("la carga manual se reescala a 100 y se rechaza si está vacía", () => {
    assert.equal(entradaManual(leerParams(new URLSearchParams("enc=manual")).manual), null);
    const e = entradaManual({ pe: 40, ca: 30, li: 20, iz: 0, ot: 0, n: 500, fecha: "" });
    assert.ok(e);
    assert.ok(Math.abs(e.provincia.peronismo - 44.444444) < 1e-4);
    assert.ok(Math.abs(suma(e.provincia) - 100) < 1e-9);
    assert.equal(e.fecha, null);
    assert.equal(e.origen, "manual");
  });
});

describe("el modelo y las bancas", () => {
  it("vacio() no comparte referencias", () => {
    const a = vacio();
    a.peronismo = 5;
    assert.equal(vacio().peronismo, 0);
  });

  it("con solo una elección en el historial, sigue proyectando", () => {
    const una: Entradas = { ...entradas, fotos: entradas.fotos.filter((f) => f.id === "2025-legislativas") };
    const r = proyectar(una, params());
    assert.equal(r.deptos.length, 19);
    assert.deepEqual(r.backtest.casos, []);
    for (const d of r.deptos) assert.ok(Math.abs(suma(d.base) - 100) < 1e-6);
  });
});
