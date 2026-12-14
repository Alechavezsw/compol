import { foldZone } from "@/lib/san-juan-zones";

/**
 * Centro aproximado de departamentos, localidades y barrios de San Juan. Se usa
 * cuando una zona tiene casos pero ninguno trae GPS (por ejemplo, el encuestador
 * no dio permiso de ubicación): así la zona igual aparece en el mapa.
 */
const ZONE_GEO: Record<string, [number, number]> = {
  capital: [-31.5375, -68.5364],
  centro: [-31.5375, -68.5364],
  "san juan": [-31.5375, -68.5364],
  rawson: [-31.5776, -68.5363],
  "villa krause": [-31.5826, -68.5372],
  rivadavia: [-31.5335, -68.5905],
  chimbas: [-31.4925, -68.5293],
  "santa lucia": [-31.5404, -68.4955],
  pocito: [-31.6758, -68.5794],
  "9 de julio": [-31.6698, -68.3906],
  "nueve de julio": [-31.6698, -68.3906],
  albardon: [-31.4366, -68.5257],
  angaco: [-31.4247, -68.4089],
  "san martin": [-31.5136, -68.3484],
  caucete: [-31.6516, -68.2817],
  "25 de mayo": [-31.7743, -68.3307],
  "veinticinco de mayo": [-31.7743, -68.3307],
  sarmiento: [-31.9867, -68.4258],
  ullum: [-31.4723, -68.6623],
  zonda: [-31.5494, -68.7333],
  jachal: [-30.2427, -68.7464],
  iglesia: [-30.4128, -69.2097],
  calingasta: [-31.3311, -69.4239],
  "valle fertil": [-30.6346, -67.4685],
  trinidad: [-31.5547, -68.5268],
  concepcion: [-31.5221, -68.5196],
  desamparados: [-31.5297, -68.5641],
  marquesado: [-31.5265, -68.6283],
  "la bebida": [-31.5524, -68.6194],
  "medano de oro": [-31.6213, -68.4927],
  "villa barboza": [-31.5684, -68.5187],
  "el mogote": [-31.5168, -68.6074],
  "villa el salvador": [-31.4808, -68.5469],
  "villa del carmen": [-31.5462, -68.5097],
  "villa obrera": [-31.4864, -68.5407],
  "villa san martin": [-31.5107, -68.5004],
  "las piedritas": [-31.4733, -68.5186],
  "el bosque": [-31.5497, -68.5596],
  "barrio mitre": [-31.5268, -68.5549],
  "barrio independencia": [-31.5591, -68.5469],
  "barrio jardin": [-31.5243, -68.5279],
  "barrio rawson": [-31.5655, -68.5253],
  "barrio municipal": [-31.5444, -68.5545],
  "barrio parque de mayo": [-31.5309, -68.5446],
  "barrio universitario": [-31.5163, -68.5732],
  "barrio graffigna": [-31.4908, -68.5517],
  "comandante cabot": [-31.5022, -68.5732],
};

/** Coordenada conocida para el nombre de una zona, o null si no está en el nomenclador. */
export function zoneCoordinate(name: string | null | undefined): [number, number] | null {
  if (!name) return null;
  const key = foldZone(name).replace(/^(dpto\.?|departamento|barrio|b°|bº)\s+/, "").replace(/\s+/g, " ");
  return ZONE_GEO[key] ?? ZONE_GEO[`barrio ${key}`] ?? null;
}

/**
 * Lugar en el mapa para un caso sin GPS: alrededor del centro de su zona, en una
 * espiral estable (el mismo caso cae siempre en el mismo lugar), a menos de ~1 km.
 */
export function scatterAround(center: [number, number], seed: string, slot: number): [number, number] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const jitter = ((hash >>> 0) % 1000) / 1000;
  const angle = slot * 2.39996 + jitter * 0.6;
  const km = 0.12 + 0.11 * Math.sqrt(slot + jitter);
  const lat = center[0] + (Math.cos(angle) * Math.min(km, 1.2)) / 111.32;
  const lng = center[1] + (Math.sin(angle) * Math.min(km, 1.2)) / (111.32 * Math.cos((center[0] * Math.PI) / 180));
  return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
}

type Locatable = { id: string; latitude: number | null; longitude: number | null; zone: string | null };

/**
 * Ubica cada caso en el mapa: con su GPS si lo tiene; si no, alrededor del
 * centro de su zona (marcado como aproximado). Los que no tienen ni GPS ni una
 * zona conocida se cuentan aparte, para decirlo en pantalla.
 */
export function placeCases<T extends Locatable>(rows: T[]) {
  const slots = new Map<string, number>();
  const placed: { row: T; point: [number, number]; approx: boolean }[] = [];
  let unplaced = 0;
  for (const row of rows) {
    if (row.latitude !== null && row.longitude !== null) {
      placed.push({ row, point: [row.latitude, row.longitude], approx: false });
      continue;
    }
    const center = zoneCoordinate(row.zone);
    if (!center || !row.zone) {
      unplaced += 1;
      continue;
    }
    const key = foldZone(row.zone);
    const slot = slots.get(key) ?? 0;
    slots.set(key, slot + 1);
    placed.push({ row, point: scatterAround(center, row.id, slot), approx: true });
  }
  return { placed, unplaced };
}
