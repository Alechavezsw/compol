import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isDemoMode, isSupabaseConfigured } from "@/lib/demo/mode";
import { getDemoProfile } from "@/lib/demo/session";
import { demoTables } from "@/lib/demo/store";
import { CLIENT_READ_ROLES, CLIENT_ROLES, type Organization, type Profile, type UserRole } from "@/lib/types";

export type SessionProfile = {
  user: User;
  profile: Profile;
  organization: Organization | null;
};

export { isSupabaseConfigured };

/** Ruta inicial segun el rol. */
export function homePathFor(role: UserRole) {
  switch (role) {
    case "super_admin":
      return "/admin";
    case "org_admin":
    case "org_analyst":
    case "politico":
      return "/cliente";
    case "surveyor":
      return "/campo";
  }
}

export const getSessionProfile = cache(async function getSessionProfile(): Promise<SessionProfile | null> {
  if (isDemoMode()) {
    const profile = await getDemoProfile();
    if (!profile) return null;

    const organization = profile.organization_id
      ? (demoTables().organizations.find((o) => o.id === profile.organization_id) ?? null)
      : null;

    // La demo no tiene Supabase Auth: sintetizamos el `user` mínimo que la app
    // usa (id y email) para no bifurcar el tipo de sesión.
    const user = {
      id: profile.id,
      email: profile.email ?? undefined,
      aud: "authenticated",
      app_metadata: {},
      user_metadata: { full_name: profile.full_name },
      created_at: profile.created_at,
    } as User;

    return { user, profile, organization };
  }

  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  // Misma verificación que el proxy: firma del token local, sin otro viaje a Auth.
  // La identidad igual la vuelve a comprobar Postgres (RLS) en cada consulta.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;
  const user = {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    aud: "authenticated",
    app_metadata: claims.app_metadata ?? {},
    user_metadata: claims.user_metadata ?? {},
    created_at: "",
  } as User;

  const { data } = await supabase
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", user.id)
    .maybeSingle();

  if (!data) return null;

  const { organizations, ...profile } = data as Profile & {
    organizations: Organization | Organization[] | null;
  };
  const organization = Array.isArray(organizations) ? organizations[0] ?? null : organizations;

  return { user, profile, organization };
});

/** Exige sesion valida; si no hay, manda al login. */
export async function requireProfile(): Promise<SessionProfile> {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  if (!session.profile.is_active) redirect("/acceso-denegado?motivo=inactivo");
  // Una organización suspendida pierde el acceso de todo su equipo (clientes y
  // encuestadores). La administración central entra siempre: es quien la reactiva.
  if (session.profile.role !== "super_admin" && session.organization?.status === "suspendida") {
    redirect("/acceso-denegado?motivo=suspendida");
  }
  return session;
}

/** Exige sesion y uno de los roles indicados. */
export async function requireRole(roles: UserRole[]): Promise<SessionProfile> {
  const session = await requireProfile();
  if (!roles.includes(session.profile.role)) {
    redirect(`/acceso-denegado?motivo=rol&destino=${homePathFor(session.profile.role)}`);
  }
  return session;
}

/** Los roles de cliente necesitan una organizacion asignada. */
export async function requireOrganization(roles: UserRole[]): Promise<
  SessionProfile & { organization: Organization }
> {
  const session = await requireRole(roles);
  if (!session.organization) {
    redirect("/acceso-denegado?motivo=sin-organizacion");
  }
  return session as SessionProfile & { organization: Organization };
}

/**
 * Panel del organismo o administración central mirando un cliente.
 * `organization` puede ser null solo para `super_admin` (hay que cargarla del recurso).
 */
export async function requireClientViewer(roles: UserRole[] = CLIENT_ROLES): Promise<
  SessionProfile & { organization: Organization | null; isCentralAdmin: boolean }
> {
  const session = await requireProfile();
  if (session.profile.role === "super_admin") {
    return { ...session, organization: null, isCentralAdmin: true };
  }
  if (!roles.includes(session.profile.role)) {
    redirect(`/acceso-denegado?motivo=rol&destino=${homePathFor(session.profile.role)}`);
  }
  // El político puede empezar sin organización: lee informes compartidos a su perfil.
  if (!session.organization && session.profile.role !== "politico") {
    redirect("/acceso-denegado?motivo=sin-organizacion");
  }
  return { ...session, organization: session.organization, isCentralAdmin: false };
}

/** Solo la central arma encuestas, asigna encuestadores y genera informes. */
export function canManage(role: UserRole) {
  return role === "super_admin";
}

/** El político (cualquiera de sus roles en la base) solo mira: informes y encuestas en vivo. */
export function isClientReadOnly(role: UserRole) {
  return CLIENT_READ_ROLES.includes(role);
}
