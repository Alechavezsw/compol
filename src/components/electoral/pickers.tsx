import Link from "next/link";
import { cn } from "@/lib/utils";
import { fechaCorta } from "@/lib/electoral/format";
import { ELECCION_PROVINCIAL, querySeleccion } from "@/lib/electoral/params";
import { PROVINCIAL_2023 } from "@/lib/electoral/provincial-2023";
import type { CargoId, ElectionIndexItem } from "@/lib/electoral/types";

export type Pill = { key: string; href: string; label: string; sub?: string; activo: boolean };

export function Pills({ titulo, items }: { titulo: string; items: Pill[] }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-[var(--muted)] uppercase">{titulo}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((p) => (
          <Link
            key={p.key}
            href={p.href}
            scroll={false}
            aria-current={p.activo ? "true" : undefined}
            className={cn(
              "rounded-xl border px-3.5 py-2 text-left transition-colors",
              p.activo
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-2)]",
            )}
          >
            <span className="block text-sm font-semibold">{p.label}</span>
            {p.sub ? <span className="block text-[11px] text-[var(--muted)]">{p.sub}</span> : null}
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Selector de elección y de cargo. Son enlaces (la selección vive en la URL),
 * así que se puede compartir y funciona sin JavaScript.
 */
export function SelectorEleccion({
  indice,
  eleccion,
  cargo,
  basePath,
  incluirProvincial = false,
}: {
  indice: ElectionIndexItem[];
  eleccion: string;
  cargo: CargoId;
  basePath: string;
  incluirProvincial?: boolean;
}) {
  const orden = [...indice].reverse();
  const items: Pill[] = orden.map((i) => ({
    key: i.id,
    href: `${basePath}${querySeleccion(i.id, i.cargos.find((c) => c.id === cargo)?.id ?? i.cargos[0].id)}`,
    label: i.nombre,
    sub: fechaCorta(i.fecha),
    activo: i.id === eleccion,
  }));
  if (incluirProvincial) {
    const pos = items.findIndex((p) => p.key === "2023-generales");
    items.splice(pos < 0 ? items.length : pos + 1, 0, {
      key: ELECCION_PROVINCIAL,
      href: `${basePath}?e=${ELECCION_PROVINCIAL}`,
      label: PROVINCIAL_2023.nombre,
      sub: `${fechaCorta(PROVINCIAL_2023.fecha)} · gobernador`,
      activo: eleccion === ELECCION_PROVINCIAL,
    });
  }
  const actual = indice.find((i) => i.id === eleccion);
  const cargos: Pill[] = (actual?.cargos ?? []).map((c) => ({
    key: c.id,
    href: `${basePath}${querySeleccion(eleccion, c.id)}`,
    label: c.label,
    activo: c.id === cargo,
  }));
  return (
    <div className="print-hidden space-y-4">
      <Pills titulo="Elección" items={items} />
      {cargos.length > 1 ? <Pills titulo="Cargo" items={cargos} /> : null}
    </div>
  );
}
