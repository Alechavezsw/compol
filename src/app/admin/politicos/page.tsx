import type { Metadata } from "next";
import Link from "next/link";
import { Plus, UserRound } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";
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
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-sm text-[var(--muted)]">
              <span className="display text-[28px] leading-none text-[var(--foreground)] tabular-nums">
                {formatNumber(rows.length)}
              </span>
              <span className="mt-1 block text-[11px]">
                {sinOrg ? `${formatNumber(sinOrg)} sin organización` : "con o sin organización"}
              </span>
            </p>
            <Link
              href="/admin/usuarios/nuevo?rol=politico&volver=/admin/politicos"
              className={cn(
                "group flex min-w-[200px] items-center gap-3 rounded-2xl border border-[var(--border)]",
                "bg-[var(--primary)] px-4 py-3 text-[var(--primary-fg)]",
                "shadow-[0_1px_0_rgba(255,255,255,.22)_inset,0_14px_28px_-12px_color-mix(in_oklab,var(--primary)_75%,transparent)]",
                "transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]",
                "hover:-translate-y-0.5 hover:bg-[var(--primary-hover)]",
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
                <UserRound className="size-4" />
              </span>
              <span className="min-w-0 text-left">
                <span className="block text-sm font-semibold">Nuevo político</span>
                <span className="mt-0.5 block text-[11px] opacity-75">Perfil de solo lectura</span>
              </span>
              <Plus className="ml-auto size-4 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
            </Link>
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
