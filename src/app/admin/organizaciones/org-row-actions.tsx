"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { BarChart3, ClipboardList, IdCard, MoreHorizontal, Trash2, UserPlus } from "lucide-react";
import { useActionState } from "react";
import { deleteOrganizationAction, type ActionState } from "../actions";
import { FormMessage } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type LatestSurvey = { id: string; title: string } | null;

export function OrgRowActions({
  orgId,
  orgName,
  latestSurvey,
}: {
  orgId: string;
  orgName: string;
  latestSurvey: LatestSurvey;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [deleteState, deleteAction, deleting] = useActionState<ActionState, FormData>(
    deleteOrganizationAction,
    {},
  );

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const politicoHref = `/admin/usuarios/nuevo?org=${orgId}&rol=politico&volver=${encodeURIComponent(`/admin/organizaciones/${orgId}`)}`;
  const adminHref = `/admin/usuarios/nuevo?org=${orgId}&rol=org_admin&volver=${encodeURIComponent(`/admin/organizaciones/${orgId}`)}`;

  const itemClass =
    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--surface-2)]";

  return (
    <div ref={rootRef} className="relative flex items-center justify-end gap-2">
      <Link
        href={`/admin/organizaciones/${orgId}`}
        className="text-sm font-medium text-[var(--primary)] hover:underline"
      >
        Abrir
      </Link>
      <button
        type="button"
        aria-label={`Más acciones para ${orgName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]",
          open && "bg-[var(--surface-2)] text-[var(--foreground)]",
        )}
      >
        <MoreHorizontal className="size-4" />
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute top-full right-0 z-20 mt-1.5 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-card)]"
        >
          <Link role="menuitem" href={politicoHref} className={itemClass} onClick={() => setOpen(false)}>
            <IdCard className="size-4 text-[var(--muted)]" />
            Alta político
          </Link>
          <Link role="menuitem" href={adminHref} className={itemClass} onClick={() => setOpen(false)}>
            <UserPlus className="size-4 text-[var(--muted)]" />
            Alta admin
          </Link>
          {latestSurvey ? (
            <>
              <Link
                role="menuitem"
                href={`/cliente/encuestas/${latestSurvey.id}`}
                className={itemClass}
                onClick={() => setOpen(false)}
                title={latestSurvey.title}
              >
                <ClipboardList className="size-4 text-[var(--muted)]" />
                Última encuesta
              </Link>
              <Link
                role="menuitem"
                href={`/cliente/encuestas/${latestSurvey.id}/resultados`}
                className={itemClass}
                onClick={() => setOpen(false)}
                title={latestSurvey.title}
              >
                <BarChart3 className="size-4 text-[var(--muted)]" />
                Resultados
              </Link>
            </>
          ) : null}

          <div className="my-1 border-t border-[var(--border)]" />

          <form
            action={deleteAction}
            onSubmit={(e) => {
              const ok = window.confirm(
                `¿Eliminar «${orgName}»?\n\nSe borran sus encuestas, respuestas, informes y radar. Los usuarios de esa organización quedan sin cliente asignado.`,
              );
              if (!ok) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={orgId} />
            <button
              type="submit"
              role="menuitem"
              disabled={deleting}
              className={cn(itemClass, "text-[var(--danger)] hover:bg-[var(--danger-soft)]")}
            >
              <Trash2 className="size-4" />
              {deleting ? "Eliminando…" : "Eliminar"}
            </button>
          </form>
          {deleteState.error ? (
            <div className="px-2 pb-1">
              <FormMessage>{deleteState.error}</FormMessage>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
