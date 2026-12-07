/**
 * Genera src/data/electoral/san-juan/mapa.json: los límites de los 19 departamentos de
 * San Juan como paths SVG listos para dibujar (sin librerías de mapas).
 *
 * Fuente: Instituto Geográfico Nacional (IGN), capa «departamento» del servicio WFS
 * https://wms.ign.gob.ar/geoserver/ows  (código INDEC de provincia 70). Datos abiertos, CC BY 4.0.
 *
 * Uso:
 *   node scripts/electoral/build-mapa-san-juan.mjs                 (descarga la capa)
 *   node scripts/electoral/build-mapa-san-juan.mjs <archivo.geojson>
 *
 * Proyección equirrectangular con la longitud corregida por el coseno de la latitud media;
 * a esta escala (≈ 0,005° por unidad) alcanza para un mapa temático. Los contornos se
 * simplifican con Douglas–Peucker para que el archivo pese pocas decenas de KB.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "src/data/electoral/san-juan/mapa.json");
const WFS =
  "https://wms.ign.gob.ar/geoserver/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=ign:departamento" +
  "&outputFormat=application/json&srsName=EPSG:4326&CQL_FILTER=in1%20LIKE%20%2770%25%27";

const ESCALA = 200; // unidades SVG por grado de latitud
const TOLERANCIA = 0.12; // unidades SVG (≈ 65 m)
/** Departamentos del área metropolitana, para el zoom «Gran San Juan». */
const GRAN_SAN_JUAN = ["capital", "rawson", "rivadavia", "chimbas", "santa-lucia"];

function fail(msg) {
  console.error("✖ " + msg);
  process.exit(1);
}

const slugDe = (nombre) =>
  nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const arg = process.argv[2];
const geo = arg
  ? JSON.parse(fs.readFileSync(arg, "utf8"))
  : await (await fetch(WFS, { headers: { "user-agent": "electoral-data-build/1.0" } })).json();
if (geo.features?.length !== 19) fail(`se esperaban 19 departamentos y hay ${geo.features?.length}`);

// Extensión y latitud media para proyectar.
let lonMin = Infinity, lonMax = -Infinity, latMin = Infinity, latMax = -Infinity;
const anillosDe = (f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat();
for (const f of geo.features) {
  for (const r of anillosDe(f)) {
    for (const [lon, lat] of r) {
      lonMin = Math.min(lonMin, lon); lonMax = Math.max(lonMax, lon);
      latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    }
  }
}
const cosLat = Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
const proy = ([lon, lat]) => [(lon - lonMin) * cosLat * ESCALA, (latMax - lat) * ESCALA];
const W = (lonMax - lonMin) * cosLat * ESCALA;
const H = (latMax - latMin) * ESCALA;

/** Douglas–Peucker iterativo sobre un anillo ya proyectado (primer y último punto iguales). */
function simplificar(pts, tol) {
  const n = pts.length;
  if (n <= 4) return pts;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const pila = [[0, n - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    let dmax = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let d;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > dmax) { dmax = d; idx = i; }
    }
    if (dmax > tol && idx > 0) {
      keep[idx] = 1;
      pila.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const r1 = (v) => Math.round(v * 10) / 10;
const area = (pts) => {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) s += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  return s / 2;
};
const centroide = (pts) => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const k = pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
    a += k; cx += (pts[i][0] + pts[i + 1][0]) * k; cy += (pts[i][1] + pts[i + 1][1]) * k;
  }
  return [cx / (3 * a), cy / (3 * a)];
};

const deptos = [];
for (const f of geo.features) {
  const nombre = f.properties.nam ?? f.properties.fna;
  const slug = slugDe(nombre);
  const anillos = anillosDe(f)
    .map((r) => simplificar(r.map(proy), TOLERANCIA))
    .filter((r) => r.length >= 4);
  // El anillo exterior más grande da el centroide y el área; el resto (islas) se dibuja igual.
  const mayor = anillos.reduce((m, r) => (Math.abs(area(r)) > Math.abs(area(m)) ? r : m));
  const d = anillos.map((r) => "M" + r.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L") + "Z").join("");
  const [cx, cy] = centroide(mayor);
  const xs = anillos.flat().map((p) => p[0]), ys = anillos.flat().map((p) => p[1]);
  deptos.push({
    slug,
    nombre,
    codigo: f.properties.in1,
    d,
    cx: r1(cx),
    cy: r1(cy),
    area: Math.round(Math.abs(area(mayor))),
    bbox: [r1(Math.min(...xs)), r1(Math.min(...ys)), r1(Math.max(...xs)), r1(Math.max(...ys))],
  });
}
deptos.sort((a, b) => a.codigo.localeCompare(b.codigo));

// Encuadre del zoom metropolitano: la caja de esos departamentos con un margen.
const gran = deptos.filter((d) => GRAN_SAN_JUAN.includes(d.slug));
if (gran.length !== GRAN_SAN_JUAN.length) fail("falta algún departamento del Gran San Juan");
const m = 2;
const gx0 = Math.min(...gran.map((d) => d.bbox[0])) - m, gy0 = Math.min(...gran.map((d) => d.bbox[1])) - m;
const gx1 = Math.max(...gran.map((d) => d.bbox[2])) + m, gy1 = Math.max(...gran.map((d) => d.bbox[3])) + m;

const salida = {
  fuente: "Instituto Geográfico Nacional (IGN) · límites departamentales",
  licencia: "CC BY 4.0",
  viewBox: [0, 0, r1(W), r1(H)],
  granSanJuan: { viewBox: [r1(gx0), r1(gy0), r1(gx1 - gx0), r1(gy1 - gy0)], slugs: GRAN_SAN_JUAN },
  departamentos: deptos.map((d) => ({ slug: d.slug, nombre: d.nombre, d: d.d, cx: d.cx, cy: d.cy, area: d.area })),
};
fs.writeFileSync(OUT, JSON.stringify(salida));
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
const pts = deptos.reduce((a, d) => a + (d.d.match(/L/g)?.length ?? 0), 0);
console.log(`✔ ${path.relative(ROOT, OUT)} (${kb} KB) · ${deptos.length} departamentos · ${pts} vértices · viewBox ${r1(W)}×${r1(H)}`);
console.log("Gran San Juan:", JSON.stringify(salida.granSanJuan.viewBox));
