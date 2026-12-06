/**
 * Genera src/data/electoral/san-juan/municipales-2023.json a partir del
 * "Resultados del Escrutinio Final" de las elecciones del 14 de mayo de 2023
 * en San Juan (Tribunal Electoral de la provincia), publicado por Diario de Cuyo
 * como documento embebido:
 *   https://www.scribd.com/document/646631250/Escrutinio-definitivo
 *
 * El documento trae, para cada uno de los 19 departamentos, tres categorías
 * (diputado departamental, intendente y concejales) con los votos por
 * agrupación, subagrupación y lista; y para la provincia, los diputados
 * proporcionales.
 *
 * Uso:
 *   node scripts/electoral/build-municipales-2023.mjs            (descarga el documento)
 *   node scripts/electoral/build-municipales-2023.mjs <carpeta>  (usa p1.txt … p41.txt ya descargados)
 *
 * El script valida cada suma (subagrupaciones = agrupación, listas = subagrupación,
 * positivos + blancos + nulos = votos totales) y falla si algo no cierra.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "src/data/electoral/san-juan/municipales-2023.json");
const DOC_URL = "https://www.scribd.com/document/646631250/Escrutinio-definitivo";
const UA = "Mozilla/5.0 (compatible; electoral-data-build/1.0)";

const DEPTOS = {
  "CAUCETE": "caucete",
  "JACHAL": "jachal",
  "SANTA LUCIA": "santa-lucia",
  "VALLE FERTIL": "valle-fertil",
  "ZONDA": "zonda",
  "POCITO": "pocito",
  "CAPITAL": "capital",
  "ULLUM": "ullum",
  "SAN MARTIN": "san-martin",
  "SARMIENTO": "sarmiento",
  "CHIMBAS": "chimbas",
  "IGLESIA": "iglesia",
  "ALBARDON": "albardon",
  "RIVADAVIA": "rivadavia",
  "RAWSON": "rawson",
  "9 DE JULIO": "9-de-julio",
  "ANGACO": "angaco",
  "CALINGASTA": "calingasta",
  "25 DE MAYO": "25-de-mayo",
};

const CARGOS = {
  "DIPUTADA/O DEPARTAMENTAL": "diputado",
  "INTENDENTE": "intendente",
  "CONCEJALES": "concejales",
  "DIPUTADAS/OS PROPORCIONALES": "proporcionales",
};

/** Nombres de presentación (el documento viene en mayúsculas y abreviado). */
const AGRUPACIONES = {
  "FRENTE DE IZQUIERDA Y DE TRAB.": { nombre: "Frente de Izquierda y de Trabajadores – Unidad", corto: "FIT-U", espacio: "izquierda" },
  "DESARROLLO Y LIBERTAD": { nombre: "Desarrollo y Libertad", corto: "Desarrollo y Libertad", espacio: "libertario" },
  "SAN JUAN POR TODOS": { nombre: "San Juan por Todos", corto: "San Juan por Todos", espacio: "peronismo" },
  "UNIDOS POR SAN JUAN": { nombre: "Unidos por San Juan", corto: "Unidos por San Juan", espacio: "cambio" },
};
const SUBS = {
  "FRENTE DE IZQUIERDA Y DE TRAB.": "FIT-U",
  "DESARROLLO Y UNIDAD": "Desarrollo y Unidad",
  "RUGIDO DE LA LIBERTAD": "Rugido de la Libertad",
  "LIBERTARIOS": "Libertarios",
  "SAN JUAN VUELVE": "San Juan Vuelve",
  "VAMOS SAN JUAN": "Vamos San Juan",
  "CAMBIA SAN JUAN": "Cambia San Juan",
  "EVOLUCION LIBERAL": "Evolución Liberal",
  "JUNTOS": "Juntos",
  "SAN JUAN AL FUTURO": "San Juan al Futuro",
};

function fail(msg) {
  console.error("✖ " + msg);
  process.exit(1);
}

// ---------------------------------------------------------------- obtención
async function obtenerPaginas(dir) {
  const paginas = [];
  if (dir) {
    for (let n = 1; n <= 41; n++) {
      const f = path.join(dir, `p${n}.txt`);
      if (!fs.existsSync(f)) fail(`falta ${f}`);
      paginas.push(fs.readFileSync(f, "utf8"));
    }
    return paginas;
  }
  const doc = await (await fetch(DOC_URL, { headers: { "user-agent": UA } })).text();
  const urls = [...new Set(doc.match(/https:\/\/html\.scribdassets\.com\/[a-z0-9]+\/pages\/\d+-[a-f0-9]+\.jsonp/g) ?? [])];
  urls.sort((a, b) => Number(a.match(/pages\/(\d+)-/)[1]) - Number(b.match(/pages\/(\d+)-/)[1]));
  if (urls.length !== 41) fail(`se esperaban 41 páginas y hay ${urls.length}`);
  for (const u of urls) {
    const buf = Buffer.from(await (await fetch(u, { headers: { "user-agent": UA } })).arrayBuffer());
    paginas.push((buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString("utf8"));
  }
  return paginas;
}

// ------------------------------------------------------------------ lectura
/** Devuelve los textos de una página como filas: [{x, tokens[]}] agrupadas por altura. */
function filasDePagina(raw) {
  const m = raw.match(/page\d+_callback\((\[[\s\S]*\])\)\s*;?\s*$/);
  if (!m) fail("formato de página inesperado");
  const html = JSON.parse(m[1])[0];
  const items = html
    .split(/<span class=a /)
    .slice(1)
    .map((p) => {
      const pos = p.match(/left:(-?\d+)px;top:(-?\d+)px/);
      if (!pos) return null;
      const texto = p
        .replace(/^[^>]*>/, "")
        .replace(/<span class=w[^>]*><\/span>/g, "¦")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/\s+/g, " ")
        .trim();
      if (!texto) return null;
      const tokens = texto
        .split(/¦|(?<=\d)(?=[A-ZÑÁÉÍÓÚ])/)
        .map((t) => t.trim())
        .filter(Boolean);
      return { x: Number(pos[1]), y: Number(pos[2]), tokens };
    })
    .filter(Boolean)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const filas = [];
  for (const it of items) {
    const f = filas.find((r) => Math.abs(r.y - it.y) <= 6);
    if (f) f.items.push(it);
    else filas.push({ y: it.y, items: [it] });
  }
  filas.forEach((f) => f.items.sort((a, b) => a.x - b.x));
  return filas.sort((a, b) => a.y - b.y);
}

/** El documento corta algunos nombres largos en la celda («FRENTE DE IZQUI»): se resuelven por prefijo único. */
function canon(n) {
  if (AGRUPACIONES[n] || SUBS[n]) return n;
  if (n.length < 6) return n;
  const claves = [...new Set([...Object.keys(AGRUPACIONES), ...Object.keys(SUBS)])].filter((k) => k.startsWith(n));
  return claves.length === 1 ? claves[0] : n;
}

/**
 * Columna de una celda: 0 agrupación, 1 subagrupación, 2 lista. Las páginas del documento
 * están a distinta escala, así que no se usan las coordenadas sino el nombre.
 */
function columnaDe(nombre, agr) {
  if (AGRUPACIONES[nombre]) {
    // «Frente de Izquierda…» es a la vez agrupación y su única subagrupación.
    return agr && agr.id === nombre && agr.subs.length === 0 && nombre === "FRENTE DE IZQUIERDA Y DE TRAB." ? 1 : 0;
  }
  return SUBS[nombre] ? 1 : 2;
}

function titulo(s) {
  return s
    .toLowerCase()
    .replace(/(^|[\s(\-.])([a-zñáéíóú])/g, (_, a, b) => a + b.toUpperCase());
}

function parsear(paginas) {
  /** @type {Record<string, any>} */
  const deptos = {};
  let provincia = null;
  let depto = null;
  let cargoId = null;
  let cargo = null;
  let agr = null;
  let sub = null;

  const abrirCargo = () => {
    cargo = { agrupaciones: [], blancos: null, nulos: null, totales: null, asistencia: null };
    if (cargoId === "proporcionales") provincia = cargo;
    else deptos[depto][cargoId] = cargo;
    agr = null;
    sub = null;
  };

  for (const raw of paginas) {
    for (const fila of filasDePagina(raw)) {
      // Los títulos ("CAPITAL", "DIPUTADA/O DEPARTAMENTAL") llevan los espacios como separadores.
      const unico = fila.items.length === 1 ? fila.items[0].tokens.join(" ") : null;
      if (unico && DEPTOS[unico]) {
        depto = DEPTOS[unico];
        deptos[depto] ??= {};
        cargoId = null;
        continue;
      }
      if (unico && CARGOS[unico]) {
        cargoId = CARGOS[unico];
        if (cargoId !== "proporcionales" && !depto) fail("categoría sin departamento: " + unico);
        abrirCargo();
        continue;
      }
      const lineaTxt = fila.items.map((i) => i.tokens.join(" ")).join(" ");
      if (/^AGRUPACION VOTOS/.test(lineaTxt)) continue;
      if (!cargo) continue;

      let m;
      if ((m = lineaTxt.match(/^VOTOS (NULOS|BLANCOS|TOTALES)\D*?(\d+)/))) {
        cargo[{ NULOS: "nulos", BLANCOS: "blancos", TOTALES: "totales" }[m[1]]] = Number(m[2]);
        continue;
      }
      if ((m = lineaTxt.match(/^ASISTENCIA\D*?([\d.]+)%/))) {
        cargo.asistencia = Number(m[1]);
        continue;
      }

      // Cada fila trae hasta tres pares «nombre, votos» (agrupación, subagrupación, lista).
      // Un par puede venir partido entre dos celdas, así que se recorren los tokens en orden.
      let col = 0;
      let pendiente = null;
      for (const it of fila.items) {
        let inicioItem = true;
        for (const t of it.tokens) {
          if (pendiente === null) {
            if (/^\d+$/.test(t)) fail(`votos sin nombre en "${lineaTxt}"`);
            const nombreCanon = canon(t);
            if (inicioItem) col = columnaDe(nombreCanon, agr);
            inicioItem = false;
            pendiente = nombreCanon;
            continue;
          }
          inicioItem = false;
          if (!/^\d+$/.test(t)) fail(`dos nombres seguidos en "${lineaTxt}"`);
          const nombre = pendiente;
          const votos = Number(t);
          pendiente = null;
          if (col === 0) {
            agr = { id: nombre, votos, subs: [] };
            cargo.agrupaciones.push(agr);
            sub = null;
          } else if (col === 1) {
            if (!agr) fail("subagrupación sin agrupación: " + lineaTxt);
            sub = { id: nombre, votos, listas: [] };
            agr.subs.push(sub);
          } else {
            if (!sub) fail("lista sin subagrupación: " + lineaTxt);
            const l = nombre.match(/^(.*?) - LISTA (\d+)$/);
            sub.listas.push(l ? { candidato: l[1], lista: Number(l[2]), votos } : { candidato: nombre, votos });
          }
          col++;
        }
      }
      if (pendiente !== null) fail(`nombre sin votos en "${lineaTxt}"`);
    }
  }
  return { provincia, deptos };
}

// -------------------------------------------------------------- validaciones
function validar(cargo, etiqueta) {
  const suma = (xs) => xs.reduce((a, b) => a + b, 0);
  // La asistencia solo figura en algunas páginas del documento: es opcional.
  for (const k of ["blancos", "nulos", "totales"]) {
    if (cargo[k] === null) fail(`${etiqueta}: falta ${k}`);
  }
  for (const a of cargo.agrupaciones) {
    if (suma(a.subs.map((s) => s.votos)) !== a.votos) fail(`${etiqueta}: subagrupaciones de ${a.id} no suman ${a.votos}`);
    for (const s of a.subs) {
      if (suma(s.listas.map((l) => l.votos)) !== s.votos) fail(`${etiqueta}: listas de ${s.id} no suman ${s.votos}`);
    }
  }
  const positivos = suma(cargo.agrupaciones.map((a) => a.votos));
  if (positivos + cargo.blancos + cargo.nulos !== cargo.totales) {
    fail(`${etiqueta}: ${positivos} + ${cargo.blancos} + ${cargo.nulos} ≠ ${cargo.totales}`);
  }
}

// ----------------------------------------------------------------- salida
function limpiar(cargo) {
  const ag = cargo.agrupaciones.map((a) => {
    const meta = AGRUPACIONES[a.id];
    if (!meta) fail("agrupación desconocida: " + a.id);
    return {
      nombre: meta.nombre,
      corto: meta.corto,
      espacio: meta.espacio,
      votos: a.votos,
      subs: a.subs.map((s) => ({
        nombre: SUBS[s.id] ?? fail("subagrupación desconocida: " + s.id),
        votos: s.votos,
        listas: s.listas.map((l) => ({
          candidato: titulo(l.candidato),
          ...(l.lista ? { lista: l.lista } : {}),
          votos: l.votos,
        })),
      })),
    };
  });
  return { agrupaciones: ag, blancos: cargo.blancos, nulos: cargo.nulos, totales: cargo.totales, asistencia: cargo.asistencia };
}

const dir = process.argv[2];
const paginas = await obtenerPaginas(dir);
const { provincia, deptos } = parsear(paginas);

const slugs = Object.values(DEPTOS);
if (!provincia) fail("no se encontraron los diputados proporcionales");
validar(provincia, "provincia · proporcionales");
for (const s of slugs) {
  const d = deptos[s];
  if (!d) fail("falta el departamento " + s);
  for (const c of ["diputado", "intendente", "concejales"]) {
    if (!d[c]) fail(`falta ${c} en ${s}`);
    validar(d[c], `${s} · ${c}`);
  }
}
// Los diputados departamentales de los 19 departamentos suman los proporcionales.
// Cada elector emite un voto por categoría: la cantidad de votantes tiene que ser la misma
// en todas (los diputados proporcionales y los departamentales son votos distintos, así que
// sus reparto por agrupación no tiene por qué coincidir). El documento trae una diferencia
// propia de 4 votos entre el total provincial y la suma de los departamentos.
const sumaTotales = (cat) => slugs.reduce((a, s) => a + deptos[s][cat].totales, 0);
const votantes = { diputado: sumaTotales("diputado"), intendente: sumaTotales("intendente"), concejales: sumaTotales("concejales"), provincia: provincia.totales };
console.log("votantes por categoría:", JSON.stringify(votantes));
const dif = Math.max(...Object.values(votantes)) - Math.min(...Object.values(votantes));
if (dif > 20) fail(`las categorías difieren en ${dif} votantes`);

const salida = {
  id: "2023-municipales",
  nombre: "Municipales 2023",
  fecha: "2023-05-14",
  fuente: DOC_URL,
  fuenteNombre: "Escrutinio final del Tribunal Electoral de San Juan, publicado por Diario de Cuyo",
  provincia: limpiar(provincia),
  departamentos: Object.fromEntries(
    slugs.map((s) => [s, { diputado: limpiar(deptos[s].diputado), intendente: limpiar(deptos[s].intendente), concejales: limpiar(deptos[s].concejales) }]),
  ),
};
fs.writeFileSync(OUT, JSON.stringify(salida));
console.log(`✔ ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB) · 19 departamentos · ${provincia.totales.toLocaleString("es-AR")} votos totales`);
