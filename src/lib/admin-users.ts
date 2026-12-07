import "server-only";
import { createClient } from "@/lib/supabase/server";

type AdminUsersResult<T = { ok: true }> = T & { error?: string };

async function readInvokeError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === "object" && data !== null && "error" in data) {
    const msg = (data as { error?: unknown }).error;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  const ctx =
    error && typeof error === "object" && "context" in error
      ? (error as { context?: unknown }).context
      : null;
  if (ctx && typeof Response !== "undefined" && ctx instanceof Response) {
    try {
      const body = (await ctx.clone().json()) as { error?: string };
      if (typeof body?.error === "string" && body.error.trim()) return body.error.trim();
    } catch {
      // seguimos con el mensaje del cliente
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return "La función de usuarios no respondió.";
}

async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<AdminUsersResult<T>> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  const payload = (data ?? null) as (AdminUsersResult<T> & { error?: string }) | null;

  if (error) {
    return { error: await readInvokeError(error, payload) } as AdminUsersResult<T>;
  }
  if (payload?.error) return { error: payload.error } as AdminUsersResult<T>;
  if (!payload) return { error: "La función de usuarios no devolvió datos." } as AdminUsersResult<T>;
  return payload;
}

export async function createUserViaGateway(input: {
  email: string;
  password: string;
  full_name: string;
  role: string;
  phone?: string | null;
  organization_id?: string | null;
  incidence_scope?: string | null;
  incidence_departments?: string[];
}) {
  return invokeAdminUsers<{ ok: true; user_id: string }>({ action: "create", ...input });
}

export async function toggleUserActiveViaGateway(input: { id: string; next: boolean }) {
  return invokeAdminUsers<{ ok: true }>({ action: "toggle_active", ...input });
}

export async function resetPasswordViaGateway(input: { id: string }) {
  return invokeAdminUsers<{ ok: true; password: string; email: string | null }>({
    action: "reset_password",
    ...input,
  });
}
