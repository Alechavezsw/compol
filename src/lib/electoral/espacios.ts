import type { EspacioKey } from "./types";

/**
 * Los frentes cambian de nombre entre elecciones (Frente de Todos → Unión por la
 * Patria → Fuerza San Juan). Para ver la evolución se agrupan en "espacios".
 * Es una clasificación orientativa propia, no un dato oficial.
 */
export const ESPACIOS: Record<EspacioKey, { label: string; color: string; detalle: string }> = {
  peronismo: {
    label: "Peronismo",
    color: "#1b9ad6",
    detalle: "Frente de Todos (2021), Unión por la Patria (2023), Fuerza San Juan (2025)",
  },
  cambio: {
    label: "Juntos / Orreguismo",
    color: "#e0a800",
    detalle: "Juntos por el Cambio (2021 y 2023), Por San Juan (2025)",
  },
  libertario: {
    label: "La Libertad Avanza",
    color: "#7c3aed",
    detalle: "La Libertad Avanza (2023 y 2025)",
  },
  izquierda: {
    label: "Izquierda",
    color: "#dc2626",
    detalle: "Frente de Izquierda y de Trabajadores – Unidad",
  },
  otros: {
    label: "Otros",
    color: "#64748b",
    detalle: "Consenso Ischigualasto, Hacemos, Cruzada Renovadora y demás fuerzas",
  },
};

export const ESPACIO_ORDEN: EspacioKey[] = ["peronismo", "cambio", "libertario", "izquierda", "otros"];
