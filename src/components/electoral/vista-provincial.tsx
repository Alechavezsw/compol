import { ExternalLink, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { fechaLarga, nro, pct1, pct2 } from "@/lib/electoral/format";
import { mapaProvincial } from "@/lib/electoral/mapa";
import { PROVINCIAL_2023, pctProvincial } from "@/lib/electoral/provincial-2023";
import type { Territorio } from "@/lib/electoral/types";

/**
 * Elección provincial de 2023: se votó con lemas y no hay datos abiertos por mesa,
 * así que se muestran los totales oficiales y el ganador de cada departamento.
 */
export function VistaProvincial({ territorio }: { territorio: Territorio }) {
  const p = PROVINCIAL_2023;
  const lemas = [...p.lemas].sort((a, b) => b.votos - a.votos);
  const max = lemas[0].votos;
  const mapa = mapaProvincial(territorio, p.ganadorPorDepto, {
    cambio: "Unidos por San Juan",
    peronismo: "San Juan por Todos",
    libertario: "Libertarios",
    izquierda: "Izquierda",
    otros: "Otros",
  });
  return (
    <div className="space-y-6">
      <div>
        <h2 className="display text-[26px] leading-tight">San Juan · {p.nombre}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {p.cargo} · {fechaLarga(p.fecha)} · Escrutinio definitivo
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Electores registrados</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(p.electoresRegistrados)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Participación</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {pct2((p.votantes / p.electoresRegistrados) * 100)}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">votaron {nro(p.votantes)} electores</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Blancos y nulos</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {pct1(((p.blancos + p.nulos) / p.votantes) * 100)}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {nro(p.blancos)} en blanco · {nro(p.nulos)} nulos
          </p>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Resultado por lema</CardTitle>
              <CardDescription>Porcentaje sobre votos positivos ({nro(p.positivos)}).</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {lemas.map((l) => (
                <li key={l.nombre}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                      <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ background: ESPACIOS[l.espacio].color }} />
                      <span className="truncate">{l.nombre}</span>
                    </p>
                    <p className="shrink-0 text-sm tabular-nums">
                      <span className="font-semibold">{pct2(pctProvincial(l.votos))}</span>
                      <span className="ml-2 text-[var(--muted)]">{nro(l.votos)}</span>
                    </p>
                  </div>
                  <p className="text-xs text-[var(--muted)]">{l.formula}</p>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(l.votos / max) * 100}%`, background: ESPACIOS[l.espacio].color }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex gap-2 text-xs text-[var(--muted)]">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {p.nota}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ganador por departamento</CardTitle>
              <CardDescription>Orrego ganó en 10 departamentos y San Juan por Todos en 9.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MapaSanJuan
              datos={mapa.datos}
              leyenda={mapa.leyenda}
              ariaLabel="Mapa de San Juan: ganador de la elección a gobernador de 2023 por departamento"
              className="mb-5"
            />
            <ul className="grid gap-2 sm:grid-cols-2">
              {territorio.departamentos.map((d) => {
                const g = p.ganadorPorDepto[d.slug];
                return (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
                    style={g ? { background: `color-mix(in oklab, ${ESPACIOS[g].color} 12%, transparent)` } : undefined}
                  >
                    <span className="font-medium">{d.nombre}</span>
                    {g ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <span aria-hidden className="size-2.5 rounded-full" style={{ background: ESPACIOS[g].color }} />
                        {g === "cambio" ? "Unidos por San Juan" : "San Juan por Todos"}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-[var(--muted)]">
              No hay datos abiertos por mesa de esta elección: solo se dispone del ganador de cada departamento y de los totales.
            </p>
          </CardContent>
        </Card>
      </div>

      <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
        <div>
          <p className="font-semibold text-[var(--foreground)]">Fuentes</p>
          <ul className="mt-1 space-y-1">
            {p.fuentes.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline">
                  {f.label}
                  <ExternalLink className="size-3" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
