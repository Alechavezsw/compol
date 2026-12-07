import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectorEleccion } from "@/components/electoral/pickers";
import { ResumenKpis } from "@/components/electoral/kpis";
import { PartyBars } from "@/components/electoral/party-bars";
import { TablaResultados } from "@/components/electoral/tabla-resultados";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import { Migas } from "@/components/electoral/migas";
import { HistorialTerritorio } from "@/components/electoral/historial-territorio";
import { mesasDeCircuito, resumenDeCircuito } from "@/lib/electoral/agg";
import {
  getCircuito,
  getDepartamentoPorSlug,
  getEleccion,
  getEleccionesCompletas,
  getIndice,
  getTerritorio,
} from "@/lib/electoral/data";
import { fechaLarga, nro } from "@/lib/electoral/format";
import { leerSeleccion, querySeleccion } from "@/lib/electoral/params";
import { filaDeMesa } from "@/lib/electoral/tabla";

const BASE = "/cliente/electoral";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ depto: string; circuito: string }>;
}): Promise<Metadata> {
  const { circuito } = await params;
  const c = getCircuito(decodeURIComponent(circuito));
  return { title: c ? `${c.nombre || `Circuito ${c.id}`}` : "Distrito" };
}

export default async function CircuitoPage({
  params,
  searchParams,
}: {
  params: Promise<{ depto: string; circuito: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { depto: slug, circuito: circuitoParam } = await params;
  const d = getDepartamentoPorSlug(slug);
  const c = getCircuito(decodeURIComponent(circuitoParam));
  // El circuito tiene que pertenecer al departamento de la URL.
  if (!d || !c || c.depto !== d.id) notFound();

  const indice = getIndice();
  const sel = leerSeleccion(await searchParams, indice);
  const e = await getEleccion(sel.eleccion);
  const cargo = e?.cargos.find((x) => x.id === sel.cargo);
  if (!e || !cargo) notFound();

  const t = getTerritorio();
  const resumen = resumenDeCircuito(e, sel.cargo, c.id);
  if (!resumen) notFound();
  const mesas = mesasDeCircuito(e, sel.cargo, c.id);
  const query = querySeleccion(e.id, sel.cargo);
  const basePath = `${BASE}/territorio/${d.slug}/${encodeURIComponent(c.id)}`;
  const nombre = c.nombre || `Circuito ${c.id}`;

  // Locales de votación (la DINE los publica solo para 2025): mesas y electores de cada uno.
  const locales = new Map<number, { nombre: string; direccion: string; localidad: string; mesas: number; electores: number }>();
  e.mesas.forEach((m) => {
    if (m[1] !== c.id || m[4] < 0) return;
    const l = e.locales[m[4]];
    if (!l) return;
    const prev = locales.get(m[4]) ?? { nombre: l.nombre, direccion: l.direccion, localidad: l.localidad, mesas: 0, electores: 0 };
    prev.mesas += 1;
    prev.electores += m[2];
    locales.set(m[4], prev);
  });

  const elecciones = await getEleccionesCompletas();

  return (
    <div className="space-y-6">
      <Migas
        items={[
          { label: "San Juan", href: `${BASE}${query}` },
          { label: d.nombre, href: `${BASE}/territorio/${d.slug}${query}` },
          { label: nombre },
        ]}
      />
      <SelectorEleccion indice={indice} eleccion={e.id} cargo={sel.cargo} basePath={basePath} />

      <div>
        <h2 className="display text-[26px] leading-tight">
          {nombre} <span className="text-[var(--muted)]">· circuito {c.id}</span>
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {d.nombre} · {e.nombre} · {cargo.label} · {fechaLarga(e.fecha)} · {nro(mesas.length)} mesas
        </p>
      </div>

      <ResumenKpis resumen={resumen} alcance={`el distrito ${nombre}`} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Resultado del distrito</CardTitle>
                <CardDescription>Votos por agrupación en {nombre}.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <PartyBars resumen={resumen} />
            </CardContent>
          </Card>

          {locales.size ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Locales de votación</CardTitle>
                  <CardDescription>Dónde se votó en {e.nombre}.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {[...locales.values()].map((l) => (
                    <li key={l.nombre + l.direccion} className="flex gap-3 text-sm">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
                      <div className="min-w-0">
                        <p className="font-semibold">{l.nombre}</p>
                        <p className="text-xs text-[var(--muted)]">
                          {l.direccion}
                          {l.localidad ? ` · ${l.localidad}` : ""}
                        </p>
                        <p className="text-xs text-[var(--muted)]">
                          {nro(l.mesas)} mesas · {nro(l.electores)} electores
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mesa por mesa</CardTitle>
              <CardDescription>
                Resultado de cada mesa de {nombre}. Los números de mesa no se pueden comparar entre elecciones.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TablaResultados
              filas={mesas.map(filaDeMesa)}
              partidos={cargo.partidos.map((p) => ({ corto: p.corto, color: p.color }))}
              entidad="Mesa"
              mostrarMesas={false}
              ordenInicial={{ col: "nombre", dir: "asc" }}
              etiquetaBuscador="Buscar mesa o escuela…"
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Historial de {nombre}</CardTitle>
            <CardDescription>
              El circuito se mantiene igual entre elecciones, así que se puede comparar su evolución.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <HistorialTerritorio elecciones={elecciones} t={t} alcance={{ tipo: "circuito", id: c.id }} cargoPreferido="diputados" />
        </CardContent>
      </Card>

      <NotaFuente eleccion={sel.item} />
    </div>
  );
}
