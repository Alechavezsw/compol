import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Landmark } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { TrendArea } from "@/components/charts/charts";
import { loadBcraSnapshot, type BcraSnapshot } from "@/lib/economic/bcra";
import { formatDate, formatNumber, formatPercent } from "@/lib/utils";

function formatFx(rate: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: rate >= 100 ? 0 : 2,
  }).format(rate);
}

function formatMonetary(value: number, unit: string) {
  if (/porcentaje/i.test(unit)) return formatPercent(value);
  if (/millones de USD/i.test(unit)) return `${formatNumber(value)} M USD`;
  if (/millones de ARS/i.test(unit)) return `${formatNumber(value)} M$`;
  if (/pesos argentinos por dólar/i.test(unit)) return formatFx(value);
  return formatNumber(value);
}

function Delta({ value }: { value: number | null }) {
  if (value === null || Math.abs(value) < 0.005) {
    return <span className="text-[var(--muted)]">Sin cambio vs. jornada previa</span>;
  }
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)]">
      <Icon className="size-3.5" />
      {formatPercent(Math.abs(value))} {up ? "arriba" : "abajo"} vs. jornada previa
    </span>
  );
}

export function BcraSnapshotView({
  data,
  compact = false,
}: {
  data: BcraSnapshot;
  compact?: boolean;
}) {
  const usd = data.quotes.find((q) => q.code === "USD");
  const others = data.quotes.filter((q) => q.code !== "USD");
  const highlight = data.monetary.slice(0, compact ? 3 : 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--muted)] uppercase">
            BCRA · datos oficiales
          </p>
          <h2 className="display mt-1 text-3xl text-[var(--foreground)]">
            {compact ? "Cotizaciones y macro" : "Estadísticas del BCRA"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Tipo de cambio y variables monetarias publicadas por el Banco Central
            {data.asOf ? ` · al ${formatDate(data.asOf)}` : ""}.
          </p>
        </div>
        <a
          href={data.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-medium text-[var(--primary)] hover:underline"
        >
          Fuente BCRA
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {usd ? (
          <StatCard
            label="Dólar oficial (BCRA)"
            value={formatFx(usd.rate)}
            hint={<Delta value={data.deltaUsd} />}
            icon={<Landmark className="size-4" />}
            tone="primary"
          />
        ) : null}
        {others.map((q) => (
          <StatCard
            key={q.code}
            label={q.code === "EUR" ? "Euro" : q.code === "BRL" ? "Real" : q.code === "UYU" ? "Peso uruguayo" : q.label}
            value={formatFx(q.rate)}
            hint={q.label}
            tone="accent"
          />
        ))}
        {highlight.map((m) => (
          <StatCard
            key={m.id}
            label={m.short}
            value={formatMonetary(m.value ?? 0, m.unit)}
            hint={m.date ? `Al ${formatDate(m.date)}` : m.unit}
            tone={/inflaci/i.test(m.short) ? "warning" : "success"}
          />
        ))}
      </div>

      {!compact && data.usdSeries.length > 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Evolución del dólar oficial</CardTitle>
            <p className="text-xs text-[var(--muted)]">Últimas jornadas · cotización BCRA</p>
          </CardHeader>
          <CardContent className="pt-2">
            <TrendArea data={data.usdSeries.map((p) => ({ name: p.name, value: p.value }))} height={220} />
          </CardContent>
        </Card>
      ) : null}

      {compact ? (
        <p className="text-sm text-[var(--muted)]">
          <Link href="/cliente/economia" className="font-medium text-[var(--primary)] hover:underline">
            Ver panel económico completo
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export async function BcraSnapshotSection({ compact = false }: { compact?: boolean }) {
  const data = await loadBcraSnapshot();
  if (!data) {
    // En el resumen el BCRA es contexto: si no responde, no ocupa lugar con un error.
    if (compact) return null;
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
        No se pudo cargar el BCRA en este momento. Reintentá en unos minutos.
      </div>
    );
  }
  return <BcraSnapshotView data={data} compact={compact} />;
}
