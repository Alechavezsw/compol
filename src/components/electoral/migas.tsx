import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** Migas de pan del recorrido provincia → departamento → distrito. */
export function Migas({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Ubicación" className="print-hidden">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {items.map((it, i) => (
          <li key={it.label} className="inline-flex items-center gap-1.5">
            {i > 0 ? <ChevronRight aria-hidden className="size-3.5 text-[var(--muted)]" /> : null}
            {it.href ? (
              <Link href={it.href} className="font-medium text-[var(--primary)] hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-semibold text-[var(--foreground)]">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
