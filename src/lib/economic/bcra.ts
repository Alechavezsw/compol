import "server-only";
import { unstable_cache } from "next/cache";
import { addDays, todayKey } from "@/lib/stats";

const BCRA_BASE = "https://api.bcra.gob.ar";
const TIMEOUT_MS = 2_500;
const REVALIDATE = 60 * 60; // 1 hora: el BCRA publica una vez al día hábil

/** Cotizaciones que le importan a un tablero político. */
const FOCUS_FX = ["USD", "EUR", "BRL", "UYU"] as const;

/** Variables monetarias v4 (Principales) para el snapshot. */
const MONETARY_IDS = [
  { id: 1, short: "Reservas" },
  { id: 5, short: "TC mayorista" },
  { id: 4, short: "TC minorista" },
  { id: 7, short: "BADLAR" },
  { id: 27, short: "Inflación mensual" },
  { id: 28, short: "Inflación interanual" },
  { id: 29, short: "REM 12 meses" },
] as const;

export type BcraQuote = {
  code: string;
  label: string;
  rate: number;
};

export type BcraSeriesPoint = {
  date: string;
  name: string;
  value: number;
};

export type BcraMonetary = {
  id: number;
  short: string;
  label: string;
  unit: string;
  date: string | null;
  value: number | null;
};

export type BcraSnapshot = {
  asOf: string | null;
  quotes: BcraQuote[];
  usdSeries: BcraSeriesPoint[];
  monetary: BcraMonetary[];
  deltaUsd: number | null;
  sourceUrl: string;
};

type CotizacionDetalle = {
  codigoMoneda?: string | null;
  descripcion?: string | null;
  tipoCotizacion?: number | null;
};

type CotizacionesFecha = {
  fecha?: string | null;
  detalle?: CotizacionDetalle[] | null;
};

type MonetariaRow = {
  idVariable?: number;
  descripcion?: string | null;
  unidadExpresion?: string | null;
  ultFechaInformada?: string | null;
  ultValorInformado?: number | null;
};

function dayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00-03:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short" }).format(d);
}

async function bcraFetch<T>(path: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BCRA_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: "application/json", "Accept-Language": "es-AR" },
      next: { revalidate: REVALIDATE },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function pickQuotes(detail: CotizacionDetalle[]): BcraQuote[] {
  const wanted = new Set<string>(FOCUS_FX);
  const out: BcraQuote[] = [];
  for (const row of detail) {
    const code = (row.codigoMoneda ?? "").toUpperCase();
    if (!wanted.has(code)) continue;
    const rate = Number(row.tipoCotizacion);
    if (!Number.isFinite(rate) || rate <= 0) continue;
    out.push({
      code,
      label: (row.descripcion ?? code).trim() || code,
      rate,
    });
  }
  return FOCUS_FX.map((c) => out.find((q) => q.code === c)).filter(Boolean) as BcraQuote[];
}

async function fetchBcraSnapshot(): Promise<BcraSnapshot | null> {
  const today = todayKey();
  const from = addDays(today, -45);

  const [latest, usdHist, monetaryList] = await Promise.all([
    bcraFetch<{ status?: number; results?: CotizacionesFecha | null }>(
      "/estadisticascambiarias/v1.0/Cotizaciones",
    ),
    bcraFetch<{ status?: number; results?: CotizacionesFecha[] | null }>(
      `/estadisticascambiarias/v1.0/Cotizaciones/USD?fechaDesde=${from}&fechaHasta=${today}&limit=60`,
    ),
    bcraFetch<{ status?: number; results?: MonetariaRow[] | null }>(
      "/estadisticas/v4.0/Monetarias?Categoria=Principales&Limit=80",
    ),
  ]);

  const quotes = pickQuotes(latest?.results?.detalle ?? []);
  const asOf = latest?.results?.fecha ?? null;

  const usdSeries = (usdHist?.results ?? [])
    .map((row) => {
      const date = row.fecha ?? "";
      const rate = Number(row.detalle?.[0]?.tipoCotizacion);
      if (!date || !Number.isFinite(rate) || rate <= 0) return null;
      return { date, name: dayLabel(date), value: rate };
    })
    .filter(Boolean)
    .reverse() as BcraSeriesPoint[];

  const byId = new Map((monetaryList?.results ?? []).map((r) => [r.idVariable, r]));
  const monetary: BcraMonetary[] = MONETARY_IDS.map((meta) => {
    const row = byId.get(meta.id);
    return {
      id: meta.id,
      short: meta.short,
      label: (row?.descripcion ?? meta.short).trim(),
      unit: (row?.unidadExpresion ?? "").trim(),
      date: row?.ultFechaInformada ?? null,
      value:
        row?.ultValorInformado === null || row?.ultValorInformado === undefined
          ? null
          : Number(row.ultValorInformado),
    };
  }).filter((m) => m.value !== null && Number.isFinite(m.value));

  if (!quotes.length && !monetary.length && !usdSeries.length) return null;

  const last = usdSeries.at(-1)?.value ?? quotes.find((q) => q.code === "USD")?.rate ?? null;
  const prev = usdSeries.length >= 2 ? usdSeries.at(-2)?.value ?? null : null;
  const deltaUsd =
    last !== null && prev !== null && prev !== 0 ? ((last - prev) / prev) * 100 : null;

  return {
    asOf,
    quotes,
    usdSeries,
    monetary,
    deltaUsd,
    sourceUrl: "https://www.bcra.gob.ar/apis-banco-central/",
  };
}

/**
 * Snapshot BCRA cacheado 1 h: cotizaciones + monetarias. Si la API cae, null.
 */
export const loadBcraSnapshot = unstable_cache(fetchBcraSnapshot, ["bcra-snapshot-v1"], {
  revalidate: REVALIDATE,
});
