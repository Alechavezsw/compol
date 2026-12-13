/**
 * Evita armar un cliente con una clave vacía o sin permisos de servidor (Invalid API key).
 * Acepta las dos generaciones de claves de Supabase: la secreta nueva (`sb_secret_…`)
 * y la `service_role` JWT de siempre. Una publicable (`sb_publishable_…`) o la anon no sirven.
 */
export function usableServiceRoleKey(raw: string | undefined): string | null {
  const key = raw?.trim() ?? "";
  if (!key) return null;
  if (key.startsWith("sb_secret_")) return key.length > "sb_secret_".length ? key : null;
  const parts = key.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as {
      role?: string;
    };
    return payload.role === "service_role" ? key : null;
  } catch {
    return null;
  }
}
