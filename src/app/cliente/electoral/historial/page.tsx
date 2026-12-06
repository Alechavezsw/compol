import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EvolucionEspacios } from "@/components/electoral/charts";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import {
  cargoPrincipal,
  espacioGanador,
  pctEspacios,
  resumenPorDepartamento,
  resumenProvincia,
} from "@/lib/electoral/agg";
import { getEleccionesCompletas, getTerritorio } from "@/lib/electoral/data";
import { ESPACIOS, ESPACIO_ORDEN } from "@/lib/electoral/espacios";
import { fechaCorta, nro, pct1, pct2, puntos } from "@/lib/electoral/format";
import { PROVINCIAL_2023 } from "@/lib/electoral/provincial-2023";
import type { CargoId, EspacioKey } from "@/lib/electoral/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Historial" };

const BASE = "/cliente/electoral";

type Col = { clave: string; nombre: string; fecha: string; cargo: string; provincial?: boolean };

export default async function HistorialPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const serie: CargoId = sp.serie === "presidente" ? "presidente" : "diputados";
  const t = getTerritorio();
  const elecciones = await getEleccionesCompletas();

  // Evolución provincial por espacio, para la serie elegida.
  const conCargo = elecciones.filter((e) => e.cargos.some((c) => c.id === serie));
  const datos = conCargo.map((e) => {
    const r = resumenProvincia(e, serie)!;
    return { name: e.nombre, ...pctEspacios(r) };
  });

  // Tabla de participación y padrón (cargo principal de cada elección).
  const resumenes = elecciones.map((e) => {
    const cargoId = cargoPrincipal(e, "diputados")!;
    return { e, cargoId, r: resumenProvincia(e, cargoId)! };
  });

  // Matriz departamento × elección.
  const columnas: Col[] = [
    ...elecciones.map((e) => ({
      clave: e.id,
      nombre: e.nombre,
      fecha: e.fecha,
      cargo: e.cargos.find((c) => c.id === cargoPrincipal(e, "diputados"))?.label ?? "",
    })),
    { clave: PROVINCIAL_2023.id, nombre: PROVINCIAL_2023.nombre, fecha: PROVINCIAL_2023.fecha, cargo: "Gobernador", provincial: true },
  ].sort((a, b) => a.fecha.localeCompare(b.fecha));

  const porEleccion = new Map(
    elecciones.map((e) => [e.id, resumenPorDepartamento(e, cargoPrincipal(e, "diputados")!, t)] as const),
  );

  const g21 = porEleccion.get("2021-generales");
  const g25 = porEleccion.get("2025-legislativas");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Evolución del voto en la provincia</CardTitle>
            <CardDescription>
              Porcentaje sobre votos positivos, agrupado por espacio político para poder comparar frentes que cambiaron de nombre.
            </CardDescription>
          </div>
          <div role="group" aria-label="Serie" className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 text-sm font-semibold">
            {(
              [
                { id: "diputados", label: "Diputados nacionales" },
                { id: "presidente", label: "Presidente" },
              ] as const
            ).map((o) => (
              <Link
                key={o.id}
                href={`${BASE}/historial?serie=${o.id}`}
                scroll={false}
                aria-current={serie === o.id ? "true" : undefined}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 transition-colors",
                  serie === o.id ? "bg-[var(--surface)] text-[var(--primary)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]",
                )}
              >
                {o.label}
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <EvolucionEspacios datos={datos} espacios={ESPACIO_ORDEN} />
          <ul className="mt-4 grid gap-1.5 text-[11px] text-[var(--muted)] sm:grid-cols-2">
            {ESPACIO_ORDEN.map((k) => (
              <li key={k}>
                <strong className="font-semibold text-[var(--foreground)]">{ESPACIOS[k].label}:</strong> {ESPACIOS[k].detalle}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-[var(--muted)]">
            La agrupación en espacios es una clasificación orientativa propia. La serie “Presidente” solo tiene las Generales y el balotaje de 2023.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Padrón y participación por elección</CardTitle>
            <CardDescription>Toda la provincia, con el cargo principal de cada elección.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5">Elección</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Padrón</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Mesas</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Votaron</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Particip.</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Blancos</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Nulos</th>
                  <th scope="col" className="px-3 py-2.5">Más votado</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...resumenes.map(({ e, cargoId, r }) => ({
                    clave: e.id,
                    fecha: e.fecha,
                    nombre: e.nombre,
                    sub: `${fechaCorta(e.fecha)} · ${e.cargos.find((c) => c.id === cargoId)?.label}`,
                    padron: r.electores,
                    mesas: r.mesas,
                    votantes: r.votantes,
                    participacion: r.participacion,
                    blancos: r.votantes ? (r.blancos / r.votantes) * 100 : null,
                    nulos: r.votantes ? (r.nulos / r.votantes) * 100 : null,
                    ganador: r.ganador ? { nombre: r.ganador.partido.corto, color: ESPACIOS[espacioGanador(r)!].color } : null,
                  })),
                  {
                    clave: PROVINCIAL_2023.id,
                    fecha: PROVINCIAL_2023.fecha,
                    nombre: PROVINCIAL_2023.nombre,
                    sub: `${fechaCorta(PROVINCIAL_2023.fecha)} · Gobernador`,
                    padron: PROVINCIAL_2023.electoresRegistrados,
                    mesas: null,
                    votantes: PROVINCIAL_2023.votantes,
                    participacion: (PROVINCIAL_2023.votantes / PROVINCIAL_2023.electoresRegistrados) * 100,
                    blancos: (PROVINCIAL_2023.blancos / PROVINCIAL_2023.votantes) * 100,
                    nulos: (PROVINCIAL_2023.nulos / PROVINCIAL_2023.votantes) * 100,
                    ganador: { nombre: "Unidos por San Juan", color: ESPACIOS.cambio.color },
                  },
                ]
                  .sort((a, b) => a.fecha.localeCompare(b.fecha))
                  .map((f) => (
                    <tr key={f.clave} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                      <td className="px-3 py-2.5">
                        <span className="font-semibold">{f.nombre}</span>
                        <span className="block text-xs text-[var(--muted)]">{f.sub}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.padron)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.mesas)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.votantes)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{pct2(f.participacion)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">{pct1(f.blancos)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">{pct1(f.nulos)}</td>
                      <td className="px-3 py-2.5">
                        {f.ganador ? (
                          <span className="inline-flex items-center gap-2 font-medium">
                            <span aria-hidden className="size-2.5 rounded-full" style={{ background: f.ganador.color }} />
                            {f.ganador.nombre}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Quién ganó en cada departamento</CardTitle>
            <CardDescription>
              Espacio más votado y su porcentaje en cada elección. Las dos últimas columnas miden el cambio entre las Generales 2021 y las Legislativas 2025.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5">Departamento</th>
                  {columnas.map((c) => (
                    <th key={c.clave} scope="col" className="px-3 py-2.5 text-center">
                      {c.nombre}
                      <span className="block text-[10px] font-normal tracking-normal normal-case">{c.cargo}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2.5 text-right">Δ Peronismo</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Δ Juntos / Orreguismo</th>
                </tr>
              </thead>
              <tbody>
                {t.departamentos.map((d) => {
                  const a = g21?.get(d.id);
                  const b = g25?.get(d.id);
                  const pa = a ? pctEspacios(a) : null;
                  const pb = b ? pctEspacios(b) : null;
                  return (
                    <tr key={d.id} className="border-b border-[var(--border)] last:border-0">
                      <th scope="row" className="px-3 py-2 text-left font-semibold">
                        <Link href={`${BASE}/territorio/${d.slug}`} className="hover:text-[var(--primary)] hover:underline">
                          {d.nombre}
                        </Link>
                      </th>
                      {columnas.map((c) => {
                        let espacio: EspacioKey | null = null;
                        let valor: number | null = null;
                        let detalle = "";
                        if (c.provincial) {
                          espacio = PROVINCIAL_2023.ganadorPorDepto[d.slug] ?? null;
                          detalle = espacio ? `${ESPACIOS[espacio].label} (solo ganador del departamento)` : "";
                        } else {
                          const r = porEleccion.get(c.clave)?.get(d.id);
                          if (r) {
                            espacio = espacioGanador(r);
                            valor = espacio ? pctEspacios(r)[espacio] : null;
                            detalle = ESPACIO_ORDEN.map((k) => `${ESPACIOS[k].label} ${pct1(pctEspacios(r)[k])}`).join(" · ");
                          }
                        }
                        return (
                          <td key={c.clave} className="px-2 py-1.5 text-center">
                            {espacio ? (
                              <span
                                title={detalle}
                                className="inline-flex min-w-[74px] items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold tabular-nums"
                                style={{
                                  background: `color-mix(in oklab, ${ESPACIOS[espacio].color} 22%, transparent)`,
                                  color: "var(--foreground)",
                                }}
                              >
                                <span aria-hidden className="size-2 rounded-full" style={{ background: ESPACIOS[espacio].color }} />
                                {valor !== null ? pct1(valor).replace(" %", "%") : ESPACIOS[espacio].label.split(" ")[0]}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right text-xs tabular-nums text-[var(--muted)]">
                        {pa && pb ? puntos(pb.peronismo - pa.peronismo) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right text-xs tabular-nums text-[var(--muted)]">
                        {pa && pb ? puntos(pb.cambio - pa.cambio) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-[var(--muted)]">
            Pasá el cursor sobre una celda para ver el reparto completo. En las provinciales 2023 solo se conoce el lema ganador de cada departamento.
          </p>
        </CardContent>
      </Card>

      <NotaFuente />
    </div>
  );
}
