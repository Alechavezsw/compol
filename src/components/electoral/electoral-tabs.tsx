"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Crosshair, History, Landmark, Sparkles, Users, Vote } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = "/cliente/electoral";

const TABS = [
  {
    href: BASE,
    label: "Resultados",
    icon: Vote,
    activa: (p: string) => p === BASE || p.startsWith(`${BASE}/territorio`),
  },
  { href: `${BASE}/municipales`, label: "Municipales", icon: Landmark, activa: (p: string) => p.startsWith(`${BASE}/municipales`) },
  { href: `${BASE}/historial`, label: "Historial", icon: History, activa: (p: string) => p.startsWith(`${BASE}/historial`) },
  { href: `${BASE}/zonas`, label: "Zonas", icon: Crosshair, activa: (p: string) => p.startsWith(`${BASE}/zonas`) },
  { href: `${BASE}/padron`, label: "Padrón", icon: Users, activa: (p: string) => p.startsWith(`${BASE}/padron`) },
  { href: `${BASE}/encuestas`, label: "Encuestas", icon: BarChart3, activa: (p: string) => p.startsWith(`${BASE}/encuestas`) },
  { href: `${BASE}/proyecciones`, label: "Proyecciones", icon: Sparkles, activa: (p: string) => p.startsWith(`${BASE}/proyecciones`) },
];

/** Navegación interna del módulo (equivale a las pestañas "Constitución / Territorios" del portal de referencia). */
export function ElectoralTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones del módulo electoral" className="print-hidden -mx-1 flex gap-1 overflow-x-auto border-b border-[var(--border)] px-1">
      {TABS.map(({ href, label, icon: Icon, activa }) => {
        const on = activa(pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors",
              on
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
