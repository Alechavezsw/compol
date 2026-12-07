export const DEMO_COOKIE = "consulta_demo_user";

/**
 * Detección de modo. Vive en su propio módulo para que `auth.ts`, el proxy y
 * los clientes de Supabase puedan preguntarlo sin importarse entre sí.
 */

export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && anon && !url.includes("xxxxxxxx"));
}

/**
 * El modo demo deja entrar sin contraseña (incluso como super_admin).
 * En producción está siempre apagado, aunque NEXT_PUBLIC_DEMO_MODE=true:
 * ese flag es un footgun de deploy y no puede abrir un bypass público.
 *
 * En desarrollo: flag explícito, o automático solo si falta Supabase.
 */
export function isDemoMode() {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") return true;
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "false") return false;
  return !isSupabaseConfigured();
}
