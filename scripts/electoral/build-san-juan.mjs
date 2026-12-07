#!/usr/bin/env node
/**
 * Genera los JSON de resultados electorales de San Juan que consume
 * `src/lib/electoral/*` (módulo "Electoral" del panel).
 *
 * Fuente: resultados provisorios por mesa de la Dirección Nacional Electoral
 * (Ministerio del Interior). Son datos abiertos:
 *   - 2021 PASO / Generales y 2023 Generales / Balotaje:
 *       https://www.argentina.gob.ar/dine/resultados-electorales
 *   - 2025 Legislativas (incluye locales de votación con coordenadas):
 *       https://datos.mininterior.gob.ar  (dataset "elecciones_legislativas_2025")
 *
 * Uso:
 *   node scripts/electoral/build-san-juan.mjs <carpeta-con-los-zip-extraidos>
 *
 * La carpeta tiene que respetar la estructura de los ZIP originales:
 *   2021_paso/2021_PASO/ResultadosElectorales.csv
 *   2021_gen/2021_Generales/ResultadosElectorales.csv
 *   2023_gen/2023_Generales/ResultadoElectorales_2023_Generales.csv
 *   2023_balotaje/2023_segundavuelta/ResultadosElectorales_2023_SegundaVuelta.csv
 *   2025_leg/resultados2025.csv  y  2025_leg/localesDeVotacionyMesas.csv
 *
 * Los CSV nacionales pesan hasta 1 GB: se leen en streaming y solo se
 * conservan las filas del distrito San Juan.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
if (!SRC) {
  console.error("Falta la carpeta de origen. Ver el encabezado del script.");
  process.exit(1);
}
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "data", "electoral", "san-juan");
fs.mkdirSync(OUT, { recursive: true });

const ELECTIONS = [
  {
    id: "2021-paso",
    nombre: "PASO 2021",
    fecha: "2021-09-12",
    tipo: "PASO",
    file: "2021_paso/2021_PASO/ResultadosElectorales.csv",
    fuente: "https://www.argentina.gob.ar/sites/default/files/2021-provisorios_paso.zip",
  },
  {
    id: "2021-generales",
    nombre: "Generales 2021",
    fecha: "2021-11-14",
    tipo: "GENERAL",
    file: "2021_gen/2021_Generales/ResultadosElectorales.csv",
    fuente: "https://www.argentina.gob.ar/sites/default/files/2021-provisorios_generales.zip",
  },
  {
    id: "2023-generales",
    nombre: "Generales 2023",
    fecha: "2023-10-22",
    tipo: "GENERAL",
    file: "2023_gen/2023_Generales/ResultadoElectorales_2023_Generales.csv",
    fuente: "https://www.argentina.gob.ar/sites/default/files/2023_generales_1.zip",
  },
  {
    id: "2023-balotaje",
    nombre: "Balotaje 2023",
    fecha: "2023-11-19",
    tipo: "BALOTAJE",
    file: "2023_balotaje/2023_segundavuelta/ResultadosElectorales_2023_SegundaVuelta.csv",
    fuente: "https://www.argentina.gob.ar/sites/default/files/2023_segundavuelta.zip",
  },
  {
    id: "2025-legislativas",
    nombre: "Legislativas 2025",
    fecha: "2025-10-26",
    tipo: "GENERAL",
    file: "2025_leg/resultados2025.csv",
    locales: "2025_leg/localesDeVotacionyMesas.csv",
    fuente: "https://datos.mininterior.gob.ar/dataset/947e871a-650e-4b63-8939-ecb29acb717c/resource/a24110fb-bfcf-47a6-8aa7-2e53dab9caf5/download/elecciones_legislativas_2025.zip",
  },
];

/** Cargos que se conservan (el Parlasur no se muestra). */
const CARGOS = [
  { re: /^PRESIDENTE/, id: "presidente", label: "Presidente y vice" },
  { re: /^SENADOR/, id: "senador", label: "Senadores nacionales" },
  { re: /^DIPUTADOS? NACIONAL/, id: "diputados", label: "Diputados nacionales" },
];

/** Alias de agrupaciones: nombre corto y "espacio" (clasificación orientativa propia). */
const PARTIES = [
  [/FRENTE DE TODOS/, "Frente de Todos", "peronismo"],
  [/UNION POR LA PATRIA|UNIÓN POR LA PATRIA/, "Unión por la Patria", "peronismo"],
  [/FUERZA SAN JUAN/, "Fuerza San Juan", "peronismo"],
  [/JUNTOS POR EL CAMBIO/, "Juntos por el Cambio", "cambio"],
  [/^POR SAN JUAN/, "Por San Juan", "cambio"],
  [/LA LIBERTAD AVANZA/, "La Libertad Avanza", "libertario"],
  [/IZQUIERDA/, "FIT-Unidad", "izquierda"],
  [/CONSENSO IS/, "Consenso Ischigualasto", "otros"],
  [/HACEMOS/, "Hacemos", "otros"],
  // Color fijo para evitar choques del hash dentro de una misma boleta.
  [/IDEAS DE LA LIBERTAD/, "Ideas de la Libertad", "otros", "#ca8a04"],
];
const ESPACIO_COLOR = { peronismo: "#1b9ad6", cambio: "#e0a800", libertario: "#7c3aed", izquierda: "#dc2626" };
const OTROS_PALETA = [
  "#0d9a86", "#c2410c", "#4d7c0f", "#be185d", "#0284c7", "#b45309",
  "#64748b", "#8b5cf6", "#0f766e", "#9d174d", "#475569", "#a16207",
];

function hash(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const SMALL = new Set(["de", "del", "la", "las", "los", "y", "el", "en", "a"]);
function titleCase(s) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (w.includes(".")) return w.toUpperCase();
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/^([\p{L}\d])/u, (c) => c.toUpperCase());
    })
    .join(" ");
}

function partyInfo(rawName) {
  const name = rawName.trim();
  for (const [re, corto, espacio, fijo] of PARTIES) {
    if (re.test(name.toUpperCase())) {
      return {
        corto,
        espacio,
        color: fijo ?? ESPACIO_COLOR[espacio] ?? OTROS_PALETA[hash(corto) % OTROS_PALETA.length],
      };
    }
  }
  const corto = titleCase(name);
  return { corto, espacio: "otros", color: OTROS_PALETA[hash(corto) % OTROS_PALETA.length] };
}

function parseLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Lee un CSV en streaming y entrega solo las filas de San Juan como objetos. */
async function* sanJuanRows(file) {
  const rl = readline.createInterface({
    input: fs.createReadStream(file, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  let header = null;
  for await (const line of rl) {
    if (!header) {
      header = parseLine(line.replace(/^﻿/, ""));
      continue;
    }
    if (!/san juan/i.test(line)) continue; // descarte rápido antes de parsear
    const f = parseLine(line);
    const row = {};
    header.forEach((h, i) => (row[h] = f[i]));
    if (/^san juan$/i.test(row.distrito_nombre ?? "")) yield row;
  }
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const territorio = { departamentos: new Map(), circuitos: new Map() };
const indice = [];
let territorioListo = false;

for (const election of ELECTIONS) {
  const file = path.join(SRC, election.file);
  console.log(`> ${election.id}: ${file}`);
  const mesas = new Map(); // mesaId -> { circuito, electores, escrutada }
  const cargos = new Map(); // cargoId -> { partidos: Map, votos: Map<mesaId, {blanco,nulo,otros,p:Map}> }

  for await (const r of sanJuanRows(file)) {
    if (r.padron_tipo && r.padron_tipo !== "NORMAL") continue;
    const cargo = CARGOS.find((c) => c.re.test(r.cargo_nombre.toUpperCase()));
    const mesaId = num(r.mesa_id);
    // Algunos circuitos llevan sufijo (90A, 110A): el id es texto, sin ceros a la izquierda.
    const circuitoId = String(r.circuito_id).trim().replace(/^0+(?=\d)/, "");
    const deptoId = num(r.seccion_id);

    if (!territorio.departamentos.has(deptoId)) {
      territorio.departamentos.set(deptoId, titleCase(r.seccion_nombre));
    }
    {
      // El nombre del circuito solo viene en 2025 ("1 - CIUDAD OESTE"); en otros años es vacío o el código.
      const nombreCrudo = r.circuito_nombre ?? "";
      const limpio = /[A-Za-z]{2}/.test(nombreCrudo)
        ? nombreCrudo.replace(/^\s*\d+[A-Za-z]?\s*-\s*/, "").trim()
        : "";
      const previo = territorio.circuitos.get(circuitoId);
      if (!previo || (limpio && !previo.nombre)) {
        territorio.circuitos.set(circuitoId, {
          id: circuitoId,
          nombre: limpio ? titleCase(limpio) : (previo?.nombre ?? ""),
          depto: deptoId,
        });
      }
    }

    let mesa = mesas.get(mesaId);
    if (!mesa) {
      mesa = { circuito: circuitoId, electores: num(r.mesa_electores), escrutada: true, local: -1 };
      mesas.set(mesaId, mesa);
    }
    if (r.estado_final === "NO ESCRUTADO") mesa.escrutada = false;

    if (!cargo) continue;
    let c = cargos.get(cargo.id);
    if (!c) {
      c = { partidos: new Map(), votos: new Map() };
      cargos.set(cargo.id, c);
    }
    let v = c.votos.get(mesaId);
    if (!v) {
      v = { blanco: 0, nulo: 0, otros: 0, p: new Map() };
      c.votos.set(mesaId, v);
    }
    const cant = num(r.votos_cantidad);
    switch (r.votos_tipo) {
      case "POSITIVO": {
        const pid = String(r.agrupacion_id);
        if (!c.partidos.has(pid)) c.partidos.set(pid, { id: pid, nombre: r.agrupacion_nombre, total: 0 });
        c.partidos.get(pid).total += cant;
        v.p.set(pid, (v.p.get(pid) ?? 0) + cant);
        break;
      }
      case "BLANCOS":
      case "EN BLANCO":
        v.blanco += cant;
        break;
      case "NULOS":
      case "NULO":
        v.nulo += cant;
        break;
      default: // IMPUGNADO(S), RECURRIDO(S), COMANDO
        v.otros += cant;
    }
  }
  if (!territorioListo) territorioListo = true;

  // Locales de votación (solo 2025): mesa -> local
  let locales = [];
  if (election.locales) {
    const byCode = new Map();
    for await (const r of sanJuanRows(path.join(SRC, election.locales))) {
      const code = r.localvotacion_codigo;
      if (!byCode.has(code)) {
        byCode.set(code, {
          codigo: code,
          nombre: titleCase(r.localvotacion_nombre ?? ""),
          direccion: titleCase(r.localvotacion_direccion ?? ""),
          localidad: titleCase(r.localvotacion_localidad ?? ""),
        });
      }
      const mesa = mesas.get(num(r.mesa_id));
      if (mesa) mesa.local = [...byCode.keys()].indexOf(code);
    }
    locales = [...byCode.values()];
  }

  const mesaIds = [...mesas.keys()].sort((a, b) => a - b);
  const cargosOut = [];
  for (const def of CARGOS) {
    const c = cargos.get(def.id);
    if (!c) continue;
    const partidos = [...c.partidos.values()].sort((a, b) => b.total - a.total);
    cargosOut.push({
      id: def.id,
      label: def.label,
      partidos: partidos.map((p) => ({ id: p.id, nombre: p.nombre, ...partyInfo(p.nombre) })),
      filas: mesaIds.map((id) => {
        const v = c.votos.get(id);
        if (!v) return null;
        return [v.blanco, v.nulo, v.otros, ...partidos.map((p) => v.p.get(p.id) ?? 0)];
      }),
    });
  }

  const out = {
    id: election.id,
    nombre: election.nombre,
    fecha: election.fecha,
    tipo: election.tipo,
    recuento: "Escrutinio provisorio",
    fuente: election.fuente,
    cargos: cargosOut,
    mesas: mesaIds.map((id) => {
      const m = mesas.get(id);
      return [id, m.circuito, m.electores, m.escrutada ? 1 : 0, m.local];
    }),
    locales,
  };
  fs.writeFileSync(path.join(OUT, `e-${election.id}.json`), JSON.stringify(out));
  const electores = out.mesas.reduce((s, m) => s + m[2], 0);
  indice.push({
    id: election.id,
    nombre: election.nombre,
    fecha: election.fecha,
    tipo: election.tipo,
    fuente: election.fuente,
    cargos: cargosOut.map((c) => ({ id: c.id, label: c.label })),
    mesas: out.mesas.length,
    electores,
  });
  console.log(`  mesas ${out.mesas.length} · electores ${electores} · cargos ${cargosOut.map((c) => c.id).join(",")}`);
}

const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const departamentos = [...territorio.departamentos.entries()]
  .sort((a, b) => a[0] - b[0])
  .map(([id, nombre]) => ({ id, nombre, slug: slug(nombre) }));
const circuitos = [...territorio.circuitos.values()].sort(
  (a, b) => parseInt(a.id, 10) - parseInt(b.id, 10) || a.id.localeCompare(b.id),
);

fs.writeFileSync(path.join(OUT, "territorio.json"), JSON.stringify({ departamentos, circuitos }));
fs.writeFileSync(path.join(OUT, "elecciones.json"), JSON.stringify(indice));
console.log(`OK · ${departamentos.length} departamentos · ${circuitos.length} circuitos`);
