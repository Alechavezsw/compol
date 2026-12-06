"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/cliente/notifications-actions";
import { cn, formatDate } from "@/lib/utils";
import type { AppNotification } from "@/lib/types";

export function NotificationsBell({ items }: { items: AppNotification[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [, startTransition] = useTransition();
  const unread = items.filter((n) => !n.read_at).length;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "relative inline-flex size-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-2)]",
          open && "border-[color-mix(in_oklab,var(--primary)_35%,var(--border))] bg-[var(--primary-soft)]",
        )}
        aria-label={unread ? `${unread} notificaciones sin leer` : "Notificaciones"}
        aria-expanded={open}
      >
        <Bell className="size-4" />
        {unread > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-semibold text-[var(--primary-fg)]">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_20px_40px_-24px_rgba(15,23,42,.45)]">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
            <p className="text-sm font-semibold text-[var(--foreground)]">Notificaciones</p>
            {unread > 0 ? (
              <button
                type="button"
                className="text-xs font-medium text-[var(--primary)] hover:underline"
                onClick={() => {
                  startTransition(() => {
                    void markAllNotificationsReadAction();
                  });
                }}
              >
                Marcar leídas
              </button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="px-3.5 py-8 text-center text-sm text-[var(--muted)]">Sin novedades por ahora.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n) => {
                const inner = (
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "truncate text-sm text-[var(--foreground)]",
                        !n.read_at && "font-semibold",
                      )}
                    >
                      {n.title}
                    </p>
                    {n.body ? (
                      <p className="mt-0.5 truncate text-xs text-[var(--muted)]">{n.body}</p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-[var(--muted)]">{formatDate(n.created_at)}</p>
                  </div>
                );
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "border-b border-[var(--border)] last:border-0",
                      !n.read_at && "bg-[color-mix(in_oklab,var(--primary-soft)_40%,transparent)]",
                    )}
                  >
                    {n.href ? (
                      <Link
                        href={n.href}
                        className="block px-3.5 py-3 transition-colors hover:bg-[var(--surface-2)]"
                        onClick={() => {
                          setOpen(false);
                          if (!n.read_at) {
                            const fd = new FormData();
                            fd.set("id", n.id);
                            startTransition(() => {
                              void markNotificationReadAction(fd);
                            });
                          }
                        }}
                      >
                        {inner}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="block w-full px-3.5 py-3 text-left transition-colors hover:bg-[var(--surface-2)]"
                        onClick={() => {
                          if (!n.read_at) {
                            const fd = new FormData();
                            fd.set("id", n.id);
                            startTransition(() => {
                              void markNotificationReadAction(fd);
                            });
                          }
                        }}
                      >
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
