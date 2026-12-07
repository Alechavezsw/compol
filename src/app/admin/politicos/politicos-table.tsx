"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, UserRound } from "lucide-react";
import { Avatar, EmptyState, TableWrap, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export type PoliticoRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  organization_id: string | null;
  organization_name: string | null;
  surveys: number;
  reports: number;
};

export function PoliticosTable({ rows }: { rows: PoliticoRow[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"todos" | "con_org" | "sin_org">("todos");

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "con_org" && !r.organization_id) return false;
      if (filter === "sin_org" && r.organization_id) return false;
      if (!needle) return true;
      const hay = [r.full_name, r.email ?? "", r.phone ?? "", r.organization_name ?? "sin organización"]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, q, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <form
          className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-4"
          onSubmit={(event) => event.preventDefault()}
        >
          <Search className="mr-2 size-4 shrink-0 text-[var(--muted)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Buscar políticos"
            placeholder="Buscar por nombre, correo u organización"
            className="h-full w-full bg-transparent text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
          />
        </form>
        <div className="flex h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
          {(
            [
              ["todos", "Todos"],
              ["con_org", "Con organización"],
              ["sin_org", "Sin organización"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={
                filter === key
                  ? "h-9 rounded-full bg-[var(--foreground)] px-3.5 text-xs font-semibold text-[var(--surface)]"
                  : "h-9 rounded-full px-3.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)]"
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<UserRound className="size-5" />}
          title={rows.length ? "Nadie con esa búsqueda" : "Todavía no hay políticos"}
          description={
            rows.length
              ? "Probá otro término o mirá todos."
              : "Dalos de alta desde Usuarios con el rol Político."
          }
        />
      ) : (
        <TableWrap>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)]">
                <Th>Político</Th>
                <Th>Organización</Th>
                <Th>Encuestas</Th>
                <Th>Informes</Th>
                <Th>Alta</Th>
                <Th className="text-right">Perfil</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr
                  key={p.id}
                  className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                >
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.full_name} src={p.avatar_url} size={34} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--foreground)]">
                          {p.full_name || "Sin nombre"}
                        </p>
                        <p className="truncate text-xs text-[var(--muted)]">{p.email}</p>
                      </div>
                    </div>
                  </Td>
                  <Td className="text-[var(--muted)]">
                    {p.organization_name ?? (
                      <span className="text-xs italic">Sin organización</span>
                    )}
                  </Td>
                  <Td className="tabular-nums text-[var(--muted)]">{p.surveys}</Td>
                  <Td className="tabular-nums text-[var(--muted)]">{p.reports}</Td>
                  <Td>
                    <div className="flex flex-col gap-1">
                      <span className="text-[var(--muted)]">{formatDate(p.created_at)}</span>
                      <Badge tone={p.is_active ? "success" : "danger"}>
                        {p.is_active ? "Activo" : "Bloqueado"}
                      </Badge>
                    </div>
                  </Td>
                  <Td className="text-right">
                    <Link
                      href={`/admin/politicos/${p.id}`}
                      className="text-sm font-medium text-[var(--primary)] hover:underline"
                    >
                      Abrir
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  );
}
