import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarrasMunicipales } from "@/components/electoral/barras-municipales";
import { BancasPuntos } from "@/components/electoral/concejo";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { NotaMunicipales } from "@/components/electoral/nota-municipales";
import { Pills, type Pill } from "@/components/electoral/pickers";
import { repartoDelDepartamento, type RepartoConcejo } from "@/lib/electoral/concejos";
import { getMunicipales, getTerritorio } from "@/lib/electoral/data";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { fechaLarga, nro, pct1, pct2, puntos } from "@/lib/electoral/format";
import { mapaDeMunicipales } from "@/lib/electoral/mapa";
import {
  CARGOS_MUNICIPALES,
  INTENDENTES_2023,
  esCargoMunicipal,
  resumirMunicipal,
  sumarMunicipales,
  type CargoMunicipalId,
} from "@/lib/electoral/municipales";

export const metadata: Metadata = { title: "Municipales 2023" };

const BASE = "/cliente/electoral";

/** Columnas de porcentaje por frente, en el orden en que se muestran. */
const FRENTES = ["San Juan por Todos", "Unidos por San Juan", "Desarrollo y Libertad", "Frente de Izquierda y de Trabajadores – Unidad"];
const FRENTES_CORTO = ["San Juan por Todos", "Unidos por San Juan", "Desarrollo y Libertad", "FIT-U"];

export default async function MunicipalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pedido = Array.isArray(sp.c) ? sp.c[0] : sp.c;
  const cargo: CargoMunicipalId = esCargoMunicipal(pedido) ? pedido : "intendente";
  const meta = CARGOS_MUNICIPALES.find((c) => c.id === cargo)!;

  const m = await getMunicipales();
  const t = getTerritorio();

  const filas = t.departamentos.flatMap((d) => {
    const c = m.departamentos[d.slug]?.[cargo];
    return c ? [{ d, c, r: resumirMunicipal(c) }] : [];
  });
  const provincia = resumirMunicipal(sumarMunicipales(filas.map((f) => f.c)));
  const proporcionales = resumirMunicipal(m.provincia);

  // Cuántos departamentos ganó cada frente y cuáles fueron los extremos.
  const ganados = new Map<string, { corto: string; color: string; n: number }>();
  for (const f of filas) {
    const g = f.r.ganadora;
    if (!g) continue;
    const prev = ganados.get(g.nombre);
    ganados.set(g.nombre, { corto: g.corto, color: ESPACIOS[g.espacio].color, n: (prev?.n ?? 0) + 1 });
  }
  const porMargen = filas.filter((f) => f.r.margen !== null).sort((a, b) => (a.r.margen ?? 0) - (b.r.margen ?? 0));
  const masAjustado = porMargen[0];
  const mayorVentaja = porMargen[porMargen.length - 1];

  // Concejales: bancas de cada Concejo y total por frente en toda la provincia.
  const concejos = new Map<string, RepartoConcejo>();
  const bancasFrente = new Map<string, { corto: string; color: string; n: number }>();
  let bancasTotal = 0;
  if (cargo === "concejales") {
    for (const f of filas) {
      const x = repartoDelDepartamento(f.d.slug, f.c);
      if (!x) continue;
      concejos.set(f.d.slug, x.reparto);
      bancasTotal += x.reparto.total;
      for (const a of x.reparto.agrupaciones) {
        if (!a.bancas) continue;
        const prev = bancasFrente.get(a.nombre);
        bancasFrente.set(a.nombre, { corto: a.corto, color: ESPACIOS[a.espacio].color, n: (prev?.n ?? 0) + a.bancas });
      }
    }
  }
  const extraMapa = Object.fromEntries(
    [...concejos].map(([slug, r]) => [
      slug,
      [
        { k: "Bancas", v: `${r.total} · ${r.agrupaciones.filter((a) => a.bancas).map((a) => `${a.corto} ${a.bancas}`).join(", ")}` },
      ],
    ]),
  );

  const hrefDe = (slug: string) => `${BASE}/municipales/${slug}?c=${cargo}`;
  const mapa = mapaDeMunicipales(t, m, cargo, hrefDe, extraMapa);

  const cargos: Pill[] = CARGOS_MUNICIPALES.map((c) => ({
    key: c.id,
    href: `${BASE}/municipales?c=${c.id}`,
    label: c.label,
    activo: c.id === cargo,
  }));

  const internas = provincia.subs.filter((s) => s.votos > 0);
  const maxInterna = Math.max(1, ...internas.map((s) => s.votos));
  const conCandidato = cargo !== "concejales";

  return (
    <div className="space-y-6">
      <Pills titulo="Cargo" items={cargos} />

      <div>
        <h2 className="display text-[26px] leading-tight">San Juan · Municipales 2023</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {meta.label} · {fechaLarga(m.fecha)} · Escrutinio final
        </p>
        <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">{meta.detalle}</p>
      </div>

      <section aria-label="Indicadores de las municipales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">
            {cargo === "intendente" ? "Intendencias ganadas" : cargo === "concejales" ? `Concejales electos · ${bancasTotal}` : "Departamentos ganados"}
          </p>
          <ul className="mt-3 space-y-1">
            {[...(cargo === "concejales" ? bancasFrente : ganados).values()]
              .sort((a, b) => b.n - a.n)
              .map((g) => (
                <li key={g.corto} className="flex items-baseline gap-2">
                  <span className="display text-[30px] leading-none tabular-nums">{g.n}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: g.color }} />
                    {g.corto}
                  </span>
                </li>
              ))}
          </ul>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Votos emitidos</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(provincia.totales)}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {m.provincia.asistencia ? `${pct2(m.provincia.asistencia)} del padrón votó` : "en los 19 departamentos"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Blancos y nulos</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {pct1(((provincia.blancos + provincia.nulos) / Math.max(1, provincia.totales)) * 100)}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {nro(provincia.blancos)} en blanco · {nro(provincia.nulos)} nulos
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Más ajustado</p>
          <p className="display mt-3 text-[30px] leading-none">{masAjustado?.d.nombre ?? "—"}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {masAjustado ? `${puntos(masAjustado.r.margen)} entre los dos primeros` : ""}
            {mayorVentaja ? ` · mayor ventaja: ${mayorVentaja.d.nombre} (${puntos(mayorVentaja.r.margen)})` : ""}
          </p>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mapa por departamento</CardTitle>
              <CardDescription>
                Frente más votado en {meta.label.toLowerCase()}. Cuanto más intenso el color, mayor la diferencia sobre el segundo.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MapaSanJuan datos={mapa.datos} leyenda={mapa.leyenda} ariaLabel={`Mapa de San Juan: frente más votado en ${meta.label.toLowerCase()}`} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Suma de los 19 departamentos</CardTitle>
              <CardDescription>
                {meta.label}: votos por frente en toda la provincia, con el reparto interno de cada uno.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarrasMunicipales resumen={provincia} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Por departamento</CardTitle>
            <CardDescription>Tocá un departamento para ver todas las listas, una por una.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className={`w-full border-collapse text-sm ${cargo === "concejales" ? "min-w-[980px]" : "min-w-[860px]"}`}>
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5">Departamento</th>
                  {conCandidato ? <th scope="col" className="px-3 py-2.5">{cargo === "intendente" ? "Intendente electo" : "Más votado"}</th> : null}
                  {cargo === "concejales" ? <th scope="col" className="px-3 py-2.5">Bancas del Concejo</th> : null}
                  <th scope="col" className="px-3 py-2.5">Frente</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Margen</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Votos válidos</th>
                  {FRENTES_CORTO.map((f, i) => (
                    <th key={f} scope="col" className="px-3 py-2.5 text-right">
                      {f}
                      <span className="sr-only"> ({FRENTES[i]})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map(({ d, r }) => {
                  const g = r.ganadora;
                  const color = g ? ESPACIOS[g.espacio].color : undefined;
                  return (
                    <tr key={d.slug} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                      <td className="px-3 py-2.5">
                        <Link
                          href={hrefDe(d.slug)}
                          className="group inline-flex items-center gap-1 font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                        >
                          {d.nombre}
                          <ChevronRight className="size-3.5 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </td>
                      {conCandidato ? (
                        <td className="px-3 py-2.5">
                          <span className="font-medium">
                            {cargo === "intendente" ? (INTENDENTES_2023[d.slug] ?? r.electo?.candidato ?? "—") : (r.electo?.candidato ?? "—")}
                          </span>
                          {r.electo ? <span className="block text-xs text-[var(--muted)]">{r.electo.sub} · {pct1(r.electo.pct)}</span> : null}
                        </td>
                      ) : null}
                      {cargo === "concejales" ? (
                        <td className="px-3 py-2.5">
                          {concejos.get(d.slug) ? (
                            <>
                              <BancasPuntos agrupaciones={concejos.get(d.slug)!.agrupaciones} leyenda={false} chico />
                              <span className="mt-1 block text-xs text-[var(--muted)] tabular-nums">
                                {concejos.get(d.slug)!.total} bancas
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      ) : null}
                      <td className="px-3 py-2.5">
                        {g ? (
                          <span className="inline-flex items-center gap-2 font-medium">
                            <span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />
                            {g.corto}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">{puntos(r.margen)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{nro(r.positivos)}</td>
                      {FRENTES.map((nombre) => {
                        const a = r.agrupaciones.find((x) => x.nombre === nombre);
                        const gana = g?.nombre === nombre;
                        return (
                          <td
                            key={nombre}
                            className={`px-3 py-2.5 text-right tabular-nums ${gana ? "font-semibold" : ""}`}
                            style={gana && color ? { background: `color-mix(in oklab, ${color} 16%, transparent)` } : undefined}
                          >
                            {a ? pct1(a.pct) : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Porcentajes sobre votos positivos de cada departamento.</p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Diputados proporcionales</CardTitle>
                <CardDescription>Distrito único: toda la provincia es una sola circunscripción.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <BarrasMunicipales resumen={proporcionales} />
            </CardContent>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader>
            <div>
              <CardTitle>Las internas de cada frente</CardTitle>
              <CardDescription>
                Votos de cada lista interna (sublema) en {meta.label.toLowerCase()}, sumando los 19 departamentos.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {internas.map((s) => (
                <li key={`${s.agrupacion}-${s.nombre}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                      <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ background: ESPACIOS[s.espacio].color }} />
                      <span className="truncate">{s.nombre}</span>
                      <span className="truncate text-xs font-normal text-[var(--muted)]">{s.agrupacion}</span>
                    </p>
                    <p className="shrink-0 text-sm tabular-nums">
                      <span className="font-semibold">{pct2(s.pct)}</span>
                      <span className="ml-2 text-[var(--muted)]">{nro(s.votos)}</span>
                    </p>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div className="h-full rounded-full" style={{ width: `${(s.votos / maxInterna) * 100}%`, background: ESPACIOS[s.espacio].color }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-[var(--muted)]">
              En San Juan por Todos, «Vamos San Juan» es la línea de Sergio Uñac (gobernador en 2023) y «San Juan Vuelve» la de José Luis Gioja. En Unidos por San Juan, «Cambia San Juan» es la de Marcelo Orrego.
            </p>
          </CardContent>
        </Card>
      </div>

      <NotaMunicipales fuente={m.fuente} fuenteNombre={m.fuenteNombre} cargo={cargo} />
    </div>
  );
}
