import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Devuelve la ruta solo si apunta a esta misma app. `//sitio.com` y `/\sitio.com`
 * empiezan con `/` pero los navegadores los leen como otro sitio, así que un
 * `next` o `destino` armado a mano serviría para redirigir a un tercero.
 */
export function safeInternalPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  // Tabuladores y saltos de línea los descarta el parser de URL: "/\t/sitio.com" sería "//sitio.com".
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;
  try {
    const base = "http://internal.invalid";
    return new URL(raw, base).origin === base ? raw : null;
  } catch {
    return null;
  }
}

/** Solo perfiles de político en admin: `/admin/politicos/<uuid>` y query de la guía (`paso`, `encuesta`, `nueva`). */
export function safePoliticoProfilePath(raw: string | null | undefined): string | null {
  const path = safeInternalPath(raw);
  if (!path) return null;
  const q = path.indexOf("?");
  const pathname = q === -1 ? path : path.slice(0, q);
  if (!/^\/admin\/politicos\/[0-9a-f-]{36}$/i.test(pathname)) return null;
  if (q === -1) return pathname;

  const params = new URLSearchParams(path.slice(q + 1));
  const allowed = new URLSearchParams();
  const paso = params.get("paso");
  if (paso && /^[1-5]$/.test(paso)) allowed.set("paso", paso);
  const encuesta = params.get("encuesta");
  if (encuesta && /^[0-9a-f-]{36}$/i.test(encuesta)) allowed.set("encuesta", encuesta);
  if (params.get("nueva") === "1") allowed.set("nueva", "1");
  const qs = allowed.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** Extrae el id de político si `raw` es un perfil admin válido. */
export function politicoIdFromReturnPath(raw: string | null | undefined): string | null {
  const path = safePoliticoProfilePath(raw);
  if (!path) return null;
  return path.slice("/admin/politicos/".length).split("?")[0] || null;
}

const numberFmt = new Intl.NumberFormat("es-AR");
const percentFmt = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return numberFmt.format(value);
}

export function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${percentFmt.format(value)}%`;
}

export function formatCurrency(value: number | null | undefined, currency = "ARS") {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${numberFmt.format(value)}`;
  }
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) return "—";
  const min = Math.floor(seconds / 60);
  const sec = Math.round(seconds % 60);
  return min > 0 ? `${min} min ${sec}s` : `${sec}s`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Colores de series para graficos, tomados del tema. */
export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
];
