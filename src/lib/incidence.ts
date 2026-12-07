/** Departamentos de San Juan para zona de incidencia (slugs alineados al padrón electoral). */
export const SAN_JUAN_DEPARTAMENTOS = [
  { slug: "capital", nombre: "Capital" },
  { slug: "santa-lucia", nombre: "Santa Lucía" },
  { slug: "chimbas", nombre: "Chimbas" },
  { slug: "rivadavia", nombre: "Rivadavia" },
  { slug: "zonda", nombre: "Zonda" },
  { slug: "rawson", nombre: "Rawson" },
  { slug: "9-de-julio", nombre: "9 de Julio" },
  { slug: "san-martin", nombre: "San Martín" },
  { slug: "angaco", nombre: "Angaco" },
  { slug: "albardon", nombre: "Albardón" },
  { slug: "ullum", nombre: "Ullum" },
  { slug: "pocito", nombre: "Pocito" },
  { slug: "sarmiento", nombre: "Sarmiento" },
  { slug: "25-de-mayo", nombre: "25 de Mayo" },
  { slug: "caucete", nombre: "Caucete" },
  { slug: "valle-fertil", nombre: "Valle Fértil" },
  { slug: "jachal", nombre: "Jáchal" },
  { slug: "iglesia", nombre: "Iglesia" },
  { slug: "calingasta", nombre: "Calingasta" },
] as const;

export type IncidenceScope = "provincia" | "departamentos";

const SLUGS = new Set(SAN_JUAN_DEPARTAMENTOS.map((d) => d.slug));

export function isIncidenceScope(value: string): value is IncidenceScope {
  return value === "provincia" || value === "departamentos";
}

export function normalizeIncidenceDepartments(raw: string[]): string[] {
  const unique = [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
  return unique.filter((slug) => SLUGS.has(slug as (typeof SAN_JUAN_DEPARTAMENTOS)[number]["slug"]));
}

export function labelIncidence(
  scope: IncidenceScope | null | undefined,
  departments: string[] | null | undefined,
): string | null {
  if (!scope) return null;
  if (scope === "provincia") return "Toda la provincia de San Juan";
  const names = (departments ?? [])
    .map((slug) => SAN_JUAN_DEPARTAMENTOS.find((d) => d.slug === slug)?.nombre ?? slug)
    .filter(Boolean);
  if (!names.length) return "Departamentos (sin selección)";
  return names.join(", ");
}
