import { test } from "node:test";
import assert from "node:assert/strict";
import { placeCases, scatterAround, zoneCoordinate } from "../src/lib/zone-geo";

test("reconoce departamentos sin importar tildes ni mayúsculas", () => {
  assert.deepEqual(zoneCoordinate("Capital"), zoneCoordinate("capital"));
  assert.ok(zoneCoordinate("Santa Lucía"));
  assert.ok(zoneCoordinate("SANTA LUCIA"));
  assert.ok(zoneCoordinate("Barrio Mitre"));
  assert.equal(zoneCoordinate("Zona inventada"), null);
  assert.equal(zoneCoordinate(null), null);
});

test("el punto aproximado es estable y queda cerca del centro de la zona", () => {
  const center: [number, number] = [-31.5375, -68.5364];
  const a = scatterAround(center, "caso-1", 3);
  assert.deepEqual(a, scatterAround(center, "caso-1", 3));
  for (let slot = 0; slot < 200; slot++) {
    const [lat, lng] = scatterAround(center, `c${slot}`, slot);
    assert.ok(Math.abs(lat - center[0]) < 0.012 && Math.abs(lng - center[1]) < 0.014);
  }
});

test("todos los casos con GPS o zona conocida entran al mapa", () => {
  const { placed, unplaced } = placeCases([
    { id: "1", latitude: -31.5, longitude: -68.5, zone: "Capital" },
    { id: "2", latitude: null, longitude: null, zone: "Capital" },
    { id: "3", latitude: null, longitude: null, zone: "Chimbas" },
    { id: "4", latitude: null, longitude: null, zone: null },
  ]);
  assert.equal(placed.length, 3);
  assert.equal(unplaced, 1);
  assert.deepEqual(placed.map((p) => p.approx), [false, true, true]);
  assert.deepEqual(placed[0].point, [-31.5, -68.5]);
});
