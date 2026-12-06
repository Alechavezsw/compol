import { ProgressRing } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import type { Resumen } from "@/lib/electoral/agg";
import { nro, pct1, pct2 } from "@/lib/electoral/format";

/** Cuatro indicadores del alcance elegido: mesas escrutadas, padrón, participación y votos no positivos. */
export function ResumenKpis({ resumen, alcance }: { resumen: Resumen; alcance: string }) {
  const escrutadas = resumen.mesas > 0 ? (resumen.mesasEscrutadas / resumen.mesas) * 100 : 0;
  const noPositivos = resumen.blancos + resumen.nulos + resumen.otros;
  return (
    <section aria-label={`Indicadores de ${alcance}`} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="flex items-center gap-4 p-5">
        <ProgressRing value={escrutadas} size={84} stroke={9} tone={escrutadas >= 99.5 ? "success" : "primary"}>
          <span className="text-sm font-bold tabular-nums">{Math.floor(escrutadas)}%</span>
        </ProgressRing>
        <div>
          <p className="text-[13px] font-medium text-[var(--muted)]">Mesas escrutadas</p>
          <p className="display mt-1 text-[26px] leading-none tabular-nums">{nro(resumen.mesasEscrutadas)}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">de {nro(resumen.mesas)} mesas</p>
        </div>
      </Card>
      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Padrón electoral</p>
        <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(resumen.electores)}</p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          electores en {nro(resumen.mesas)} mesas
          {resumen.mesas > 0 ? ` · ${nro(Math.round(resumen.electores / resumen.mesas))} por mesa` : ""}
        </p>
      </Card>
      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Participación</p>
        <p className="display mt-3 text-[30px] leading-none tabular-nums">{pct2(resumen.participacion)}</p>
        <p className="mt-2 text-xs text-[var(--muted)]">votaron {nro(resumen.votantes)} electores</p>
      </Card>
      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Blancos y nulos</p>
        <p className="display mt-3 text-[30px] leading-none tabular-nums">
          {pct1(resumen.votantes > 0 ? ((resumen.blancos + resumen.nulos) / resumen.votantes) * 100 : null)}
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {nro(resumen.blancos)} en blanco · {nro(resumen.nulos)} nulos
          {noPositivos - resumen.blancos - resumen.nulos > 0 ? ` · ${nro(resumen.otros)} otros` : ""}
        </p>
      </Card>
    </section>
  );
}
