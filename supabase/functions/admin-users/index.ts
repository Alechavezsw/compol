import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

type Json = Record<string, unknown>;

const ROLES = new Set(["super_admin", "org_admin", "org_analyst", "politico", "surveyor"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Supabase Auth no tiene baja indefinida: cien años ≈ bloqueado hasta reactivar. */
const BLOCK_DURATION = "876000h";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function adminClient() {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) throw new Error("Falta la configuración interna de Supabase en la función.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const userClient = createClient(supabaseUrl, anon, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: auth } = await userClient.auth.getUser();
  if (!auth.user) return json({ error: "No autenticado." }, 401);

  const { data: caller } = await userClient
    .from("profiles")
    .select("role, is_active")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (!caller?.is_active || caller.role !== "super_admin") {
    return json({ error: "Solo la administración central puede gestionar usuarios." }, 403);
  }

  let body: Json;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const action = String(body.action ?? "");

  try {
    const admin = adminClient();

    if (action === "create") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const fullName = String(body.full_name ?? "").trim();
      const role = String(body.role ?? "surveyor");
      const phone = body.phone ? String(body.phone).trim() : null;
      const organizationIdRaw = body.organization_id ? String(body.organization_id).trim() : "";
      const organizationId = organizationIdRaw && UUID_RE.test(organizationIdRaw) ? organizationIdRaw : null;
      const incidenceScopeRaw = body.incidence_scope ? String(body.incidence_scope).trim() : "";
      const incidenceScope =
        incidenceScopeRaw === "provincia" || incidenceScopeRaw === "departamentos"
          ? incidenceScopeRaw
          : null;
      const incidenceDepartments = Array.isArray(body.incidence_departments)
        ? [...new Set(body.incidence_departments.map((v) => String(v).trim()).filter(Boolean))]
        : [];

      if (!email.includes("@")) return json({ error: "El correo no es válido." }, 400);
      if (password.length < 8) return json({ error: "La contraseña debe tener al menos 8 caracteres." }, 400);
      if (fullName.length < 3) return json({ error: "Ingresá el nombre y apellido." }, 400);
      if (!ROLES.has(role)) return json({ error: "Rol inválido." }, 400);
      if (incidenceScope === "departamentos" && !incidenceDepartments.length) {
        return json({ error: "Elegí al menos un departamento para la zona de incidencia." }, 400);
      }

      if (organizationId) {
        const { data: org } = await admin.from("organizations").select("id").eq("id", organizationId).maybeSingle();
        if (!org) return json({ error: "La organización no existe." }, 400);
      }

      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      });
      if (error || !data.user) {
        return json({ error: error?.message ?? "No se pudo crear el usuario." }, 400);
      }

      const { error: profileError } = await admin
        .from("profiles")
        .update({
          full_name: fullName,
          email,
          phone,
          role,
          organization_id: role === "super_admin" ? null : organizationId,
          incidence_scope: role === "super_admin" || role === "surveyor" ? null : incidenceScope,
          incidence_departments:
            role === "super_admin" || role === "surveyor" || incidenceScope !== "departamentos"
              ? []
              : incidenceDepartments,
        })
        .eq("id", data.user.id);

      if (profileError) {
        return json({
          error: `El usuario se creó pero no se pudo completar el perfil: ${profileError.message}`,
          user_id: data.user.id,
        }, 500);
      }

      return json({ ok: true, user_id: data.user.id });
    }

    if (action === "toggle_active") {
      const id = String(body.id ?? "");
      const next = Boolean(body.next);
      if (!UUID_RE.test(id)) return json({ error: "Usuario inválido." }, 400);
      if (id === auth.user.id && !next) {
        return json({ error: "No podés bloquearte a vos mismo." }, 400);
      }

      if (next) {
        const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
        if (error) return json({ error: error.message }, 400);
      }

      const { error: profileError } = await admin.from("profiles").update({ is_active: next }).eq("id", id);
      if (profileError) return json({ error: profileError.message }, 400);

      if (!next) {
        await admin.auth.admin.updateUserById(id, { ban_duration: BLOCK_DURATION });
      }

      return json({ ok: true });
    }

    if (action === "reset_password") {
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) return json({ error: "Usuario inválido." }, 400);

      const { data: target } = await admin
        .from("profiles")
        .select("id, email, role, is_active")
        .eq("id", id)
        .maybeSingle();
      if (!target) return json({ error: "No se encontró el usuario." }, 404);
      if (!target.is_active) return json({ error: "El usuario está bloqueado. Reactivalo antes de regenerar la clave." }, 400);

      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
      let password = "";
      const bytes = crypto.getRandomValues(new Uint8Array(12));
      for (const b of bytes) password += alphabet[b % alphabet.length];

      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return json({ error: error.message }, 400);

      return json({ ok: true, password, email: target.email });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de administración.";
    return json({ error: message }, 500);
  }
});
