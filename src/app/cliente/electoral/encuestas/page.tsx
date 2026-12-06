import type { Metadata } from "next";
import { ExternalLink, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EncuestasVsResultado, EvolucionImagen } from "@/components/electoral/charts";
import { pctEspacios, resumenProvincia } from "@/lib/electoral/agg";
import { getEleccion } from "@/lib/electoral/data";
import {
  ELECCIONES_ENCUESTADAS,
  ENCUESTAS,
  IMAGEN_GOBERNADOR,
  valorDeEspacio,
  ventajaCambio,
  type EleccionEncuestada,
  type Encuesta,
} from "@/lib/electoral/encuestas";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { fechaCorta, nro, pct1, pct2, puntos } from "@/lib/electoral/format";
import { PROVINCIAL_2023, pctProvincial } from "@/lib/electoral/provincial-2023";
import type { EspacioKey } from "@/lib/electoral/types";

export const metadata: Metadata = { title: "Encuestas" };

const GRAFICO: EspacioKey[] = ["peronismo", "cambio", "libertario"];

type Real = {
  espacios: Record<EspacioKey, number>;
  /** Cómo se presenta cada resultado real en la tabla. */
  detalle: { label: string; pct: number; espacio: EspacioKey }[];
};

async function resultadosReales(): Promise<Record<EleccionEncuestada, Real>> {
  const e25 = await getEleccion("2025-legislativas");
  const r25 = e25 ? resumenProvincia(e25, "diputados") : null;
  const porEspacio23 = { peronismo: 0, cambio: 0, libertario: 0, izquierda: 0, otros: 0 } as Record<EspacioKey, number>;
  for (const l of PROVINCIAL_2023.lemas) porEspacio23[l.espacio] += pctProvincial(l.votos);
  return {
    "provincial-2023": {
      espacios: porEspacio23,
      detalle: [...PROVINCIAL_2023.lemas]
        .sort((a, b) => b.votos - a.votos)
        .map((l) => ({ label: l.nombre, pct: pctProvincial(l.votos), espacio: l.espacio })),
    },
    "legislativas-2025": {
      espacios: r25 ? pctEspacios(r25) : porEspacio23,
      detalle: (r25?.filas ?? []).slice(0, 4).map((f) => ({ label: f.partido.corto, pct: f.pct, espacio: f.partido.espacio })),
    },
  };
}

const ventajaReal = (r: Real) => r.espacios.cambio - r.espacios.peronismo;

function Chips({ items }: { items: { label: string; valor: number; espacio: EspacioKey }[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((o) => (
        <li
          key={o.label}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2 py-1 text-xs"
          style={{ background: `color-mix(in oklab, ${ESPACIOS[o.espacio].color} 12%, transparent)` }}
        >
          <span aria-hidden className="size-2 rounded-full" style={{ background: ESPACIOS[o.espacio].color }} />
          <span>{o.label}</span>
          <strong className="tabular-nums">{pct1(o.valor).replace(" %", "%")}</strong>
        </li>
      ))}
    </ul>
  );
}

function Fuentes({ fuentes }: { fuentes: { label: string; url: string }[] }) {
  return (
    <ul className="space-y-1">
      {fuentes.map((f) => (
        <li key={f.url}>
          <a
            href={f.url}
            target="_blank"
            rel="noopener noreferrer"
            title={f.label}
            className="inline-flex max-w-[220px] items-center gap-1 text-xs text-[var(--primary)] hover:underline"
          >
            <span className="truncate">{f.label}</span>
            <ExternalLink className="size-3 shrink-0" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function BloqueEleccion({ id, real, encuestas }: { id: EleccionEncuestada; real: Real; encuestas: Encuesta[] }) {
  const meta = ELECCIONES_ENCUESTADAS[id];
  const ordenadas = [...encuestas].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const puntosGrafico = ordenadas.map((enc) => ({
    name: `${enc.consultora} · ${fechaCorta(enc.fecha).replace(/ \d{4}$/, "")}`,
    peronismo: valorDeEspacio(enc, "peronismo"),
    cambio: valorDeEspacio(enc, "cambio"),
    libertario: valorDeEspacio(enc, "libertario"),
  }));
  const vReal = ventajaReal(real);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{meta.label}</CardTitle>
          <CardDescription>
            {meta.fecha}. {meta.descripcion}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--muted)] uppercase">Resultado real</p>
          <div className="mt-2">
            <Chips items={real.detalle.map((d) => ({ label: d.label, valor: d.pct, espacio: d.espacio }))} />
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Ventaja de Juntos / Orreguismo sobre el peronismo: <strong className="text-[var(--foreground)]">{puntos(vReal)}</strong>
          </p>
        </div>

        <EncuestasVsResultado
          puntos={puntosGrafico}
          reales={{ peronismo: real.espacios.peronismo, cambio: real.espacios.cambio, libertario: real.espacios.libertario }}
          espacios={GRAFICO}
        />

        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                <th scope="col" className="px-3 py-2.5">Campo</th>
                <th scope="col" className="px-3 py-2.5">Consultora</th>
                <th scope="col" className="px-3 py-2.5">Lo que midió</th>
                <th scope="col" className="px-3 py-2.5 text-right">Ventaja</th>
                <th scope="col" className="px-3 py-2.5 text-right">Error</th>
                <th scope="col" className="px-3 py-2.5">Fuente</th>
              </tr>
            </thead>
            <tbody>
              {[...ordenadas].reverse().map((enc) => {
                const v = ventajaCambio(enc);
                return (
                  <tr key={enc.id} className="border-b border-[var(--border)] align-top last:border-0">
                    <td className="px-3 py-3 whitespace-nowrap">{enc.campo}</td>
                    <td className="px-3 py-3">
                      <span className="font-semibold">{enc.consultora}</span>
                      <span className="block text-xs text-[var(--muted)]">
                        {nro(enc.muestra)} casos · {enc.ambito}
                        {enc.metodo ? ` · ${enc.metodo}` : ""}
                      </span>
                      <span className="mt-1 inline-block rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                        {enc.tipo}
                      </span>
                    </td>
                    <td className="max-w-[420px] px-3 py-3">
                      <Chips items={enc.opciones} />
                      <p className="mt-1.5 text-xs text-[var(--muted)]">
                        {enc.indecisos !== null ? `Indecisos ${pct1(enc.indecisos)}` : null}
                        {enc.indecisos !== null && enc.blanco !== undefined ? " · " : null}
                        {enc.blanco !== undefined ? `En blanco ${pct1(enc.blanco)}` : null}
                      </p>
                      {enc.nota ? <p className="mt-1 text-xs text-[var(--muted)]">{enc.nota}</p> : null}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{puntos(v)}</td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      {v === null ? "—" : <span className="font-semibold">{puntos(v - vReal)}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <Fuentes fuentes={enc.fuentes} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] leading-relaxed text-[var(--muted)]">
          Ventaja: Juntos / Orreguismo menos peronismo, tal como lo publicó cada encuesta (con sus indecisos). Error: ventaja de la encuesta menos ventaja real; positivo significa que la encuesta favoreció de más a Juntos / Orreguismo.
        </p>
      </CardContent>
    </Card>
  );
}

export default async function EncuestasPage() {
  const reales = await resultadosReales();
  const grupos: EleccionEncuestada[] = ["legislativas-2025", "provincial-2023"];
  const cb = IMAGEN_GOBERNADOR.filter((m) => m.consultora === "CB Global Data").sort((a, b) => a.fecha.localeCompare(b.fecha));

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Mediciones electorales</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{ENCUESTAS.length}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">sobre las provinciales 2023 y las legislativas 2025</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Mediciones de imagen</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{IMAGEN_GOBERNADOR.length}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">del gobernador Orrego, de 2025 a 2026</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Consultoras</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {new Set([...ENCUESTAS.map((e) => e.consultora), ...IMAGEN_GOBERNADOR.map((m) => m.consultora)]).size}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">cada medición enlaza a su fuente</p>
        </Card>
      </section>

      <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
        <div className="space-y-1.5">
          <p>
            <strong className="font-semibold text-[var(--foreground)]">Qué hay y qué no.</strong> Este registro reúne solo sondeos públicos que se pudieron contrastar con su fuente (nota de prensa o informe de la consultora). No se encontraron mediciones públicas verificables de San Juan para 2021, 2022 ni 2024; eso no significa que no existieran.
          </p>
          <p>
            Las cifras se transcriben como se publicaron, sin reponderar. Las consultoras difieren en método y muestra (varias miden solo el Gran San Juan) y algunas difunden sus datos desde un espacio político: la nota de cada fila lo aclara cuando la fuente lo dice.
          </p>
        </div>
      </aside>

      {grupos.map((g) => (
        <BloqueEleccion key={g} id={g} real={reales[g]} encuestas={ENCUESTAS.filter((e) => e.eleccion === g)} />
      ))}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Imagen del gobernador Marcelo Orrego</CardTitle>
            <CardDescription>
              Imagen positiva y negativa en San Juan. El ranking mensual de CB Global Data mide a los 24 gobernadores en simultáneo.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <EvolucionImagen
            datos={cb.map((m) => ({ name: fechaCorta(m.fecha).replace(/^\d+ /, ""), positiva: m.positiva, negativa: m.negativa ?? null }))}
          />
          <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5">Campo</th>
                  <th scope="col" className="px-3 py-2.5">Consultora</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Positiva</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Regular</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Negativa</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Puesto</th>
                  <th scope="col" className="px-3 py-2.5">Fuente</th>
                </tr>
              </thead>
              <tbody>
                {[...IMAGEN_GOBERNADOR].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((m) => (
                  <tr key={m.id} className="border-b border-[var(--border)] align-top last:border-0">
                    <td className="px-3 py-3 whitespace-nowrap">{m.campo}</td>
                    <td className="px-3 py-3">
                      <span className="font-semibold">{m.consultora}</span>
                      <span className="block text-xs text-[var(--muted)]">{m.muestra}</span>
                      {m.nota ? <span className="block text-xs text-[var(--muted)]">{m.nota}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-[var(--success)]">
                      {m.aproximado ? "≈ " : ""}
                      {pct1(m.positiva)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{m.regular !== undefined ? pct1(m.regular) : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-[var(--danger)]">{m.negativa !== undefined ? pct1(m.negativa) : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{m.puesto ? `${m.puesto}.º de 24` : "—"}</td>
                    <td className="px-3 py-3">
                      <Fuentes fuentes={m.fuentes} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[var(--muted)]">
            El gráfico muestra solo CB Global Data (misma metodología en todas las mediciones). La de Datos y Tendencias usa otra escala (positiva, regular, negativa) y no es comparable punto a punto.
          </p>
        </CardContent>
      </Card>

      <p className="text-[11px] text-[var(--muted)]">
        Resultados reales de 2025 calculados con el escrutinio provisorio por mesa ({pct2(reales["legislativas-2025"].espacios.peronismo)} para el peronismo); los de 2023, con el escrutinio definitivo del Tribunal Electoral Provincial.
      </p>
    </div>
  );
}
