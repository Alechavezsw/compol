import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canManage, requireClientViewer } from "@/lib/auth";
import { listOrganizationsForPicker, resolveClientOrganization } from "@/lib/admin-org";
import { AdminOrgPicker } from "@/components/admin-org-picker";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardContent } from "@/components/ui/card";
import { DirigenteForm } from "./dirigente-form";
import { safeInternalPath, safePoliticoProfilePath } from "@/lib/utils";

export const metadata: Metadata = { title: "Nuevo dirigente" };

export default async function NuevoDirigentePage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; volver?: string }>;
}) {
  const { org, volver } = await searchParams;
  const viewer = await requireClientViewer();
  if (!viewer.isCentralAdmin && !canManage(viewer.profile.role)) {
    redirect("/cliente/dirigentes");
  }
  const organization = await resolveClientOrganization(viewer, org);
  if (!organization) {
    return (
      <AdminOrgPicker
        title="Nuevo dirigente"
        description="Elegí el organismo para el banco de dirigentes."
        nextPath="/cliente/dirigentes/nuevo"
        organizations={await listOrganizationsForPicker()}
      />
    );
  }

  const returnTo =
    safePoliticoProfilePath(volver) ??
    safeInternalPath(volver) ??
    (viewer.isCentralAdmin ? `/cliente/dirigentes?org=${organization.id}` : "/cliente/dirigentes");

  return (
    <div className="mx-auto max-w-2xl space-y-7">
      <PageHeader
        title="Nuevo dirigente"
        description="Creá la ficha. Después le vas a cargar una medición por cada ola en la que lo sigas."
      />
      <Card>
        <CardContent className="p-6">
          <DirigenteForm organizationId={organization.id} returnTo={returnTo} />
        </CardContent>
      </Card>
    </div>
  );
}
