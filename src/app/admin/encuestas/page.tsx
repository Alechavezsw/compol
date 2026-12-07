import { requireRole } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ClipboardList, Pencil, Plus, Users } from "lucide-react";
import { EmptyState, PageHeader, Progress, TableWrap, Td, Th } from "@/components/ui/misc";
import { Card, CardContent } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { SurveyStatusBadge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { formatDate, formatNumber } from "@/lib/utils";
import type { Survey } from "@/lib/types";

export const metadata: Metadata = { title: "Encuestas" };

type Row = Survey & { organizations: { name: string } | null };

export default async function AdminEncuestasPage() {
  await requireRole(["super_admin"]);
  const supabase = await createClient();

  const [{ data }, { data: responseRows }] = await Promise.all([
    supabase
      .from("surveys")
      .select("*, organizations(name)")
      .order("updated_at", { ascending: false }),
    fetchAll<{ survey_id: string; surveyor_id: string | null; submitted_at: string | null }>((from, to) =>
      supabase.from("responses").select("survey_id").eq("status", "completada").order("id").range(from, to),
    ).then((data) => ({ data })),
  ]);

  const surveys = (data ?? []) as Row[];

  const counts = new Map<string, number>();
  for (const r of responseRows ?? []) {
    counts.set(r.survey_id, (counts.get(r.survey_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-7">
      <PageHeader
        title="Encuestas"
        description="Todos los operativos. Entrá a Editar para la ficha, el cuestionario, el canal web y el equipo de campo."
        actions={
          <ButtonLink href="/cliente/encuestas/nueva">
            <Plus />
            Nueva encuesta
          </ButtonLink>
        }
      />

      {surveys.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title="No hay encuestas cargadas"
          description="Creá la primera desde acá o desde el panel de un organismo."
          action={
            <ButtonLink href="/cliente/encuestas/nueva">
              <Plus />
              Nueva encuesta
            </ButtonLink>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-5">
            <TableWrap>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <Th>Encuesta</Th>
                    <Th>Organización</Th>
                    <Th>Estado</Th>
                    <Th className="w-52">Avance</Th>
                    <Th>Cierre</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {surveys.map((s) => {
                    const done = counts.get(s.id) ?? 0;
                    const pct = s.target_responses ? (done / s.target_responses) * 100 : 0;
                    return (
                      <tr
                        key={s.id}
                        className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                      >
                        <Td>
                          <Link
                            href={`/cliente/encuestas/${s.id}`}
                            className="font-medium text-[var(--foreground)] hover:text-[var(--primary)] hover:underline"
                          >
                            {s.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[var(--muted)]">
                            {s.geography ?? "Sin ámbito definido"}
                          </p>
                        </Td>
                        <Td className="text-[var(--muted)]">
                          {s.organization_id ? (
                            <Link
                              href={`/admin/organizaciones/${s.organization_id}`}
                              className="hover:text-[var(--primary)] hover:underline"
                            >
                              {s.organizations?.name ?? "—"}
                            </Link>
                          ) : (
                            (s.organizations?.name ?? "—")
                          )}
                        </Td>
                        <Td>
                          <SurveyStatusBadge status={s.status} endsAt={s.ends_at} />
                        </Td>
                        <Td>
                          <div className="flex items-center gap-3">
                            <Progress value={done} max={s.target_responses} className="flex-1" />
                            <span className="shrink-0 text-xs tabular-nums text-[var(--muted)]">
                              {formatNumber(done)}/{formatNumber(s.target_responses)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--muted)]">{pct.toFixed(0)}%</p>
                        </Td>
                        <Td className="text-[var(--muted)]">{formatDate(s.ends_at)}</Td>
                        <Td>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Link
                              href={`/cliente/encuestas/${s.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 py-1.5 text-xs font-medium text-[var(--primary-fg)] transition-colors hover:brightness-110"
                            >
                              <Pencil className="size-3.5" />
                              Editar
                            </Link>
                            <Link
                              href={`/admin/encuestadores${s.organization_id ? `?org=${s.organization_id}` : ""}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-2)]"
                            >
                              <Users className="size-3.5" />
                              Equipo
                            </Link>
                            <Link
                              href={`/cliente/encuestas/${s.id}/resultados`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-2)]"
                            >
                              <BarChart3 className="size-3.5" />
                              Resultados
                            </Link>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
