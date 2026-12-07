import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  agrupar,
  mesasDeCircuito,
  padronPor,
  resumenDeCircuito,
  resumenDeDepartamento,
  resumenPorCircuito,
  resumenPorDepartamento,
  resumenProvincia,
} from "../src/lib/electoral/agg";
import {
  CAMBIOS_2027,
  CONCEJOS_2023,
  NOMINAS_CONCEJOS,
  bancas2027,
  bancasPorSub,
  dhondt,
  repartirBancas,
  repartoDelDepartamento,
} from "../src/lib/electoral/concejos";
import { ENCUESTAS } from "../src/lib/electoral/encuestas";
import {
  GRAN_SAN_JUAN,
  mapaDeMunicipales,
  mapaDeResultados,
  mapaDeUbicacion,
  mapaProvincial,
  opacidadPorMargen,
} from "../src/lib/electoral/mapa";
import {
  CARGOS_MUNICIPALES,
  INTENDENTES_2023,
  apellidoDe,
  esCargoMunicipal,
  listasPlanas,
  resumirMunicipal,
  sumarMunicipales,
  type CargoMunicipal,
  type MunicipalesRaw,
} from "../src/lib/electoral/municipales";
import { PROVINCIAL_2023, pctProvincial } from "../src/lib/electoral/provincial-2023";
import type { ElectionIndexItem, ElectionRaw, Territorio } from "../src/lib/electoral/types";

const dir = new URL("../src/data/electoral/san-juan/", import.meta.url);
const read = <T,>(file: string) => JSON.parse(readFileSync(new URL(file, dir), "utf8")) as T;
const territorio = read<Territorio>("territorio.json");
const indice = read<ElectionIndexItem[]>("elecciones.json");
const eleccion = (id: string) => read<ElectionRaw>(`e-${id}.json`);
const municipales = read<MunicipalesRaw>("municipales-2023.json");
const geo = read<{
  viewBox: number[];
  granSanJuan: { viewBox: number[]; slugs: string[] };
  departamentos: { slug: string; nombre: string; d: string; cx: number; cy: number; area: number }[];
}>("mapa.json");
const sinTildes = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

describe("datos electorales de San Juan", () => {
  it("la geografía es la de San Juan: 19 departamentos y 145 circuitos", () => {
    assert.equal(territorio.departamentos.length, 19);
    assert.equal(territorio.circuitos.length, 145);
    const ids = new Set(territorio.circuitos.map((c) => c.id));
    assert.equal(ids.size, 145, "los ids de circuito no se repiten (hay sufijos como 90A)");
    const deptos = new Set(territorio.departamentos.map((d) => d.id));
    for (const c of territorio.circuitos) assert.ok(deptos.has(c.depto), `circuito ${c.id} con departamento inexistente`);
  });

  it("toda mesa pertenece a un circuito conocido y no hay mesas repetidas", () => {
    const ids = new Set(territorio.circuitos.map((c) => c.id));
    for (const item of indice) {
      const e = eleccion(item.id);
      const vistas = new Set<number>();
      for (const m of e.mesas) {
        assert.ok(ids.has(m[1]), `${e.id}: mesa ${m[0]} en circuito desconocido ${m[1]}`);
        assert.ok(!vistas.has(m[0]), `${e.id}: mesa ${m[0]} repetida`);
        vistas.add(m[0]);
      }
      assert.equal(e.mesas.length, item.mesas);
      for (const cargo of e.cargos) assert.equal(cargo.filas.length, e.mesas.length);
    }
  });

  it("Legislativas 2025: totales provinciales coinciden con el escrutinio publicado", () => {
    const e = eleccion("2025-legislativas");
    const r = resumenProvincia(e, "diputados");
    assert.ok(r);
    assert.equal(r.mesas, 1843);
    assert.equal(r.mesasEscrutadas, 1835);
    const porNombre = new Map(r.filas.map((f) => [f.partido.corto, f.votos]));
    assert.equal(porNombre.get("Fuerza San Juan"), 146_856);
    assert.equal(porNombre.get("Por San Juan"), 132_286);
    assert.equal(porNombre.get("La Libertad Avanza"), 110_864);
    assert.equal(r.ganador?.partido.corto, "Fuerza San Juan");
    assert.equal(r.votantes, r.positivos + r.blancos + r.nulos + r.otros);
  });

  it("Generales 2023: la Libertad Avanza gana la presidencial en San Juan", () => {
    const e = eleccion("2023-generales");
    const r = resumenProvincia(e, "presidente");
    assert.equal(r?.ganador?.partido.corto, "La Libertad Avanza");
    assert.equal(r?.ganador?.votos, 155_821);
    assert.equal(r?.filas.find((f) => f.partido.corto === "Unión por la Patria")?.votos, 147_523);
  });

  it("la suma de los departamentos y de los circuitos da el total provincial", () => {
    for (const item of indice) {
      const e = eleccion(item.id);
      for (const cargo of e.cargos) {
        const total = resumenProvincia(e, cargo.id)!;
        const deptos = [...resumenPorDepartamento(e, cargo.id, territorio).values()];
        const circuitos = [...resumenPorCircuito(e, cargo.id, territorio).values()];
        for (const grupo of [deptos, circuitos]) {
          assert.equal(grupo.reduce((s, r) => s + r.positivos, 0), total.positivos, `${e.id}/${cargo.id} positivos`);
          assert.equal(grupo.reduce((s, r) => s + r.blancos, 0), total.blancos);
          assert.equal(grupo.reduce((s, r) => s + r.nulos, 0), total.nulos);
          assert.equal(grupo.reduce((s, r) => s + r.electores, 0), total.electores);
          assert.equal(grupo.reduce((s, r) => s + r.mesas, 0), total.mesas);
        }
        assert.equal(deptos.length, 19);
      }
    }
  });

  it("el detalle mesa por mesa de un circuito suma el resumen del circuito", () => {
    const e = eleccion("2025-legislativas");
    const circuito = territorio.circuitos[0];
    const mesas = mesasDeCircuito(e, "diputados", circuito.id);
    const resumen = resumenDeCircuito(e, "diputados", circuito.id)!;
    assert.equal(mesas.length, resumen.mesas);
    assert.equal(mesas.reduce((s, m) => s + m.positivos, 0), resumen.positivos);
    assert.equal(mesas.reduce((s, m) => s + m.electores, 0), resumen.electores);
    assert.ok(mesas.every((m) => m.local !== null), "en 2025 cada mesa tiene su local de votación");
  });

  it("una mesa sin escrutar suma al padrón pero no a los votos ni a la participación", () => {
    const e = eleccion("2025-legislativas");
    const sinEscrutar = e.mesas.find((m) => !m[3]);
    assert.ok(sinEscrutar);
    const fila = mesasDeCircuito(e, "diputados", sinEscrutar[1]).find((m) => m.mesa === sinEscrutar[0])!;
    assert.equal(fila.escrutada, false);
    assert.equal(fila.votantes, 0);
    assert.equal(fila.participacion, null);
    const r = resumenDeCircuito(e, "diputados", sinEscrutar[1])!;
    assert.ok(r.electoresEscrutados < r.electores);
  });

  it("el padrón crece entre 2021 y 2025 y los porcentajes están acotados", () => {
    const p21 = padronPor(eleccion("2021-generales"), () => "sj").get("sj")!;
    const p25 = padronPor(eleccion("2025-legislativas"), () => "sj").get("sj")!;
    assert.ok(p25.electores > p21.electores);
    for (const item of indice) {
      const e = eleccion(item.id);
      const r = resumenProvincia(e, e.cargos[0].id)!;
      assert.ok(r.participacion! > 50 && r.participacion! <= 100, `${e.id} participación ${r.participacion}`);
      const suma = r.filas.reduce((s, f) => s + f.pct, 0);
      assert.ok(Math.abs(suma - 100) < 1e-6);
    }
  });

  it("agrupar ignora las mesas sin grupo", () => {
    const e = eleccion("2025-legislativas");
    const solo = agrupar(e, "diputados", (m) => (m[1] === "1" ? "uno" : null));
    assert.deepEqual([...solo.keys()], ["uno"]);
    assert.equal(
      resumenDeDepartamento(e, "diputados", territorio, 1)!.mesas,
      [...e.mesas].filter((m) => territorio.circuitos.find((c) => c.id === m[1])?.depto === 1).length,
    );
  });
});

describe("elección provincial 2023 y encuestas", () => {
  it("los lemas suman los votos positivos y los departamentos ganados son 10 y 9", () => {
    assert.equal(PROVINCIAL_2023.lemas.reduce((s, l) => s + l.votos, 0), PROVINCIAL_2023.positivos);
    assert.equal(
      PROVINCIAL_2023.positivos + PROVINCIAL_2023.blancos + PROVINCIAL_2023.nulos,
      PROVINCIAL_2023.votantes,
    );
    assert.ok(Math.abs(pctProvincial(223_642) - 51.6) < 0.01);
    const ganadores = Object.values(PROVINCIAL_2023.ganadorPorDepto);
    assert.equal(ganadores.filter((g) => g === "cambio").length, 10);
    assert.equal(ganadores.filter((g) => g === "peronismo").length, 9);
    const slugs = new Set(territorio.departamentos.map((d) => d.slug));
    for (const slug of Object.keys(PROVINCIAL_2023.ganadorPorDepto)) assert.ok(slugs.has(slug), slug);
    assert.equal(slugs.size, Object.keys(PROVINCIAL_2023.ganadorPorDepto).length);
  });

  it("cada encuesta tiene fuente, muestra y porcentajes que no superan 100", () => {
    const ids = new Set<string>();
    for (const enc of ENCUESTAS) {
      assert.ok(!ids.has(enc.id), `id repetido ${enc.id}`);
      ids.add(enc.id);
      assert.ok(enc.fuentes.length > 0 && enc.fuentes.every((f) => f.url.startsWith("https://")));
      assert.ok(enc.muestra > 0);
      const suma = enc.opciones.reduce((s, o) => s + o.valor, 0) + (enc.blanco ?? 0) + (enc.indecisos ?? 0);
      assert.ok(suma <= 100.5, `${enc.id} suma ${suma}`);
    }
  });
});

describe("municipales 2023: intendentes, concejales y diputados departamentales", () => {
  const cargos = CARGOS_MUNICIPALES.map((c) => c.id);

  it("están los 19 departamentos con los tres cargos", () => {
    const slugs = territorio.departamentos.map((d) => d.slug).sort();
    assert.deepEqual(Object.keys(municipales.departamentos).sort(), slugs);
    for (const slug of slugs) for (const c of cargos) assert.ok(municipales.departamentos[slug][c], `${slug}/${c}`);
    assert.ok(esCargoMunicipal("concejales") && !esCargoMunicipal("gobernador"));
  });

  it("los votos cierran: listas = subagrupación, subagrupaciones = agrupación y positivos + blancos + nulos = emitidos", () => {
    const chequear = (donde: string, c: CargoMunicipal) => {
      let positivos = 0;
      for (const a of c.agrupaciones) {
        assert.equal(a.subs.reduce((n, x) => n + x.votos, 0), a.votos, `${donde}: subs de ${a.nombre}`);
        for (const sub of a.subs) {
          assert.equal(sub.listas.reduce((n, l) => n + l.votos, 0), sub.votos, `${donde}: listas de ${sub.nombre}`);
        }
        positivos += a.votos;
      }
      assert.equal(positivos + c.blancos + c.nulos, c.totales, `${donde}: totales`);
    };
    for (const [slug, d] of Object.entries(municipales.departamentos)) for (const c of cargos) chequear(`${slug}/${c}`, d[c]);
    chequear("provincia", municipales.provincia);
  });

  it("los departamentos suman la provincia con la misma diferencia (4 votos) que trae el documento oficial", () => {
    for (const c of cargos) {
      const total = sumarMunicipales(Object.values(municipales.departamentos).map((d) => d[c])).totales;
      assert.equal(total, 454_507, c);
    }
    assert.equal(municipales.provincia.totales, 454_511);
  });

  it("15 intendencias para San Juan por Todos y 4 para Unidos por San Juan", () => {
    const ganadas = new Map<string, number>();
    for (const d of Object.values(municipales.departamentos)) {
      const g = resumirMunicipal(d.intendente).ganadora!.nombre;
      ganadas.set(g, (ganadas.get(g) ?? 0) + 1);
    }
    assert.equal(ganadas.get("San Juan por Todos"), 15);
    assert.equal(ganadas.get("Unidos por San Juan"), 4);
    assert.equal([...ganadas.values()].reduce((a, b) => a + b, 0), 19);
  });

  it("el intendente que sale de los votos coincide con el que publicó la prensa en cada departamento", () => {
    assert.deepEqual(Object.keys(INTENDENTES_2023).sort(), Object.keys(municipales.departamentos).sort());
    for (const [slug, d] of Object.entries(municipales.departamentos)) {
      const electo = resumirMunicipal(d.intendente).electo!;
      assert.ok(sinTildes(INTENDENTES_2023[slug]).includes(apellidoDe(electo.candidato)), `${slug}: ${electo.candidato} vs ${INTENDENTES_2023[slug]}`);
    }
  });

  it("las internas: Chimbas la ganó San Juan Vuelve (Gioja) y las otras 14 intendencias del peronismo, Vamos San Juan", () => {
    const porSub = new Map<string, string[]>();
    for (const [slug, d] of Object.entries(municipales.departamentos)) {
      const r = resumirMunicipal(d.intendente);
      if (r.ganadora!.nombre !== "San Juan por Todos") continue;
      porSub.set(r.electo!.sub, [...(porSub.get(r.electo!.sub) ?? []), slug]);
    }
    assert.deepEqual(porSub.get("San Juan Vuelve"), ["chimbas"]);
    assert.equal(porSub.get("Vamos San Juan")?.length, 14);
  });

  it("la tabla lista por lista queda ordenada y sus porcentajes suman 100", () => {
    const lista = listasPlanas(municipales.departamentos.capital.concejales);
    assert.ok(lista.length > 4);
    for (let i = 1; i < lista.length; i++) assert.ok(lista[i - 1].votos >= lista[i].votos);
    assert.ok(Math.abs(lista.reduce((n, l) => n + l.pct, 0) - 100) < 0.001);
  });
});

describe("mapa de San Juan", () => {
  it("tiene los 19 departamentos de la geografía electoral, con trazo y centro dentro del encuadre", () => {
    const slugs = territorio.departamentos.map((d) => d.slug).sort();
    assert.deepEqual(geo.departamentos.map((d) => d.slug).sort(), slugs);
    const [x0, y0, w, h] = geo.viewBox;
    assert.ok(w > 100 && h > 100);
    for (const d of geo.departamentos) {
      assert.ok(d.d.startsWith("M") && d.d.endsWith("Z") && d.d.length > 100, d.slug);
      assert.ok(d.cx >= x0 && d.cx <= x0 + w && d.cy >= y0 && d.cy <= y0 + h, `centro de ${d.slug}`);
      assert.ok(d.area > 0, d.slug);
    }
  });

  it("el Gran San Juan del código coincide con el del archivo y su encuadre contiene los 8 centros", () => {
    assert.deepEqual([...GRAN_SAN_JUAN].sort(), [...geo.granSanJuan.slugs].sort());
    const [x0, y0, w, h] = geo.granSanJuan.viewBox;
    for (const slug of GRAN_SAN_JUAN) {
      const d = geo.departamentos.find((x) => x.slug === slug)!;
      assert.ok(d.cx >= x0 && d.cx <= x0 + w && d.cy >= y0 && d.cy <= y0 + h, slug);
    }
  });

  it("el mapa de municipales pinta 19 departamentos y la leyenda cuenta 15 y 4 intendencias", () => {
    const m = mapaDeMunicipales(territorio, municipales, "intendente", (s) => `/x/${s}`);
    assert.equal(Object.keys(m.datos).length, 19);
    assert.deepEqual(m.leyenda.map((l) => l.label), ["San Juan por Todos (15 intendencias)", "Unidos por San Juan (4 intendencias)"]);
    assert.equal(m.datos.chimbas.href, "/x/chimbas");
    assert.ok(m.datos.capital.lineas?.some((l) => l.k === "Intendente" && l.v.includes("Laciar")));
    const c = mapaDeMunicipales(territorio, municipales, "concejales", (s) => s);
    assert.ok(c.leyenda.every((l) => l.label.includes("departamentos")));
  });

  it("el mapa provincial usa los ganadores por departamento (10 y 9)", () => {
    const nombres = { cambio: "Unidos por San Juan", peronismo: "San Juan por Todos", libertario: "L", izquierda: "I", otros: "O" };
    const m = mapaProvincial(territorio, PROVINCIAL_2023.ganadorPorDepto, nombres);
    assert.equal(Object.keys(m.datos).length, 19);
    assert.deepEqual(m.leyenda.map((l) => l.label), ["Unidos por San Juan (10)", "San Juan por Todos (9)"]);
  });

  it("el mapa de una elección con mesas pinta cada departamento con quien ganó y enlaza a su página", () => {
    const item = indice.find((i) => i.cargos.some((c) => c.id === "diputados")) ?? indice[0];
    const e = eleccion(item.id);
    const cargo = e.cargos.find((c) => c.id === "diputados") ?? e.cargos[0];
    const porDepto = resumenPorDepartamento(e, cargo.id, territorio);
    const m = mapaDeResultados(territorio, porDepto, (s) => `/t/${s}`);
    assert.equal(Object.keys(m.datos).length, porDepto.size);
    for (const [slug, d] of Object.entries(m.datos)) {
      assert.equal(d.href, `/t/${slug}`);
      assert.ok(d.opacidad! >= 0.42 && d.opacidad! <= 1, slug);
    }
    assert.equal(m.leyenda.reduce((n, l) => n + Number(/\((\d+)\)$/.exec(l.label)![1]), 0), porDepto.size);
  });

  it("el mapa de ubicación resalta uno solo, sin enlace, y deja navegar los demás", () => {
    const m = mapaDeUbicacion(territorio, "pocito", (s) => `/u/${s}`);
    assert.equal(m.datos.pocito.href, undefined);
    assert.equal(m.datos.capital.href, "/u/capital");
    assert.equal(m.datos.pocito.fill, "var(--primary)");
  });

  it("el sombreado por margen queda entre 0,42 y 1", () => {
    assert.equal(opacidadPorMargen(0), 0.42);
    assert.equal(opacidadPorMargen(null), 0.42);
    assert.equal(opacidadPorMargen(500), 1);
    assert.ok(opacidadPorMargen(15) > 0.42 && opacidadPorMargen(15) < 1);
  });
});

describe("concejales 2023: bancas de los 19 Concejos Deliberantes", () => {
  const slugs = territorio.departamentos.map((d) => d.slug);
  const reparto = (slug: string) => repartoDelDepartamento(slug, municipales.departamentos[slug].concejales)!;
  const bancasLista = (slug: string, agrupacion: string) =>
    reparto(slug)
      .reparto.listas.filter((l) => l.agrupacion === agrupacion && l.bancas > 0)
      .map((l) => l.bancas)
      .sort((x, y) => y - x);

  it("D'Hondt reparte por cocientes", () => {
    assert.deepEqual(dhondt([100, 80, 30], 6), [3, 2, 1]);
    assert.deepEqual(dhondt([10, 0], 3), [3, 0]);
  });

  it("cada uno de los 19 departamentos tiene su Concejo y las bancas cierran por frente y por lista", () => {
    assert.deepEqual(Object.keys(CONCEJOS_2023).sort(), [...slugs].sort());
    for (const slug of slugs) {
      const { info, reparto: r } = reparto(slug);
      assert.ok(info.bancas >= 5 && info.bancas <= 12, `${slug}: la Constitución fija entre 5 y 12 concejales`);
      assert.equal(r.agrupaciones.reduce((n, a) => n + a.bancas, 0), info.bancas, `${slug}: frentes`);
      assert.equal(r.listas.reduce((n, l) => n + l.bancas, 0), info.bancas, `${slug}: listas`);
    }
  });

  it("suman 131 concejales; Unidos por San Juan tiene 44, la cifra que publicó Diario de Cuyo para esa coalición", () => {
    const total = new Map<string, number>();
    for (const slug of slugs) for (const a of reparto(slug).reparto.agrupaciones) total.set(a.nombre, (total.get(a.nombre) ?? 0) + a.bancas);
    assert.equal(slugs.reduce((n, slug) => n + CONCEJOS_2023[slug].bancas, 0), 131);
    assert.equal(total.get("Unidos por San Juan"), 44);
    assert.equal(total.get("San Juan por Todos"), 84);
    assert.equal(total.get("Desarrollo y Libertad"), 3);
  });

  it("Capital: Cambia San Juan se queda con 7 de las 12 bancas (3, 3 y 1) y San Juan por Todos con 5", () => {
    const r = reparto("capital").reparto;
    assert.equal(r.agrupaciones.find((a) => a.nombre === "Unidos por San Juan")!.bancas, 7);
    assert.equal(r.agrupaciones.find((a) => a.nombre === "San Juan por Todos")!.bancas, 5);
    assert.equal(r.agrupaciones.find((a) => a.nombre === "Desarrollo y Libertad")?.bancas ?? 0, 0, "excluida: no figura en el reparto");
    assert.deepEqual(bancasLista("capital", "Unidos por San Juan"), [3, 3, 1]);
    assert.deepEqual(bancasLista("capital", "San Juan por Todos"), [3, 1, 1]);
    // Sin la excepción del Tribunal, la fórmula pura le daría una banca a Desarrollo y Libertad.
    const pura = repartirBancas(municipales.departamentos.capital.concejales, 12);
    assert.equal(pura.agrupaciones.find((a) => a.nombre === "Desarrollo y Libertad")!.bancas, 1);
  });

  it("Rawson: 5 Vamos San Juan, 3 San Juan Vuelve, 3 Cambia San Juan y 1 libertario, como los bloques que asumieron", () => {
    const porSub = Object.fromEntries(bancasPorSub(reparto("rawson").reparto).map((x) => [x.sub, x.bancas]));
    assert.deepEqual(porSub, { "Vamos San Juan": 5, "San Juan Vuelve": 3, "Cambia San Juan": 3, "Rugido de la Libertad": 1 });
    assert.equal(NOMINAS_CONCEJOS.rawson.completa, true);
    assert.equal(NOMINAS_CONCEJOS.rawson.concejales.length, CONCEJOS_2023.rawson.bancas);
  });

  it("Chimbas: 6 + 1 para San Juan por Todos, 1 + 1 para Unidos por San Juan y 1 para Desarrollo y Libertad", () => {
    assert.deepEqual(bancasLista("chimbas", "San Juan por Todos"), [6, 1]);
    assert.deepEqual(bancasLista("chimbas", "Unidos por San Juan"), [1, 1]);
    assert.deepEqual(bancasLista("chimbas", "Desarrollo y Libertad"), [1]);
  });

  it("otros repartos que informó la prensa", () => {
    const frente = (slug: string, nombre: string) => reparto(slug).reparto.agrupaciones.find((a) => a.nombre === nombre)!.bancas;
    assert.equal(frente("rivadavia", "Unidos por San Juan"), 6);
    assert.equal(frente("rivadavia", "San Juan por Todos"), 4);
    assert.deepEqual([frente("pocito", "San Juan por Todos"), frente("pocito", "Unidos por San Juan"), frente("pocito", "Desarrollo y Libertad")], [5, 2, 1]);
    assert.equal(frente("santa-lucia", "Unidos por San Juan"), 5);
    for (const slug of ["san-martin", "calingasta", "ullum"]) assert.equal(frente(slug, "San Juan por Todos"), 5, slug);
    assert.deepEqual(bancasLista("caucete", "San Juan por Todos"), [3, 2]);
    assert.deepEqual(bancasLista("calingasta", "San Juan por Todos"), [2, 2, 1]);
    assert.deepEqual(bancasLista("ullum", "San Juan por Todos"), [2, 2, 1]);
    assert.deepEqual(bancasLista("jachal", "San Juan por Todos"), [2, 2]);
    assert.deepEqual(bancasLista("25-de-mayo", "San Juan por Todos"), [3, 1]);
    assert.deepEqual(bancasLista("albardon", "San Juan por Todos"), [2, 1]);
    assert.deepEqual(bancasLista("valle-fertil", "San Juan por Todos"), [1, 1, 1, 1], "cuatro líneas internas distintas");
  });

  it("el tamaño de los 19 Concejos está respaldado por la prensa: ya no queda ninguno supuesto", () => {
    const estimados = Object.entries(CONCEJOS_2023).filter(([, i]) => i.origen === "estimado").map(([s]) => s);
    assert.deepEqual(estimados, []);
    for (const slug of ["angaco", "iglesia", "valle-fertil"]) assert.equal(CONCEJOS_2023[slug].bancas, 5, slug);
  });

  it("una nómina marcada como completa trae exactamente tantos nombres como bancas tiene el Concejo", () => {
    const completas = Object.entries(NOMINAS_CONCEJOS).filter(([, n]) => n.completa);
    assert.ok(completas.length >= 11, "hay nóminas completas en al menos 11 departamentos");
    for (const [slug, n] of completas) assert.equal(n.concejales.length, CONCEJOS_2023[slug].bancas, slug);
    for (const [slug, n] of Object.entries(NOMINAS_CONCEJOS).filter(([, n]) => !n.completa)) {
      assert.ok(n.concejales.length < CONCEJOS_2023[slug].bancas, `${slug}: parcial debe tener menos nombres que bancas`);
    }
  });

  it("nadie figura dos veces en un mismo Concejo y Mónica Lobos es de Capital, no de Sarmiento", () => {
    for (const [slug, n] of Object.entries(NOMINAS_CONCEJOS)) {
      const nombres = n.concejales.map((c) => c.nombre);
      assert.equal(new Set(nombres).size, nombres.length, slug);
    }
    assert.ok(NOMINAS_CONCEJOS.capital.concejales.some((c) => c.nombre === "Mónica Lobos"));
    assert.ok(!NOMINAS_CONCEJOS.sarmiento.concejales.some((c) => c.nombre === "Mónica Lobos"));
  });

  it("la composición por frente de las nóminas coincide con el reparto calculado donde la nota informa el bloque", () => {
    const peron = (slug: string) => NOMINAS_CONCEJOS[slug].concejales.filter((c) => /^Peronismo/.test(c.detalle ?? "")).length;
    const frente = (slug: string, nombre: string) => reparto(slug).reparto.agrupaciones.find((a) => a.nombre === nombre)?.bancas ?? 0;
    for (const slug of ["capital", "chimbas", "rivadavia", "santa-lucia", "caucete", "sarmiento"]) {
      assert.equal(peron(slug), frente(slug, "San Juan por Todos"), `${slug}: peronistas nombrados = bancas de San Juan por Todos`);
    }
  });

  it("en diciembre de 2027 crecen seis Concejos y el resto queda igual", () => {
    assert.deepEqual(CAMBIOS_2027, { chimbas: 12, rivadavia: 11, pocito: 9, "santa-lucia": 9, albardon: 7, "san-martin": 6 });
    assert.equal(bancas2027("chimbas"), 12);
    assert.equal(bancas2027("capital"), 12);
    assert.equal(slugs.reduce((n, s) => n + bancas2027(s), 0), 131 + 2 + 1 + 1 + 1 + 1 + 1);
  });

  it("las nóminas con nombres apuntan a departamentos reales y traen fuente", () => {
    for (const [slug, n] of Object.entries(NOMINAS_CONCEJOS)) {
      assert.ok(slugs.includes(slug), slug);
      assert.ok(n.concejales.length > 0 && n.fuentes.length > 0 && n.fuentes.every((f) => f.url.startsWith("https://")), slug);
    }
  });
});
