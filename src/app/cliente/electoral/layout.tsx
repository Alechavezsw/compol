import type { Metadata } from "next";
import { Landmark } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ElectoralTabs } from "@/components/electoral/electoral-tabs";

export const metadata: Metadata = {
  title: { default: "Electoral", template: "%s · Electoral" },
  robots: { index: false, follow: false },
};

export default function ElectoralLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Badge tone="primary">
            <Landmark className="size-3.5" />
            San Juan · 2021–2025
          </Badge>
        }
        title="Resultados electorales"
        description="Padrón, resultados y encuestas de San Juan: por provincia, departamento, distrito (circuito) y mesa, con historial de las últimas elecciones."
      />
      <ElectoralTabs />
      {children}
    </div>
  );
}
