import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardContent } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import { PoliticosTable, type PoliticoRow } from "./politicos-table";

export const metadata: Metadata = { title: "Políticos" };

type Row = Profile & { organizations: { name: string } | null };

export default async function AdminPoliticosPage() {
  await requireRole(["super_admin"]);
  const supabase = await createClient();

  const [{ data }, surveysRes, reportsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("*, organizations(name)")
      .eq("role", "politico")
      .order("full_name", { ascending: true }),
    supabase.from("surveys").select("id, organization_id"),
    supabase.from("ai_reports").select("id, organization_id"),
  ]);

  const surveyCount = new Map<string, number>();
  for (const s of surveysRes.data ?? []) {
    if (!s.organization_id) continue;
    surveyCount.set(s.organization_id, (surveyCount.get(s.organization_id) ?? 0) + 1);
  }
  const reportCount = new Map<string, number>();
  for (const r of reportsRes.data ?? []) {
    if (!r.organization_id) continue;
    reportCount.set(r.organization_id, (reportCount.get(r.organization_id) ?? 0) + 1);
  }

  const rows: PoliticoRow[] = ((data ?? []) as Row[]).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    phone: p.phone,
    avatar_url: p.avatar_url,
    is_active: p.is_active,
    created_at: p.created_at,
    organization_id: p.organization_id,
    organization_name: p.organizations?.name ?? null,
    surveys: p.organization_id ? (surveyCount.get(p.organization_id) ?? 0) : 0,
    reports: p.organization_id ? (reportCount.get(p.organization_id) ?? 0) : 0,
  }));

  const sinOrg = rows.filter((r) => !r.organization_id).length;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--muted)] uppercase">
            Lectura política
          </p>
        }
        title="Políticos"
        description="Perfiles de solo lectura: acá se arma lo que cada político ve — encuestas, informes, radar y dirigentes."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-[var(--muted)]">
              <span className="display text-[28px] leading-none text-[var(--foreground)] tabular-nums">
                {formatNumber(rows.length)}
              </span>
              <span className="mt-1 block text-[11px]">
                {sinOrg ? `${formatNumber(sinOrg)} sin organización` : "con o sin organización"}
              </span>
            </p>
            <ButtonLink href="/admin/usuarios/nuevo?rol=politico&volver=/admin/politicos">
              <UserRound className="size-4" />
              Nuevo político
            </ButtonLink>
          </div>
        }
      />

      <Card>
        <CardContent className="p-5">
          <PoliticosTable rows={rows} />
        </CardContent>
      </Card>
    </div>
  );
}
