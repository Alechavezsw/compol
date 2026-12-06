import type { Metadata } from "next";
import { Info, ShieldAlert } from "lucide-react";
import { MapaSanJuan } from "@/components/electoral/mapa-san-juan";
import { PreguntaProyeccion } from "@/components/electoral/pregunta-proyeccion";
import { FormularioEscenario } from "@/components/electoral/proyeccion-form";
import { BarrasProvincia, KpisProyeccion, ListaHallazgos } from "@/components/electoral/proyeccion-resumen";
import { CalibracionProyeccion, TablaProyeccion } from "@/components/electoral/proyeccion-tabla";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { fechaLarga } from "@/lib/electoral/format";
import { mapaDeProyeccion } from "@/lib/electoral/mapa";
import { armarEscenario } from "@/lib/electoral/proyeccion-data";
import { aQuery, leerParams } from "@/lib/electoral/proyeccion-params";

export const metadata: Metadata = { title: "Proyecciones" };

const BASE = "/cliente/electoral";

const SUGERENCIAS = [
  "¿Dónde se define la elección?",
  "¿Qué tan confiable es esta proyección?",
  "¿Qué Concejos cambian de mayoría?",
  "¿En qué se aleja la encuesta de la historia?",
  "¿Cómo queda Capital?",
];

export default async function ProyeccionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = leerParams(await searchParams);
  const esc = await armarEscenario(params);
  const { proyeccion: p } = esc;
  // Los parámetros efectivos (con «auto» ya resuelto): es lo que lee la IA y lo que se comparte.
  const query = aQuery({ ...params, enc: params.enc === "auto" ? esc.fuenteActiva : params.enc });
  const mapa = mapaDeProyeccion(p, (slug) => `${BASE}/territorio/${slug}`);
  const conModelo = isGeminiConfigured();
  const hoy = p.hoy;

  return (
    <div className="space-y-6">
      <Notice tone="warning" icon={<ShieldAlert />}>
        <strong className="font-semibold">Estimación orientativa, no un pronóstico.</strong> Combina los resultados de 2021 a 2025 con las encuestas que
        elijas y mide su propio margen de error; no modela candidatos, alianzas ni internas del sistema de lemas. Las cifras de bancas y de los libertarios
        en elecciones locales requieren especial cautela (ver los avisos).
      </Notice>

      {esc.avisos.map((a) => (
        <Notice key={a} tone="primary" icon={<Info />}>
          {a}
        </Notice>
      ))}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Escenario</CardTitle>
            <CardDescription>
              Elegí qué encuesta se suma a la historia y probá escenarios. Todo se recalcula con las mismas reglas y queda en la URL.
            </CardDescription>
          </div>
          <Badge tone="primary">Cálculo del {fechaLarga(hoy)}</Badge>
        </CardHeader>
        <CardContent>
          <FormularioEscenario params={params} activa={esc.fuenteActiva} fuentes={esc.fuentes} basePath={`${BASE}/proyecciones`} />
          {esc.mapeo ? (
            <details className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs text-[var(--muted)]">
              <summary className="cursor-pointer text-sm font-semibold text-[var(--foreground)]">Cómo se interpretó la encuesta propia</summary>
              <p className="mt-2">
                Cada opción de respuesta se asignó a un espacio por su nombre. Si alguna quedó mal clasificada, ajustá el texto de la opción en la encuesta o cargá los
                porcentajes a mano.
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {esc.mapeo.map((m) => (
                  <li key={m.opcion} className="flex justify-between gap-3">
                    <span className="truncate" title={m.opcion}>
                      {m.opcion}
                    </span>
                    <span className="shrink-0 font-medium text-[var(--foreground)]">
                      {m.clase === null ? "sin asignar" : m.clase === "indeciso" ? "sin voto definido" : m.clase} · {m.casos}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </CardContent>
      </Card>

      <KpisProyeccion p={p} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mapa de la proyección</CardTitle>
              <CardDescription>Color: espacio favorito. Intensidad: probabilidad de que gane (los más claros son los más disputados).</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MapaSanJuan datos={mapa.datos} leyenda={mapa.leyenda} ariaLabel="Mapa de San Juan: espacio favorito en cada departamento según la proyección" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Total provincial</CardTitle>
              <CardDescription>Proyección contra la última elección, con la probabilidad de ganar de cada espacio.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarrasProvincia p={p} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Comparaciones y alertas</CardTitle>
            <CardDescription>Se calculan directamente del modelo: son las mismas cifras que lee la IA.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ListaHallazgos hallazgos={esc.hallazgos} />
        </CardContent>
      </Card>

      <PreguntaProyeccion query={query} conModelo={conModelo} sugerencias={SUGERENCIAS} />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Departamento por departamento</CardTitle>
            <CardDescription>
              De los más disputados a los más definidos. Debajo de cada porcentaje, el cambio respecto de {p.ultimaEleccion?.label ?? "la última elección"}.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <TablaProyeccion p={p} />
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--muted)]">
            Las bancas se reparten por D&apos;Hondt entre los espacios con los porcentajes proyectados (sin contar «otros»); el sistema real reparte entre frentes y listas, así
            que es una aproximación. «Cambia» marca los departamentos donde el favorito no es el espacio del intendente electo en 2023.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Calibración: qué tan confiable es</CardTitle>
            <CardDescription>El margen de error del modelo sale de predecir elecciones pasadas y de comparar las encuestas públicas con lo que pasó.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <CalibracionProyeccion p={p} cal={esc.calibracion} />
        </CardContent>
      </Card>

      <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
        <div className="space-y-1.5">
          <p>
            <strong className="font-semibold text-[var(--foreground)]">Cómo se calcula.</strong> La base de cada departamento es un promedio ponderado de las elecciones
            nacionales de 2021, 2023 y 2025 y las municipales de 2023 (las más recientes pesan más). Se trabaja con la ventaja entre peronismo y Juntos / Orreguismo y,
            aparte, con libertarios, izquierda y otros, para que los dos grandes se muevan en sentido opuesto.
          </p>
          <p>
            Una encuesta se suma por ponderación de varianzas: pesa más cuanto más casos y más reciente es, y siempre menos de lo que sugiere su margen de muestreo, porque se
            le agrega el error típico de las encuestas públicas. Los indecisos no se reparten: el modelo trabaja con quienes ya definieron su voto. Con {p.simulaciones.toLocaleString("es-AR")}{" "}
            simulaciones (semilla fija, el mismo escenario da siempre lo mismo) se obtienen las probabilidades.
          </p>
          <p>
            Qué no hace: no conoce a los candidatos de 2027, no modela alianzas ni internas, mezcla elecciones de distinto tipo (en las municipales de 2023 el peronismo rindió
            más que en las nacionales) y se calibra con apenas tres elecciones. Usala para comparar escenarios y detectar riesgos, no para dar un resultado como hecho.
          </p>
        </div>
      </aside>
    </div>
  );
}
