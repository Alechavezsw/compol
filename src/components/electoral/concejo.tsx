import { ExternalLink } from "lucide-react";
import { ESPACIOS } from "@/lib/electoral/espacios";
import type { BancasAgrupacion, NominaConcejo } from "@/lib/electoral/concejos";
import { cn } from "@/lib/utils";

const resumenTexto = (a: BancasAgrupacion[]) =>
  a
    .filter((x) => x.bancas > 0)
    .map((x) => `${x.corto} ${x.bancas}`)
    .join(", ");

/**
 * Las bancas de un Concejo como puntos de color, agrupados por frente. Con `leyenda`,
 * debajo se lee cuántas tiene cada uno.
 */
export function BancasPuntos({
  agrupaciones,
  leyenda = true,
  chico = false,
  className,
}: {
  agrupaciones: BancasAgrupacion[];
  leyenda?: boolean;
  chico?: boolean;
  className?: string;
}) {
  const con = agrupaciones.filter((a) => a.bancas > 0);
  const total = con.reduce((n, a) => n + a.bancas, 0);
  return (
    <div className={cn("min-w-0", className)}>
      <div role="img" aria-label={`${total} bancas: ${resumenTexto(agrupaciones)}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {con.map((a) => (
          <span key={a.nombre} className="inline-flex gap-[3px]" aria-hidden>
            {Array.from({ length: a.bancas }, (_, i) => (
              <span
                key={i}
                className={cn("rounded-full", chico ? "size-2.5" : "size-4")}
                style={{ background: ESPACIOS[a.espacio].color }}
              />
            ))}
          </span>
        ))}
      </div>
      {leyenda ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {con.map((a) => (
            <li key={a.nombre} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: ESPACIOS[a.espacio].color }} />
              <span className="text-[var(--muted)]">{a.corto}</span>
              <span className="font-semibold tabular-nums">{a.bancas}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Nombres de los concejales de un departamento, con aviso de si la lista está completa. */
export function NominaConcejales({ nomina, departamento }: { nomina: NominaConcejo; departamento: string }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
        {nomina.completa ? `Los ${nomina.concejales.length} concejales de ${departamento}` : "Concejales que la prensa nombró"}
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {nomina.concejales.map((c) => (
          <li key={c.nombre} className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm">
            <p className="font-semibold">{c.nombre}</p>
            {c.detalle ? <p className="text-xs text-[var(--muted)]">{c.detalle}</p> : null}
          </li>
        ))}
      </ul>
      {nomina.nota ? <p className="mt-3 text-xs text-[var(--muted)]">{nomina.nota}</p> : null}
      <ul className="mt-2 space-y-1 text-xs">
        {nomina.fuentes.map((f) => (
          <li key={f.url}>
            <a
              href={f.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
            >
              {f.label}
              <ExternalLink className="size-3 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
