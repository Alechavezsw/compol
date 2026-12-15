"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type SubNavGroup = { label: string; items: { href: string; label: string }[] };

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Pestañas entre pantallas que comparten una entrada del menú
 * (por ejemplo Políticos · Espacios · Usuarios). Solo aparece en esas pantallas.
 */
export function SubNav({ groups }: { groups: SubNavGroup[] }) {
  const pathname = usePathname();
  const group = groups.find((g) => g.items.some((item) => matches(pathname, item.href)));
  if (!group) return null;

  return (
    <nav aria-label={group.label} className="-mt-2 mb-6 flex flex-wrap gap-1 border-b border-[var(--border)]">
      {group.items.map((item) => {
        const active = matches(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-[var(--primary)] text-[var(--foreground)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
