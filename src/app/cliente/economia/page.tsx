import type { Metadata } from "next";
import { Suspense } from "react";
import { BcraSnapshotSection } from "@/components/economic/bcra-snapshot";
import { requireClientViewer } from "@/lib/auth";

export const metadata: Metadata = { title: "Economía · BCRA" };

export default async function EconomiaPage() {
  await requireClientViewer();

  return (
    <div className="space-y-6">
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-[22px] border border-[var(--border)] bg-[var(--surface-2)]" />
        }
      >
        <BcraSnapshotSection />
      </Suspense>
      <p className="text-xs leading-relaxed text-[var(--muted)]">
        Datos públicos del Banco Central de la República Argentina (APIs de Estadísticas
        cambiarias v1.0 y Estadísticas monetarias v4.0). Se actualizan con la publicación
        oficial; no son proyecciones propias.
      </p>
    </div>
  );
}
