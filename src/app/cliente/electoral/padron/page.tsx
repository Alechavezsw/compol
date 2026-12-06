import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalesTable, type FilaLocal } from "@/components/electoral/locales-table";
import { NotaFuente } from "@/components/electoral/nota-fuente";
import { padronPor, mapaCircuitoADepto } from "@/lib/electoral/agg";
import { getEleccionesCompletas, getTerritorio } from "@/lib/electoral/data";
import { delta, fechaCorta, nro, pct1 } from "@/lib/electoral/format";
import { PROVINCIAL_2023 } from "@/lib/electoral/provincial-2023";

export const metadata: Metadata = { title: "Padrón" };

const BASE = "/cliente/electoral";

export default async function PadronPage() {
  const t = getTerritorio();
  // El balotaje usa el mismo padrón que las Generales 2023: no suma una columna.
  const elecciones = (await getEleccionesCompletas()).filter((e) => e.id !== "2023-balotaje");
  const depto = mapaCircuitoADepto(t);
  const circuitoPorId = new Map(t.circuitos.map((c) => [c.id, c]));

  const porEleccion = elecciones.map((e) => ({
    e,
    provincia: padronPor(e, () => "sj").get("sj")!,
    deptos: padronPor(e, (m) => depto.get(m[1]) ?? null),
  }));

  const primera = porEleccion.find((p) => p.e.id === "2021-generales") ?? porEleccion[0];
  const ultima = porEleccion[porEleccion.length - 1];
  const crecimiento = ultima.provincia.electores - primera.provincia.electores;
  const crecimientoPct = (crecimiento / primera.provincia.electores) * 100;
  const maxPadron = Math.max(...porEleccion.map((p) => p.provincia.electores));

  // Locales de votación de la última elección (la DINE los publica solo para 2025).
  const eUltima = ultima.e;
  const localesPorDepto = new Map<number, Set<number>>();
  const filasLocales = new Map<number, FilaLocal>();
  eUltima.mesas.forEach((m) => {
    if (m[4] < 0) return;
    const l = eUltima.locales[m[4]];
    const d = depto.get(m[1]);
    const c = circuitoPorId.get(m[1]);
    if (!l || d === undefined || !c) return;
    if (!localesPorDepto.has(d)) localesPorDepto.set(d, new Set());
    localesPorDepto.get(d)!.add(m[4]);
    const prev = filasLocales.get(m[4]);
    if (prev) {
      prev.mesas += 1;
      prev.electores += m[2];
    } else {
      const dep = t.departamentos.find((x) => x.id === d)!;
      filasLocales.set(m[4], {
        id: `${eUltima.id}-${m[4]}`,
        nombre: l.nombre,
        direccion: l.direccion,
        localidad: l.localidad,
        depto: dep.nombre,
        deptoSlug: dep.slug,
        circuito: c.nombre || `Circuito ${c.id}`,
        mesas: 1,
        electores: m[2],
      });
    }
  });
  const locales = [...filasLocales.values()].sort((a, b) => a.depto.localeCompare(b.depto, "es") || a.nombre.localeCompare(b.nombre, "es"));

  const filas = t.departamentos
    .map((d) => {
      const serie = porEleccion.map((p) => p.deptos.get(d.id)?.electores ?? null);
      const ini = porEleccion.find((p) => p === primera)?.deptos.get(d.id)?.electores ?? 0;
      const fin = ultima.deptos.get(d.id);
      return {
        d,
        serie,
        delta: (fin?.electores ?? 0) - ini,
        deltaPct: ini ? (((fin?.electores ?? 0) - ini) / ini) * 100 : null,
        mesas: fin?.mesas ?? 0,
        electores: fin?.electores ?? 0,
        porMesa: fin && fin.mesas ? fin.electores / fin.mesas : null,
        locales: localesPorDepto.get(d.id)?.size ?? 0,
        peso: (((fin?.electores ?? 0) / ultima.provincia.electores) * 100),
      };
    })
    .sort((a, b) => b.electores - a.electores);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Padrón {ultima.e.nombre}</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(ultima.provincia.electores)}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">electores en {nro(ultima.provincia.mesas)} mesas</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Crecimiento desde {primera.e.nombre}</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{delta(crecimiento)}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">{pct1(crecimientoPct)} más electores</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Electores por mesa</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">
            {nro(Math.round(ultima.provincia.electores / ultima.provincia.mesas))}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">promedio provincial en {fechaCorta(ultima.e.fecha)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-[var(--muted)]">Locales de votación</p>
          <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(locales.length)}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">en {t.circuitos.length} distritos (circuitos)</p>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Evolución del padrón</CardTitle>
            <CardDescription>Electores empadronados según las mesas de cada elección.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {porEleccion.map((p, i) => {
              const anterior = i > 0 ? porEleccion[i - 1].provincia.electores : null;
              return (
                <li key={p.e.id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <p className="font-semibold">
                      {p.e.nombre} <span className="font-normal text-[var(--muted)]">· {fechaCorta(p.e.fecha)}</span>
                    </p>
                    <p className="tabular-nums">
                      <span className="font-semibold">{nro(p.provincia.electores)}</span>
                      {anterior !== null ? (
                        <span className="ml-2 text-xs text-[var(--muted)]">{delta(p.provincia.electores - anterior)} vs. anterior</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--accent)]"
                      style={{ width: `${(p.provincia.electores / maxPadron) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-[var(--muted)]">
            El Tribunal Electoral Provincial informó {nro(PROVINCIAL_2023.electoresRegistrados)} electores registrados para las provinciales del 2 de julio de 2023 y{" "}
            <a
              href="https://www.diariodecuyo.com.ar/politica/620-823-personas-estan-en-condiciones-de-votar-en-san-juan-el-ranking-con-los-departamentos-que-tienen-mas-electores-1790763.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
            >
              620.823 para octubre de 2025
              <ExternalLink className="size-3" />
            </a>
            ; la suma de las mesas del escrutinio provisorio da {nro(ultima.provincia.electores)}.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Padrón por departamento</CardTitle>
            <CardDescription>
              Electores en cada elección y variación entre {primera.e.nombre} y {ultima.e.nombre}. Ordenado por padrón actual.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                  <th scope="col" className="px-3 py-2.5">Departamento</th>
                  {porEleccion.map((p) => (
                    <th key={p.e.id} scope="col" className="px-3 py-2.5 text-right">{p.e.nombre}</th>
                  ))}
                  <th scope="col" className="px-3 py-2.5 text-right">Variación</th>
                  <th scope="col" className="px-3 py-2.5 text-right">% provincia</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Mesas</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Elec./mesa</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Locales</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.d.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                      <Link href={`${BASE}/territorio/${f.d.slug}`} className="hover:text-[var(--primary)] hover:underline">
                        {f.d.nombre}
                      </Link>
                    </th>
                    {f.serie.map((v, i) => (
                      <td key={porEleccion[i].e.id} className="px-3 py-2.5 text-right tabular-nums">{nro(v)}</td>
                    ))}
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span className={f.delta < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}>{delta(f.delta)}</span>
                      <span className="block text-[11px] text-[var(--muted)]">{pct1(f.deltaPct)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--muted)]">{pct1(f.peso)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.mesas)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.porMesa === null ? null : Math.round(f.porMesa))}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.locales)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border)] font-semibold">
                  <th scope="row" className="px-3 py-2.5 text-left">San Juan</th>
                  {porEleccion.map((p) => (
                    <td key={p.e.id} className="px-3 py-2.5 text-right tabular-nums">{nro(p.provincia.electores)}</td>
                  ))}
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {delta(crecimiento)}
                    <span className="block text-[11px] font-normal text-[var(--muted)]">{pct1(crecimientoPct)}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">100 %</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nro(ultima.provincia.mesas)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nro(Math.round(ultima.provincia.electores / ultima.provincia.mesas))}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nro(locales.length)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Dónde se vota</CardTitle>
            <CardDescription>
              Locales de votación de {ultima.e.nombre} con sus mesas y electores. Tocá el departamento para ver sus distritos.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <LocalesTable filas={locales} />
        </CardContent>
      </Card>

      <NotaFuente eleccion={ultima.e} />
    </div>
  );
}
