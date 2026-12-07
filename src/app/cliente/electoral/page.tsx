import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectorEleccion } from "@/components/electoral/pickers";
import { ResumenKpis } from "@/components/electoral/kpis";
import { PartyBars } from "@/components/electoral/party-bars";
import { TablaResultados } from "@/components/electoral/tabla-resultados";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { VistaProvincial } from "@/components/electoral/vista-provincial";
import { resumenPorDepartamento, resumenProvincia } from "@/lib/electoral/agg";
import { getEleccion, getIndice, getTerritorio } from "@/lib/electoral/data";
import { fechaLarga } from "@/lib/electoral/format";
import { mapaDeResultados } from "@/lib/electoral/mapa";
import { ELECCION_PROVINCIAL, leerSeleccion, querySeleccion } from "@/lib/electoral/params";
import { filaDeResumen } from "@/lib/electoral/tabla";

export const metadata: Metadata = { title: "Resultados" };

const BASE = "/cliente/electoral";

export default async function ElectoralResultadosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const indice = getIndice();
  const sel = leerSeleccion(await searchParams, indice, { permitirProvincial: true });

  const selector = (
    <SelectorEleccion
      indice={indice}
      eleccion={sel.eleccion}
      cargo={sel.cargo}
      basePath={BASE}
      incluirProvincial
    />
  );

  if (sel.eleccion === ELECCION_PROVINCIAL) {
    return (
      <div className="space-y-6">
        {selector}
        <VistaProvincial territorio={getTerritorio()} />
      </div>
    );
  }

  const e = await getEleccion(sel.eleccion);
  const cargo = e?.cargos.find((c) => c.id === sel.cargo);
  if (!e || !cargo) notFound();

  const t = getTerritorio();
  const provincia = resumenProvincia(e, sel.cargo);
  if (!provincia) notFound();
  const deptos = resumenPorDepartamento(e, sel.cargo, t);
  const query = querySeleccion(e.id, sel.cargo);
  const mapa = mapaDeResultados(t, deptos, (slug) => `${BASE}/territorio/${slug}${query}`);

  const filas = t.departamentos.flatMap((d) => {
    const r = deptos.get(d.id);
    return r
      ? [filaDeResumen({ id: d.slug, href: `${BASE}/territorio/${d.slug}${query}`, nombre: d.nombre }, r, cargo)]
      : [];
  });

  return (
    <div className="space-y-6">
      {selector}

      <div>
        <h2 className="display text-[26px] leading-tight">
          San Juan · {e.nombre}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {cargo.label} · {fechaLarga(e.fecha)} · {e.recuento}
        </p>
      </div>

      <ResumenKpis resumen={provincia} alcance="la provincia" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Resultado provincial</CardTitle>
                <CardDescription>Votos por agrupación en toda la provincia.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <PartyBars resumen={provincia} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Mapa de San Juan</CardTitle>
                <CardDescription>
                  Cada departamento con el color de quien ganó; más intenso, más diferencia.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <MapaSanJuan
                datos={mapa.datos}
                leyenda={mapa.leyenda}
                ariaLabel={`Mapa de San Juan: ganador de ${cargo.label} por departamento`}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Por departamento</CardTitle>
              <CardDescription>
                Tocá un departamento para ver sus distritos y mesas.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TablaResultados
              filas={filas}
              partidos={cargo.partidos.map((p) => ({ corto: p.corto, color: p.color }))}
              entidad="Departamento"
              ordenInicial={{ col: "electores", dir: "desc" }}
            />
          </CardContent>
        </Card>
      </div>

      <NotaFuente eleccion={sel.item} />
    </div>
  );
}
