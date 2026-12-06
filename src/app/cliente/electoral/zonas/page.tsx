import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "lucide-react";
import { DistribucionClases, FiltrosCircuitos, KpisZonas, TablaZonas } from "@/components/electoral/zonas";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTerritorio } from "@/lib/electoral/data";
import { fechaCorta, pct1 } from "@/lib/electoral/format";
import { cargarZonas } from "@/lib/electoral/zonas-data";
import { filtrarZonas, leerFiltrosZonas, ordenarZonas } from "@/lib/electoral/zonas";

export const metadata: Metadata = { title: "Zonas" };

const BASE = "/cliente/electoral";
/** Filas que se muestran de entrada en la tabla de circuitos (hay cientos: «ver todos» las despliega). */
const LIMITE = 40;

export default async function ZonasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = getTerritorio();
  const sp = await searchParams;
  const filtros = leerFiltrosZonas(
    sp,
    t.departamentos.map((d) => d.slug),
  );
  const a = await cargarZonas();
  const ultima = a.elecciones[a.elecciones.length - 1];

  const deptosOrdenados = ordenarZonas(a.deptos, "cercanos");
  const circuitos = ordenarZonas(filtrarZonas(a.circuitos, filtros), filtros.orden);
  const visibles = filtros.todos ? circuitos : circuitos.slice(0, LIMITE);

  // Los mismos filtros, para armar el enlace «ver todos» sin perder el recorte.
  const q = new URLSearchParams();
  if (filtros.depto) q.set("depto", filtros.depto);
  if (filtros.clase !== "todas") q.set("clase", filtros.clase);
  if (filtros.orden !== "cercanos") q.set("orden", filtros.orden);
  q.set("todos", "1");

  return (
    <div className="space-y-6">
      <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
        <p>
          <strong className="font-semibold text-[var(--foreground)]">Dónde hay votos en juego.</strong> Compara {a.elecciones.map((e) => e.label).join(", ")} (diputados
          nacionales) departamento por departamento y circuito por circuito. «Votos para dar vuelta» es cuántos votantes tendrían que pasar del primero al segundo
          espacio para invertir el resultado de {ultima ? `${ultima.label} (${fechaCorta(ultima.fecha)})` : "la última elección"}; «movimiento» es el porcentaje del electorado
          que cambió de espacio entre una elección y la siguiente, en promedio. Describe lo que pasó, no lo que va a pasar.
        </p>
      </aside>

      <KpisZonas
        provincia={a.provincia}
        bandasDeptos={a.bandasDeptos}
        totalDeptos={a.deptos.length}
        clases={a.clasesCircuitos}
        padron={a.padronCircuitos}
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Departamentos: del más cercano a cambiar al más definido</CardTitle>
            <CardDescription>
              Ordenados por la cantidad de votos que hacen falta para dar vuelta el resultado. Los puntos de color muestran quién lideró en cada elección, de la más antigua a la
              más reciente.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <TablaZonas zonas={deptosOrdenados} nivel="departamento" movimientoPromedio={a.movimientoMedio} />
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cómo se reparte el padrón</CardTitle>
              <CardDescription>Los {a.circuitos.length} circuitos de la provincia, según su clase.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <DistribucionClases clases={a.clasesCircuitos} padron={a.padronCircuitos} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Lectura rápida</CardTitle>
              <CardDescription>Lo que sale de comparar las tres elecciones.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm leading-relaxed">
              {lecturas(a).map((l) => (
                <li key={l} className="flex gap-2">
                  <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--primary)]" />
                  {l}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Circuitos</CardTitle>
            <CardDescription>
              Filtrá por departamento o por clase para ver dónde se concentran los circuitos pendulares. Cada circuito abre su detalle mesa por mesa.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <FiltrosCircuitos filtros={filtros} deptos={t.departamentos} total={a.circuitos.length} mostrados={circuitos.length} />
          <TablaZonas zonas={visibles} nivel="circuito" movimientoPromedio={a.movimientoMedio} />
          {!filtros.todos && circuitos.length > LIMITE ? (
            <p className="text-sm">
              Se muestran {LIMITE} de {circuitos.length}.{" "}
              <Link href={`${BASE}/zonas?${q.toString()}`} className="font-semibold text-[var(--primary)] hover:underline">
                Ver todos
              </Link>
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed text-[var(--muted)]">
            El favorito es el espacio con más votos entre peronismo, Juntos / Orreguismo, La Libertad Avanza e izquierda; «otros» no se toma como favorito. En los circuitos
            chicos una diferencia de unos pocos votos cambia la clase. La clasificación en espacios es propia y orientativa.
          </p>
        </CardContent>
      </Card>

      <NotaFuente />
    </div>
  );
}

/** Frases calculadas a partir del análisis (no hay texto fijo con cifras). */
function lecturas(a: Awaited<ReturnType<typeof cargarZonas>>): string[] {
  const out: string[] = [];
  const total = a.padronCircuitos;
  const c = a.clasesCircuitos;
  const enJuego = c.disputado.electores + c.pendular.electores;
  if (total > 0) {
    out.push(
      `${pct1((enJuego / total) * 100)} del padrón vive en circuitos disputados o pendulares (${c.disputado.zonas + c.pendular.zonas} de ${a.circuitos.length}); ${pct1((c.bastion.electores / total) * 100)} en bastiones.`,
    );
  }
  const masCercano = a.deptos[0] ? [...a.deptos].sort((x, y) => x.paraDarVuelta - y.paraDarVuelta)[0] : null;
  if (masCercano) {
    out.push(
      `${masCercano.nombre} es el departamento más cerca de cambiar de espacio: bastarían ${masCercano.paraDarVuelta.toLocaleString("es-AR")} votos para dar vuelta la última elección.`,
    );
  }
  const cambiaron = a.deptos.filter((d) => d.cambiosDeLider > 0);
  if (a.deptos.length) {
    out.push(
      cambiaron.length === 0
        ? "Ningún departamento cambió de espacio líder entre las elecciones comparadas."
        : `${cambiaron.length} de ${a.deptos.length} departamentos cambiaron de espacio líder al menos una vez entre las elecciones comparadas.`,
    );
  }
  const movedizo = [...a.deptos].filter((d) => d.movimiento !== null).sort((x, y) => (y.movimiento ?? 0) - (x.movimiento ?? 0))[0];
  if (movedizo && movedizo.movimiento !== null) {
    out.push(
      `${movedizo.nombre} fue donde más se movió el voto entre elecciones (en promedio ${pct1(movedizo.movimiento).replace(" %", " pp")} del electorado por cambio de elección).`,
    );
  }
  return out;
}
