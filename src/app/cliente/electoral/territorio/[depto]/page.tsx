import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectorEleccion } from "@/components/electoral/pickers";
import { ResumenKpis } from "@/components/electoral/kpis";
import { PartyBars } from "@/components/electoral/party-bars";
import { TablaResultados } from "@/components/electoral/tabla-resultados";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import { Migas } from "@/components/electoral/migas";
import { HistorialTerritorio } from "@/components/electoral/historial-territorio";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { resumenDeDepartamento, resumenPorCircuito } from "@/lib/electoral/agg";
import {
  getCircuitosDe,
  getDepartamentoPorSlug,
  getEleccion,
  getEleccionesCompletas,
  getIndice,
  getMunicipales,
  getTerritorio,
} from "@/lib/electoral/data";
import { fechaLarga, pct1, puntos } from "@/lib/electoral/format";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { GRAN_SAN_JUAN, mapaDeUbicacion } from "@/lib/electoral/mapa";
import { INTENDENTES_2023, resumirMunicipal } from "@/lib/electoral/municipales";
import { leerSeleccion, querySeleccion } from "@/lib/electoral/params";
import { filaDeResumen } from "@/lib/electoral/tabla";

const BASE = "/cliente/electoral";

export async function generateMetadata({ params }: { params: Promise<{ depto: string }> }): Promise<Metadata> {
  const { depto } = await params;
  const d = getDepartamentoPorSlug(depto);
  return { title: d ? d.nombre : "Departamento" };
}

export default async function DepartamentoPage({
  params,
  searchParams,
}: {
  params: Promise<{ depto: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { depto: slug } = await params;
  const d = getDepartamentoPorSlug(slug);
  if (!d) notFound();

  const indice = getIndice();
  const sel = leerSeleccion(await searchParams, indice);
  const e = await getEleccion(sel.eleccion);
  const cargo = e?.cargos.find((c) => c.id === sel.cargo);
  if (!e || !cargo) notFound();

  const t = getTerritorio();
  const resumen = resumenDeDepartamento(e, sel.cargo, t, d.id);
  if (!resumen) notFound();
  const porCircuito = resumenPorCircuito(e, sel.cargo, t, d.id);
  const query = querySeleccion(e.id, sel.cargo);
  const basePath = `${BASE}/territorio/${d.slug}`;

  const filas = getCircuitosDe(d.id).flatMap((c) => {
    const r = porCircuito.get(c.id);
    return r
      ? [
          filaDeResumen(
            { id: c.id, href: `${basePath}/${encodeURIComponent(c.id)}${query}`, nombre: c.nombre || `Circuito ${c.id}`, sub: `Circuito ${c.id}` },
            r,
            cargo,
          ),
        ]
      : [];
  });

  const elecciones = await getEleccionesCompletas();
  const ubicacion = mapaDeUbicacion(t, d.slug, (s) => `${BASE}/territorio/${s}${query}`);
  const municipales = await getMunicipales();
  const dmun = municipales.departamentos[d.slug];
  const rInt = dmun ? resumirMunicipal(dmun.intendente) : null;
  const intendente = INTENDENTES_2023[d.slug] ?? rInt?.electo?.candidato;

  return (
    <div className="space-y-6">
      <Migas
        items={[
          { label: "San Juan", href: `${BASE}${query}` },
          { label: d.nombre },
        ]}
      />
      <SelectorEleccion indice={indice} eleccion={e.id} cargo={sel.cargo} basePath={basePath} />

      <div>
        <h2 className="display text-[26px] leading-tight">Departamento {d.nombre}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {e.nombre} · {cargo.label} · {fechaLarga(e.fecha)} · {filas.length} distritos (circuitos)
        </p>
      </div>

      <ResumenKpis resumen={resumen} alcance={`el departamento ${d.nombre}`} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Resultado del departamento</CardTitle>
                <CardDescription>Votos por agrupación en {d.nombre}.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <PartyBars resumen={resumen} />
            </CardContent>
          </Card>

          {rInt?.ganadora ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Intendencia 2023</CardTitle>
                  <CardDescription>Elecciones municipales del 14 de mayo de 2023.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <p className="display flex items-center gap-2 text-[22px] leading-tight">
                  <span aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ background: ESPACIOS[rInt.ganadora.espacio].color }} />
                  {intendente}
                </p>
                <p className="mt-1.5 text-xs text-[var(--muted)]">
                  {rInt.ganadora.corto} · {pct1(rInt.ganadora.pct)}
                  {rInt.margen !== null && rInt.segunda ? ` · ${puntos(rInt.margen)} sobre ${rInt.segunda.corto}` : ""}
                </p>
                <Link
                  href={`${BASE}/municipales/${d.slug}`}
                  className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:underline"
                >
                  Ver intendente, concejales y diputados
                  <ArrowRight className="size-3.5" />
                </Link>
              </CardContent>
            </Card>
          ) : null}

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
                destacado={d.slug}
                detalle={false}
                vistaInicial={GRAN_SAN_JUAN.includes(d.slug) ? "gran" : "provincia"}
                ariaLabel={`Ubicación de ${d.nombre} en la provincia de San Juan`}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Por distrito</CardTitle>
              <CardDescription>Circuitos electorales de {d.nombre}. Tocá uno para ver sus mesas.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TablaResultados
              filas={filas}
              partidos={cargo.partidos.map((p) => ({ corto: p.corto, color: p.color }))}
              entidad="Distrito"
              ordenInicial={{ col: "electores", dir: "desc" }}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Historial de {d.nombre}</CardTitle>
            <CardDescription>
              Cómo votó el departamento en cada elección (porcentaje sobre votos positivos, agrupado por espacio político).
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <HistorialTerritorio
            elecciones={elecciones}
            t={t}
            alcance={{ tipo: "depto", id: d.id, slug: d.slug }}
            cargoPreferido="diputados"
          />
        </CardContent>
      </Card>

      <NotaFuente eleccion={sel.item} />
    </div>
  );
}
