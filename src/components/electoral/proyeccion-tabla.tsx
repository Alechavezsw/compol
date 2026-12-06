import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Td, Th } from "@/components/ui/misc";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { pct1, puntos } from "@/lib/electoral/format";
import { ESPACIOS_PROY, type CalibracionEncuestas, type Proyeccion } from "@/lib/electoral/proyeccion";
import type { EspacioKey } from "@/lib/electoral/types";
import { cn } from "@/lib/utils";

const BASE = "/cliente/electoral";

function Etiqueta({ espacio }: { espacio: EspacioKey }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: ESPACIOS[espacio].color }} />
      {ESPACIOS[espacio].label}
    </span>
  );
}

const control = (c: EspacioKey | null) => (c ? ESPACIOS[c].label : "Sin mayoría");

/** Una fila por departamento, de los más disputados a los más definidos. */
export function TablaProyeccion({ p }: { p: Proyeccion }) {
  const filas = [...p.deptos].sort((a, b) => a.probLider - b.probLider || a.nombre.localeCompare(b.nombre, "es"));
  return (
    <TableWrap>
      <table className="w-full min-w-[920px] border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)]">
            <Th>Departamento</Th>
            <Th>Favorito</Th>
            <Th className="text-right">Prob.</Th>
            <Th className="text-right">Peronismo</Th>
            <Th className="text-right">Juntos / Orr.</Th>
            <Th className="text-right">Libertarios</Th>
            <Th>Intendente 2023</Th>
            <Th>Concejo 2027</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {filas.map((d) => (
            <tr key={d.slug} className="hover:bg-[var(--surface-2)]">
              <Td className="font-semibold">
                <Link href={`${BASE}/territorio/${d.slug}`} className="hover:text-[var(--primary)] hover:underline">
                  {d.nombre}
                </Link>
                {d.encuesta ? <span className="ml-2 text-[11px] font-normal text-[var(--muted)]">{d.encuesta.n} casos propios</span> : null}
              </Td>
              <Td>
                <Etiqueta espacio={d.lider} />
                <span className="ml-1.5 text-xs text-[var(--muted)]">{puntos(d.margen).replace("+", "")}</span>
              </Td>
              <Td className="text-right">
                <span className="tabular-nums font-semibold">{Math.round(d.probLider)} %</span>
                <div className="mt-1 ml-auto h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <div className="h-full rounded-full" style={{ width: `${d.probLider}%`, background: ESPACIOS[d.lider].color }} />
                </div>
              </Td>
              {(["peronismo", "cambio", "libertario"] as const).map((k) => {
                const dif = d.ultima ? d.proy[k] - d.ultima[k] : null;
                return (
                  <Td key={k} className="text-right tabular-nums">
                    <span className={cn(d.lider === k && "font-semibold")}>{pct1(d.proy[k])}</span>
                    {dif !== null ? (
                      <span className={cn("block text-[11px]", Math.abs(dif) < 0.05 ? "text-[var(--muted)]" : dif > 0 ? "text-[var(--success)]" : "text-[var(--danger)]")}>
                        {puntos(dif)}
                      </span>
                    ) : null}
                  </Td>
                );
              })}
              <Td>
                {d.ganador2023 ? <Etiqueta espacio={d.ganador2023} /> : "—"}
                {d.vuelco ? (
                  <Badge tone="warning" className="ml-2">
                    Cambia
                  </Badge>
                ) : null}
              </Td>
              <Td>
                {d.bancas ? (
                  <>
                    <span className="text-xs text-[var(--muted)]">
                      {d.bancas.total} bancas · {d.bancas.control ? `mayoría ${control(d.bancas.control)}` : "sin mayoría propia"}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
                      {ESPACIOS_PROY.filter((k) => (d.bancas!.proy[k] ?? 0) > 0).map((k) => (
                        <span key={k} className="inline-flex items-center gap-1" title={`${ESPACIOS[k].label}: ${(d.bancas!.esperadas[k] ?? 0).toFixed(1).replace(".", ",")} bancas en promedio`}>
                          <span aria-hidden className="size-2 rounded-[2px]" style={{ background: ESPACIOS[k].color }} />
                          {d.bancas!.proy[k]}
                        </span>
                      ))}
                      {d.bancas.actual ? <span className="text-[var(--muted)]">· 2023: {d.bancas.actual.bancas}</span> : null}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

const fechaLabel = (id: string) => id.replace("-", " ");

/** Qué tan bien habría funcionado el método y qué tan bien lo hicieron las encuestas públicas. */
export function CalibracionProyeccion({ p, cal }: { p: Proyeccion; cal: CalibracionEncuestas }) {
  const bt = p.backtest;
  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-[var(--foreground)]">Elecciones que entran y cuánto pesan</h4>
        <ul className="mt-2 flex flex-wrap gap-2">
          {[...p.fotos].reverse().map((f) => (
            <li key={f.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
              <span className="font-semibold text-[var(--foreground)]">{f.label}</span>
              <span className="ml-2 tabular-nums text-[var(--muted)]">peso {String(f.peso).replace(".", ",")}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Los pesos no suman 1: se reescalan. Para los libertarios solo cuentan las elecciones en que ya competían con peso (10 % o más).
        </p>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[var(--foreground)]">Backtest: predecir cada elección con las anteriores</h4>
        <TableWrap>
          <table className="mt-2 w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)]">
                <Th>Elección «predicha»</Th>
                <Th>Con datos de</Th>
                <Th className="text-right">Error provincial</Th>
                <Th className="text-right">Error por depto.</Th>
                <Th className="text-right">Ganador acertado</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {bt.casos.map((c) => (
                <tr key={c.objetivo} className={cn(!c.usado && "text-[var(--muted)]")}>
                  <Td className="font-medium">
                    {c.label}
                    {!c.usado ? <span className="ml-2 text-[11px] font-normal">no cuenta (una sola elección previa)</span> : null}
                  </Td>
                  <Td className="text-xs">{c.desde.map(fechaLabel).join(", ")}</Td>
                  <Td className="text-right tabular-nums">{puntos(c.errorProvincial.m)}</Td>
                  <Td className="text-right tabular-nums">{c.maeMargen.toFixed(1).replace(".", ",")} pp</Td>
                  <Td className="text-right tabular-nums">
                    {c.aciertos} de {c.deptos}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p className="mt-2 text-xs text-[var(--muted)]">
          El error se mide sobre la ventaja entre peronismo y Juntos / Orreguismo (positivo: el modelo habría favorecido de más al peronismo). Con tan pocas elecciones el
          error real puede ser mayor al estimado; por eso la simulación usa un piso.
        </p>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[var(--foreground)]">Encuestas públicas contra el resultado real</h4>
        {cal.n > 0 && cal.rmseMargen !== null && cal.sesgoMargen !== null ? (
          <>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {cal.n} mediciones de 2023 y 2025: la ventaja publicada entre peronismo y cambio difirió del resultado en{" "}
              <strong className="text-[var(--foreground)]">{cal.rmseMargen.toFixed(1).replace(".", ",")} pp</strong> (error cuadrático medio), con un sesgo medio de{" "}
              <strong className="text-[var(--foreground)]">{puntos(cal.sesgoMargen)}</strong>.
            </p>
            <TableWrap>
              <table className="mt-3 w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <Th>Consultora</Th>
                    <Th>Elección</Th>
                    <Th className="text-right">Muestra</Th>
                    <Th className="text-right">Error en la ventaja</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {[...cal.casos]
                    .sort((a, b) => b.fecha.localeCompare(a.fecha))
                    .map((c) => (
                      <tr key={c.id}>
                        <Td className="font-medium">{c.consultora}</Td>
                        <Td className="text-xs">{c.eleccion === "provincial-2023" ? "Provinciales 2023" : "Legislativas 2025"}</Td>
                        <Td className="text-right tabular-nums">{c.muestra.toLocaleString("es-AR")}</Td>
                        <Td className="text-right tabular-nums">{puntos(c.errorMargen)}</Td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </TableWrap>
            <p className="mt-2 text-xs text-[var(--muted)]">
              Solo entre quienes ya tenían decidido su voto. Ese error se suma al de muestreo cuando una encuesta se mezcla con la historia.{" "}
              <Link href={`${BASE}/encuestas`} className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline">
                Ver el registro de encuestas
                <ExternalLink className="size-3" />
              </Link>
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-[var(--muted)]">No hay encuestas públicas para contrastar.</p>
        )}
      </div>
    </div>
  );
}
