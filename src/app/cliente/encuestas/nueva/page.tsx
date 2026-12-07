import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardContent } from "@/components/ui/card";
import { SurveyForm } from "./survey-form";
import { redirect } from "next/navigation";
import { homePathFor, requireClientViewer } from "@/lib/auth";
import { listOrganizationsForPicker, resolveClientOrganization } from "@/lib/admin-org";
import { AdminOrgPicker } from "@/components/admin-org-picker";
import { createClient } from "@/lib/supabase/server";
import { safePoliticoProfilePath } from "@/lib/utils";

export const metadata: Metadata = { title: "Nueva encuesta" };

export default async function NuevaEncuestaPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; volver?: string }>;
}) {
  const { org, volver } = await searchParams;
  const viewer = await requireClientViewer();
  if (!viewer.isCentralAdmin && viewer.profile.role !== "org_admin") {
    redirect(homePathFor(viewer.profile.role));
  }
  const organization = await resolveClientOrganization(viewer, org);
  if (!organization) {
    return (
      <AdminOrgPicker
        title="Nueva encuesta"
        description="Elegí el organismo para el que vas a crear el operativo."
        nextPath="/cliente/encuestas/nueva"
        organizations={await listOrganizationsForPicker()}
      />
    );
  }

  const supabase = await createClient();
  const [{ data: surveys }, { data: projects }] = await Promise.all([
    supabase
      .from("surveys")
      .select("id, title")
      .eq("organization_id", organization.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("projects")
      .select("id, name")
      .eq("organization_id", organization.id)
      .order("name", { ascending: true }),
  ]);
  const ids = (surveys ?? []).map((s) => s.id);
  const { data: questions } = ids.length
    ? await supabase.from("questions").select("survey_id").in("survey_id", ids)
    : { data: [] as { survey_id: string }[] };

  const count = new Map<string, number>();
  for (const q of questions ?? []) count.set(q.survey_id, (count.get(q.survey_id) ?? 0) + 1);

  const returnTo = safePoliticoProfilePath(volver) ?? undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-7">
      <PageHeader
        title="Nueva encuesta"
        description={`Definí la ficha del relevamiento para ${organization.name}. Después cargás las preguntas, los saltos y el canal web.`}
      />
      <Card>
        <CardContent className="p-6">
          <SurveyForm
            surveys={(surveys ?? []).map((s) => ({ id: s.id, title: s.title, questions: count.get(s.id) ?? 0 }))}
            projects={(projects ?? []).map((p) => ({ id: p.id, name: p.name }))}
            organizationId={organization.id}
            returnTo={returnTo}
          />
        </CardContent>
      </Card>
    </div>
  );
}
