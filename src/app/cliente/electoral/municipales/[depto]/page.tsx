import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Crown } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarrasMunicipales } from "@/components/electoral/barras-municipales";
import { BancasPuntos, NominaConcejales } from "@/components/electoral/concejo";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { Migas } from "@/components/electoral/migas";
import { NotaMunicipales } from "@/components/electoral/nota-municipales";
import { Pills, type Pill } from "@/components/electoral/pickers";
import { NOMINAS_CONCEJOS, repartoDelDepartamento } from "@/lib/electoral/concejos";
import { getDepartamentoPorSlug, getMunicipales, getTerritorio } from "@/lib/electoral/data";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { fechaLarga, nro, pct1, pct2, puntos } from "@/lib/electoral/format";
import { GRAN_SAN_JUAN, mapaDeUbicacion } from "@/lib/electoral/mapa";
import {
  CARGOS_MUNICIPALES,
  INTENDENTES_2023,
  esCargoMunicipal,
  listasPlanas,
  resumirMunicipal,
  type CargoMunicipalId,
  type ListaPlana,
} from "@/lib/electoral/municipales";

const BASE = "/cliente/electoral";

export async function generateMetadata({ params }: { params: Promise<{ depto: string }> }): Promise<Metadata> {
  const { depto } = await params;
  const d = getDepartamentoPorSlug(depto);
  return { title: d ? `${d.nombre} · Municipales 2023` : "Municipales 2023" };
}

export default async function MunicipalDepartamentoPage({
  params,
  searchParams,
}: {
  params: Promise<{ depto: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { depto: slug } = await params;
  const d = getDepartamentoPorSlug(slug);
  if (!d) notFound();
  const m = await getMunicipales();
  const dm = m.departamentos[slug];
  if (!dm) notFound();

  const sp = await searchParams;
  const pedido = Array.isArray(sp.c) ? sp.c[0] : sp.c;
  const cargo: CargoMunicipalId = esCargoMunicipal(pedido) ? pedido : "intendente";
  const meta = CARGOS_MUNICIPALES.find((c) => c.id === cargo)!;

  const t = getTerritorio();
  const r = resumirMunicipal(dm[cargo]);
  const listas = listasPlanas(dm[cargo]);
  const unico = cargo !== "concejales"; // una sola persona resulta electa
  const hrefDe = (s: string) => `${BASE}/municipales/${s}?c=${cargo}`;
  const ubicacion = mapaDeUbicacion(t, slug, hrefDe);

  const cargos: Pill[] = CARGOS_MUNICIPALES.map((c) => ({
    key: c.id,
    href: `${BASE}/municipales/${slug}?c=${c.id}`,
    label: c.label,
    activo: c.id === cargo,
  }));

  const g = r.ganadora;
  const color = g ? ESPACIOS[g.espacio].color : undefined;
  const electo = cargo === "intendente" ? (INTENDENTES_2023[slug] ?? r.electo?.candidato) : r.electo?.candidato;

  // Concejales: bancas por frente y por lista, y los nombres que se conocen.
  const concejo = cargo === "concejales" ? repartoDelDepartamento(slug, dm.concejales) : null;
  const nomina = cargo === "concejales" ? NOMINAS_CONCEJOS[slug] : undefined;
  const bancasDe = (l: ListaPlana) =>
    concejo?.reparto.listas.find((x) => x.sub === l.sub && x.candidato === l.candidato && x.lista === l.lista && x.votos === l.votos)?.bancas ?? 0;
  const mayoria = concejo ? Math.floor(concejo.reparto.total / 2) + 1 : 0;
  const conMayoria = concejo?.reparto.agrupaciones.find((a) => a.bancas >= mayoria);

  return (
    <div className="space-y-6">
      <Migas
        items={[
          { label: "San Juan · Municipales 2023", href: `${BASE}/municipales?c=${cargo}` },
          { label: d.nombre },
        ]}
      />
      <Pills titulo="Cargo" items={cargos} />

      <div>
        <h2 className="display text-[26px] leading-tight">Departamento {d.nombre}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Municipales 2023 · {meta.label} · {fechaLarga(m.fecha)} · {listas.length} listas
        </p>
      </div>

      <section aria-label={`Indicadores de ${d.nombre}`} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5 sm:col-span-2">
          <p className="text-[13px] font-medium text-[var(--muted)]">
            {cargo === "intendente"
              ? "Intendente electo"
              : unico
                ? "Candidato más votado"
                : concejo
                  ? `Concejo Deliberante · ${concejo.reparto.total} bancas${concejo.info.origen === "estimado" ? " (estimado)" : ""}`
                  : "Frente más votado"}
          </p>
          {concejo ? (
            <>
              <BancasPuntos agrupaciones={concejo.reparto.agrupaciones} className="mt-3" />
              <p className="mt-3 text-xs text-[var(--muted)]">
                {conMayoria
                  ? `${conMayoria.corto} tiene mayoría propia (${conMayoria.bancas} de ${concejo.reparto.total}).`
                  : `Ningún frente llega solo a la mayoría: hacen falta ${mayoria} de ${concejo.reparto.total} bancas.`}
                {g ? ` Frente más votado: ${g.corto} (${pct1(g.pct)}).` : ""}
              </p>
            </>
          ) : (
            <>
              <p className="display mt-3 flex items-center gap-2 text-[26px] leading-tight">
                <Crown className="size-5 shrink-0" style={{ color }} />
                {electo ?? "—"}
              </p>
              <p className="mt-2 text-xs text-[var(--muted)]">
                {g ? (
                  <>
                    {g.corto} · {pct1(g.pct)} de los votos válidos
                    {r.electo && unico ? ` · lista «${r.electo.sub}»` : ""}
                    {r.margen !== null ? ` · ${puntos(r.margen)} sobre ${r.segunda?.corto}` : ""}
                  </>
                ) : null}
              </p>
            </>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Votos emitidos</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(r.totales)}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {r.asistencia ? `${pct2(r.asistencia)} del padrón votó` : `${nro(r.positivos)} votos válidos`}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Blancos y nulos</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {pct1(((r.blancos + r.nulos) / Math.max(1, r.totales)) * 100)}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {nro(r.blancos)} en blanco · {nro(r.nulos)} nulos
          </p>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Resultado por frente</CardTitle>
              <CardDescription>
                {meta.label} en {d.nombre}, con las internas de cada frente.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarrasMunicipales resumen={r} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ubicación</CardTitle>
              <CardDescription>Tocá otro departamento para compararlo.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MapaSanJuan
              className="mx-auto max-w-sm"
              datos={ubicacion.datos}
              destacado={slug}
              detalle={false}
              vistaInicial={GRAN_SAN_JUAN.includes(slug) ? "gran" : "provincia"}
              ariaLabel={`Ubicación de ${d.nombre} en la provincia de San Juan`}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Lista por lista</CardTitle>
            <CardDescription>
              Todas las listas de {meta.label.toLowerCase()} en {d.nombre}, de la más a la menos votada
              {concejo ? "; a la derecha, las bancas que le tocan a cada una." : "."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className={`w-full border-collapse text-sm ${concejo ? "min-w-[640px]" : "min-w-[560px]"}`}>
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5 text-right">#</th>
                  <th scope="col" className="px-3 py-2.5">{cargo === "concejales" ? "Cabeza de lista" : "Candidato"}</th>
                  <th scope="col" className="px-3 py-2.5">Frente</th>
                  <th scope="col" className="px-3 py-2.5">Lista interna</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Votos</th>
                  <th scope="col" className="px-3 py-2.5 text-right">%</th>
                  {concejo ? <th scope="col" className="px-3 py-2.5 text-right">Bancas</th> : null}
                </tr>
              </thead>
              <tbody>
                {listas.map((l, i) => {
                  const bancas = concejo ? bancasDe(l) : 0;
                  const electoLista = bancas > 0 || (unico && r.electo && l.candidato === r.electo.candidato && l.votos === r.electo.votos);
                  return (
                    <tr
                      key={`${l.agrupacion}-${l.sub}-${l.lista ?? l.candidato}`}
                      className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                      style={electoLista ? { background: `color-mix(in oklab, ${ESPACIOS[l.espacio].color} 14%, transparent)` } : undefined}
                    >
                      <td className="px-3 py-2.5 text-right text-xs tabular-nums text-[var(--muted)]">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-semibold">{l.candidato}</span>
                        {l.lista ? <span className="ml-1.5 text-xs text-[var(--muted)]">lista {l.lista}</span> : null}
                        {electoLista && !concejo ? (
                          <span className="ml-2 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--primary)] uppercase">
                            Electo
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden className="size-2.5 rounded-full" style={{ background: ESPACIOS[l.espacio].color }} />
                          {l.agrupacion}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[var(--muted)]">{l.sub}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{nro(l.votos)}</td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums">{pct2(l.pct)}</td>
                      {concejo ? (
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{bancas > 0 ? bancas : <span className="font-normal text-[var(--muted)]">—</span>}</td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Porcentajes sobre los {nro(r.positivos)} votos positivos del departamento.</p>
        </CardContent>
      </Card>

      {concejo ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Quiénes son los concejales</CardTitle>
              <CardDescription>
                {nomina?.completa
                  ? "Nómina completa del Concejo Deliberante."
                  : nomina
                    ? "El Tribunal no publicó la nómina completa; estos son los que la prensa identificó."
                    : "No hay nombres publicados de los concejales de este departamento."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {nomina ? (
              <NominaConcejales nomina={nomina} departamento={d.nombre} />
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Las bancas de arriba salen de los votos oficiales: cada lista ocupa sus lugares en el orden en que se presentó. El
                Tribunal Electoral no publicó una planilla abierta con los nombres de los concejales proclamados.
              </p>
            )}
            {concejo.info.nota ? (
              <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)]">{concejo.info.nota}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card className="p-5">
        <Link
          href={`${BASE}/territorio/${slug}`}
          className="group flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
        >
          <span>
            Ver los resultados por distrito y mesa de {d.nombre} en las elecciones nacionales
            <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
              De las municipales no hay datos por mesa; las generales y legislativas sí.
            </span>
          </span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </Card>

      <NotaMunicipales fuente={m.fuente} fuenteNombre={m.fuenteNombre} cargo={cargo} />
    </div>
  );
}
