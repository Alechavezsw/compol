import Form from "next/form";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/field";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { fechaCorta, nro, pct1 } from "@/lib/electoral/format";
import {
  CLASES,
  CLASE_INFO,
  ORDENES,
  ORDEN_LABEL,
  type Banda,
  type ClaseZona,
  type FiltrosZonas,
  type ResumenClases,
  type ResumenProvincial,
  type Zona,
} from "@/lib/electoral/zonas";
import type { EspacioKey } from "@/lib/electoral/types";
import { cn } from "@/lib/utils";

const BASE = "/cliente/electoral";
const pp = (v: number | null | undefined) => pct1(v).replace(" %", " pp");
const porcentaje = (parte: number, total: number) => (total > 0 ? (parte / total) * 100 : 0);

const TONO_CLASE: Record<ClaseZona, Tone> = { disputado: "danger", pendular: "warning", inclinado: "neutral", bastion: "primary" };

export function BadgeClase({ clase }: { clase: ClaseZona }) {
  return (
    <Badge tone={TONO_CLASE[clase]} title={CLASE_INFO[clase].detalle}>
      {CLASE_INFO[clase].label}
    </Badge>
  );
}

function Punto({ espacio }: { espacio: EspacioKey }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: ESPACIOS[espacio].color }} />;
}

/** Un punto de color por elección (quién lideró); al pasar el cursor, el reparto de ese año. */
export function HistoriaDePuntos({ zona }: { zona: Zona }) {
  const resumen = zona.serie
    .map((p) => `${p.label}: ${ESPACIOS[p.lider].label} ${pct1(p.pct[p.lider])}`)
    .join("; ");
  return (
    <ol aria-label={`Quién lideró en cada elección. ${resumen}`} className="flex items-center gap-1">
      {zona.serie.map((p) => (
        <li
          key={p.eleccion}
          title={`${p.label} (${fechaCorta(p.fecha)}): ${ESPACIOS[p.lider].label} ${pct1(p.pct[p.lider])}, ventaja de ${pp(p.margen)}`}
          className="size-4 rounded-full border border-[var(--surface)] shadow-[0_0_0_1px_var(--border)]"
          style={{ background: ESPACIOS[p.lider].color }}
        />
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- indicadores

export function KpisZonas({
  provincia,
  bandasDeptos,
  totalDeptos,
  clases,
  padron,
}: {
  provincia: ResumenProvincial | null;
  bandasDeptos: Banda[];
  totalDeptos: number;
  clases: ResumenClases;
  padron: number;
}) {
  const cerca = bandasDeptos.find((b) => b.hasta === 5);
  const enJuego = clases.disputado.electores + clases.pendular.electores;
  const zonasEnJuego = clases.disputado.zonas + clases.pendular.zonas;
  return (
    <section aria-label="Indicadores de zonas" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Para dar vuelta la provincia</p>
        {provincia ? (
          <>
            <p className="display mt-3 text-[30px] leading-none tabular-nums">{nro(provincia.paraDarVuelta)}</p>
            <p className="mt-2 text-xs text-[var(--muted)]">
              votos que {ESPACIOS[provincia.lider].label} tendría que ceder a {ESPACIOS[provincia.segundo].label}: ventaja de {nro(provincia.ventaja)} votos (
              {pp(provincia.margen)}) en la última elección.
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">Sin datos.</p>
        )}
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Departamentos a menos de 5 puntos</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="display text-[30px] leading-none tabular-nums">{cerca?.zonas ?? 0}</span>
          <span className="text-sm text-[var(--muted)]">de {totalDeptos}</span>
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Con la ventaja del primero sobre el segundo en la última elección; a menos de 10 puntos hay {bandasDeptos.find((b) => b.hasta === 10)?.zonas ?? 0}.
        </p>
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Circuitos en juego</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="display text-[30px] leading-none tabular-nums">{nro(zonasEnJuego)}</span>
          <span className="text-sm text-[var(--muted)]">{pct1(porcentaje(enJuego, padron))} del padrón</span>
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {clases.disputado.zonas} disputados y {clases.pendular.zonas} pendulares: los que cambiaron de espacio o están a menos de 5 puntos.
        </p>
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Bastiones</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="display text-[30px] leading-none tabular-nums">{nro(clases.bastion.zonas)}</span>
          <span className="text-sm text-[var(--muted)]">{pct1(porcentaje(clases.bastion.electores, padron))} del padrón</span>
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">Circuitos con el mismo líder en todas las elecciones y 15 puntos o más de ventaja.</p>
      </Card>
    </section>
  );
}

/** Reparto del padrón entre las cuatro clases (barra apilada y detalle). */
export function DistribucionClases({ clases, padron }: { clases: ResumenClases; padron: number }) {
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-[var(--surface-2)]" role="img" aria-label="Reparto del padrón por clase de circuito">
        {CLASES.map((c) => (
          <span
            key={c}
            title={`${CLASE_INFO[c].label}: ${pct1(porcentaje(clases[c].electores, padron))} del padrón`}
            className={cn(
              "h-full",
              c === "disputado" && "bg-[var(--danger)]",
              c === "pendular" && "bg-[var(--warning)]",
              c === "inclinado" && "bg-[var(--muted)] opacity-50",
              c === "bastion" && "bg-[var(--primary)]",
            )}
            style={{ width: `${porcentaje(clases[c].electores, padron)}%` }}
          />
        ))}
      </div>
      <ul className="mt-4 space-y-3">
        {CLASES.map((c) => (
          <li key={c}>
            <div className="flex items-baseline justify-between gap-3">
              <BadgeClase clase={c} />
              <p className="text-sm tabular-nums">
                <span className="font-semibold">{nro(clases[c].zonas)}</span> circuitos ·{" "}
                <span className="text-[var(--muted)]">{pct1(porcentaje(clases[c].electores, padron))} del padrón</span>
              </p>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">{CLASE_INFO[c].detalle}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- tablas

function hrefDe(z: Zona, nivel: "departamento" | "circuito"): string {
  return nivel === "departamento" ? `${BASE}/territorio/${z.id}` : `${BASE}/territorio/${z.depto.slug}/${encodeURIComponent(z.id)}`;
}

/**
 * Tabla de zonas con lo que importa para decidir dónde hay votos en juego: favorito y ventaja, cuántos votos hacen falta para
 * dar vuelta, cuánto se movió el voto entre elecciones y la historia de quién lideró.
 */
export function TablaZonas({
  zonas,
  nivel,
  movimientoPromedio,
  vacio,
}: {
  zonas: Zona[];
  nivel: "departamento" | "circuito";
  movimientoPromedio: number | null;
  vacio?: string;
}) {
  if (zonas.length === 0) {
    return <p className="rounded-2xl bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">{vacio ?? "No hay zonas con ese filtro."}</p>;
  }
  const circuito = nivel === "circuito";
  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className={cn("w-full border-collapse text-sm", circuito ? "min-w-[900px]" : "min-w-[820px]")}>
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
            <th scope="col" className="px-3 py-2.5">{circuito ? "Circuito" : "Departamento"}</th>
            <th scope="col" className="px-3 py-2.5 text-right">Padrón</th>
            <th scope="col" className="px-3 py-2.5">Favorito</th>
            <th scope="col" className="px-3 py-2.5 text-right">Ventaja</th>
            <th scope="col" className="px-3 py-2.5 text-right">Votos para dar vuelta</th>
            <th scope="col" className="px-3 py-2.5 text-right">Movimiento</th>
            <th scope="col" className="px-3 py-2.5">Quién lideró</th>
            <th scope="col" className="px-3 py-2.5">Clase</th>
          </tr>
        </thead>
        <tbody>
          {zonas.map((z) => {
            const u = z.serie[z.serie.length - 1];
            const masMovido = z.movimiento !== null && movimientoPromedio !== null && z.movimiento > movimientoPromedio + 3;
            return (
              <tr key={`${nivel}-${z.id}`} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                  <Link href={hrefDe(z, nivel)} className="hover:text-[var(--primary)] hover:underline">
                    {z.nombre}
                  </Link>
                  {circuito ? <span className="block text-xs font-normal text-[var(--muted)]">{z.depto.nombre}</span> : null}
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{nro(z.electores)}</td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Punto espacio={z.lider} />
                    {ESPACIOS[z.lider].label}
                    <span className="text-xs font-normal whitespace-nowrap text-[var(--muted)] tabular-nums">{pct1(u.pct[z.lider])}</span>
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{pp(z.margen)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  <span className="font-semibold">{nro(z.paraDarVuelta)}</span>
                  <span className="block text-[11px] text-[var(--muted)]">a favor de {ESPACIOS[z.segundo].label}</span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {z.movimiento === null ? (
                    "—"
                  ) : (
                    <span className={cn(masMovido && "font-semibold text-[var(--warning)]")} title={masMovido ? "Más movimiento que el promedio de los circuitos" : undefined}>
                      {pp(z.movimiento)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <HistoriaDePuntos zona={z} />
                </td>
                <td className="px-3 py-2.5">
                  <BadgeClase clase={z.clase} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Filtros de la tabla de circuitos: formulario GET, así el recorte queda en la URL y se puede compartir. */
export function FiltrosCircuitos({
  filtros,
  deptos,
  total,
  mostrados,
}: {
  filtros: FiltrosZonas;
  deptos: { slug: string; nombre: string }[];
  total: number;
  mostrados: number;
}) {
  return (
    <Form action={`${BASE}/zonas`} className="space-y-3" key={`${filtros.depto}|${filtros.clase}|${filtros.orden}`}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="depto" className="text-xs">Departamento</Label>
          <Select id="depto" name="depto" defaultValue={filtros.depto}>
            <option value="">Toda la provincia</option>
            {deptos.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.nombre}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="clase" className="text-xs">Clase</Label>
          <Select id="clase" name="clase" defaultValue={filtros.clase}>
            <option value="todas">Todas</option>
            {CLASES.map((c) => (
              <option key={c} value={c}>
                {CLASE_INFO[c].label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="orden" className="text-xs">Ordenar por</Label>
          <Select id="orden" name="orden" defaultValue={filtros.orden}>
            {ORDENES.map((o) => (
              <option key={o} value={o}>
                {ORDEN_LABEL[o]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm">
          <RefreshCw className="size-4" />
          Aplicar
        </Button>
        <ButtonLink href={`${BASE}/zonas`} variant="outline" size="sm">
          Quitar filtros
        </ButtonLink>
        <p className="text-xs text-[var(--muted)]">
          {nro(mostrados)} de {nro(total)} circuitos
        </p>
      </div>
    </Form>
  );
}

