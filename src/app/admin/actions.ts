"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  createUserViaGateway,
  resetPasswordViaGateway,
  toggleUserActiveViaGateway,
} from "@/lib/admin-users";
import { requireRole } from "@/lib/auth";
import { isIncidenceScope, normalizeIncidenceDepartments } from "@/lib/incidence";
import { pickOrgBrandColor } from "@/lib/org-visual";
import { loadQuestions } from "@/lib/questions";
import { safeInternalPath, slugify } from "@/lib/utils";
import { SERVICE_LINE_LABEL, type InvoiceStatus, type OrgStatus, type OrgType, type ServiceLine, type UserRole } from "@/lib/types";

export type ActionState = { error?: string | null; ok?: string | null };

const ORG_TYPES: OrgType[] = ["gobierno", "institucion", "ong", "privado"];
const ORG_STATUSES: OrgStatus[] = ["activa", "prueba", "suspendida"];
const ROLES: UserRole[] = ["super_admin", "org_admin", "org_analyst", "politico", "surveyor"];
const INVOICE_STATUSES: InvoiceStatus[] = ["pendiente", "pagada", "vencida", "anulada"];
/** Supabase Auth no tiene baja indefinida: cien años equivale a "hasta que se reactive". */
const BLOCK_DURATION = "876000h";

export async function createOrganizationAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "gobierno") as OrgType;
  const status = String(formData.get("status") ?? "prueba") as OrgStatus;
  const region = String(formData.get("region") ?? "").trim() || null;
  const contactEmail = String(formData.get("contact_email") ?? "").trim() || null;
  const contactPhone = String(formData.get("contact_phone") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const rawBrand = String(formData.get("brand_color") ?? "").trim();
  const brandColor = /^#[0-9a-fA-F]{6}$/.test(rawBrand) ? rawBrand.toLowerCase() : null;

  if (name.length < 3) return { error: "El nombre de la organización es demasiado corto." };
  if (!ORG_TYPES.includes(type)) return { error: "Tipo de organización inválido." };
  if (!ORG_STATUSES.includes(status)) return { error: "Estado inválido." };

  const supabase = await createClient();
  const base = slugify(name) || "organizacion";

  // El slug es unico: si ya existe, le agregamos un sufijo corto.
  let slug = base;
  for (let i = 0; i < 5; i += 1) {
    const { data: taken } = await supabase
      .from("organizations")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (!taken) break;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const { data: usedColors } = await supabase.from("organizations").select("brand_color");
  const brand =
    brandColor ??
    pickOrgBrandColor((usedColors ?? []).map((r) => r.brand_color).filter((c): c is string => Boolean(c)));

  const { error } = await supabase.from("organizations").insert({
    name,
    slug,
    type,
    status,
    region,
    contact_email: contactEmail,
    contact_phone: contactPhone,
    brand_color: brand,
    notes,
  });

  if (error) return { error: `No se pudo crear la organización: ${error.message}` };

  revalidatePath("/admin/organizaciones");
  revalidatePath("/admin");
  redirect("/admin/organizaciones");
}

export async function updateOrganizationStatusAction(formData: FormData) {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as OrgStatus;
  if (!id || !ORG_STATUSES.includes(status)) return;

  const supabase = await createClient();
  await supabase.from("organizations").update({ status }).eq("id", id);
  revalidatePath("/admin/organizaciones");
  revalidatePath(`/admin/organizaciones/${id}`);
  revalidatePath("/admin");
}

export async function updateOrganizationAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "gobierno") as OrgType;
  const status = String(formData.get("status") ?? "prueba") as OrgStatus;
  const region = String(formData.get("region") ?? "").trim() || null;
  const country = String(formData.get("country") ?? "").trim() || null;
  const contactEmail = String(formData.get("contact_email") ?? "").trim() || null;
  const contactPhone = String(formData.get("contact_phone") ?? "").trim() || null;
  const brandColor = String(formData.get("brand_color") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Organización inválida." };
  if (name.length < 3) return { error: "El nombre de la organización es demasiado corto." };
  if (!ORG_TYPES.includes(type)) return { error: "Tipo de organización inválido." };
  if (!ORG_STATUSES.includes(status)) return { error: "Estado inválido." };
  if (brandColor && !/^#[0-9a-fA-F]{6}$/.test(brandColor)) {
    return { error: "Elegí un color de la paleta." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({
      name,
      type,
      status,
      region,
      country,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      brand_color: brandColor,
      notes,
    })
    .eq("id", id);

  if (error) return { error: `No se pudo guardar: ${error.message}` };

  revalidatePath("/admin/organizaciones");
  revalidatePath(`/admin/organizaciones/${id}`);
  revalidatePath("/admin");
  return { ok: "Datos de la organización actualizados." };
}

export async function deleteOrganizationAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Organización inválida." };

  const supabase = await createClient();
  const { data: org } = await supabase.from("organizations").select("id, name").eq("id", id).maybeSingle();
  if (!org) return { error: "No se encontró la organización." };

  const { error } = await supabase.from("organizations").delete().eq("id", id);
  if (error) return { error: `No se pudo eliminar: ${error.message}` };

  revalidatePath("/admin/organizaciones");
  revalidatePath("/admin");
  redirect("/admin/organizaciones");
}

export async function createUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "surveyor") as UserRole;
  const organizationId = String(formData.get("organization_id") ?? "") || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const incidenceRaw = String(formData.get("incidence_scope") ?? "").trim();
  const incidenceScope = isIncidenceScope(incidenceRaw) ? incidenceRaw : null;
  const incidenceDepartments =
    incidenceScope === "departamentos"
      ? normalizeIncidenceDepartments(formData.getAll("incidence_departments").map(String))
      : [];

  if (!email.includes("@")) return { error: "El correo no es válido." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (fullName.length < 3) return { error: "Ingresá el nombre y apellido." };
  if (!ROLES.includes(role)) return { error: "Rol inválido." };
  if (incidenceScope === "departamentos" && !incidenceDepartments.length) {
    return { error: "Elegí al menos un departamento para la zona de incidencia." };
  }
  // Organización opcional: sirve para altas provisionales. Sin org, el usuario
  // queda en el listado central hasta que se lo asigne a un cliente.

  // Preferimos la Edge Function: usa la service role del proyecto y no depende
  // de SUPABASE_SERVICE_ROLE_KEY en el hosting de Next (que suele faltar o estar mal).
  const viaGateway = await createUserViaGateway({
    email,
    password,
    full_name: fullName,
    role,
    phone,
    organization_id: role === "super_admin" ? null : organizationId,
    incidence_scope: role === "super_admin" || role === "surveyor" ? null : incidenceScope,
    incidence_departments:
      role === "super_admin" || role === "surveyor" ? [] : incidenceDepartments,
  });
  if (viaGateway.error) {
    return { error: `No se pudo crear el usuario: ${viaGateway.error}` };
  }

  // Zona de incidencia: se guarda acá por si la Edge Function aún no está redeployada.
  if (viaGateway.user_id && role !== "super_admin" && role !== "surveyor") {
    const supabase = await createClient();
    await supabase
      .from("profiles")
      .update({
        incidence_scope: incidenceScope,
        incidence_departments: incidenceScope === "departamentos" ? incidenceDepartments : [],
      })
      .eq("id", viaGateway.user_id);
  }

  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/encuestadores");
  revalidatePath("/admin/politicos");
  if (organizationId) revalidatePath(`/admin/organizaciones/${organizationId}`);
  const back = safeInternalPath(String(formData.get("volver") ?? ""));
  redirect(back?.startsWith("/admin/") ? back : "/admin/usuarios");
}

export async function assignPoliticoOrgAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "");
  const organizationId = String(formData.get("organization_id") ?? "") || null;
  if (!id) return { error: "Falta el político." };

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id, role").eq("id", id).maybeSingle();
  if (!profile || profile.role !== "politico") {
    return { error: "Solo se puede asignar organización a un perfil Político." };
  }

  if (organizationId) {
    const { data: org } = await supabase.from("organizations").select("id").eq("id", organizationId).maybeSingle();
    if (!org) return { error: "La organización no existe." };
  }

  const { error } = await supabase.from("profiles").update({ organization_id: organizationId }).eq("id", id);
  if (error) return { error: `No se pudo guardar: ${error.message}` };

  revalidatePath("/admin/politicos");
  revalidatePath(`/admin/politicos/${id}`);
  revalidatePath("/admin/usuarios");
  return { ok: "Organización actualizada." };
}

/** Crea una organización de trabajo para el político y se la asigna. */
export async function provisionPoliticoWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "");
  const nameInput = String(formData.get("name") ?? "").trim();
  if (!id) return { error: "Falta el político." };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, organization_id")
    .eq("id", id)
    .maybeSingle();
  if (!profile || profile.role !== "politico") {
    return { error: "Solo aplica a un perfil Político." };
  }
  if (profile.organization_id) {
    return { error: "Este perfil ya tiene organización. Podés cambiarla arriba." };
  }

  const name = nameInput || `Gabinete · ${profile.full_name || "Político"}`;
  if (name.length < 3) return { error: "El nombre del espacio es demasiado corto." };

  const base = slugify(name) || "politico";
  let slug = base;
  for (let i = 0; i < 5; i += 1) {
    const { data: taken } = await supabase.from("organizations").select("id").eq("slug", slug).maybeSingle();
    if (!taken) break;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const { data: usedColors } = await supabase.from("organizations").select("brand_color");
  const brand = pickOrgBrandColor(
    (usedColors ?? []).map((r) => r.brand_color).filter((c): c is string => Boolean(c)),
  );

  const { data: org, error: orgError } = await supabase
    .from("organizations")
    .insert({
      name,
      slug,
      type: "gobierno",
      status: "activa",
      brand_color: brand,
      notes: `Espacio de trabajo del político ${profile.full_name || profile.id}`,
    })
    .select("id")
    .single();
  if (orgError || !org) {
    return { error: `No se pudo crear el espacio: ${orgError?.message ?? "error"}` };
  }

  const { error } = await supabase.from("profiles").update({ organization_id: org.id }).eq("id", id);
  if (error) return { error: `Se creó el espacio pero no se asignó: ${error.message}` };

  revalidatePath("/admin/politicos");
  revalidatePath(`/admin/politicos/${id}`);
  revalidatePath("/admin/organizaciones");
  revalidatePath("/admin/usuarios");
  return { ok: "Espacio listo. El siguiente paso es el proyecto." };
}

/** Proyecto del espacio del político. Se queda en la guía, sin ir a /cliente/proyectos. */
export async function createPoliticoProjectAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { profile } = await requireRole(["super_admin"]);
  const politicoId = String(formData.get("politico_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const serviceLine = String(formData.get("service_line") ?? "opinion_publica") as ServiceLine;

  if (!politicoId) return { error: "Falta el político." };
  if (name.length < 3) return { error: "El nombre del proyecto es demasiado corto." };
  if (!Object.prototype.hasOwnProperty.call(SERVICE_LINE_LABEL, serviceLine)) {
    return { error: "Línea de servicio inválida." };
  }

  const supabase = await createClient();
  const { data: politico } = await supabase
    .from("profiles")
    .select("id, role, organization_id")
    .eq("id", politicoId)
    .maybeSingle();
  if (!politico || politico.role !== "politico") return { error: "No se encontró el político." };
  if (!politico.organization_id) return { error: "Primero armá el espacio de trabajo." };

  const { error } = await supabase.from("projects").insert({
    organization_id: politico.organization_id,
    name,
    description,
    service_line: serviceLine,
    created_by: profile.id,
  });
  if (error) return { error: `No se pudo crear el proyecto: ${error.message}` };

  revalidatePath("/cliente/proyectos");
  revalidatePath("/cliente/encuestas/nueva");
  revalidatePath(`/admin/politicos/${politicoId}`);
  return { ok: `Proyecto «${name}» listo. El siguiente paso es la encuesta.` };
}

/** Publica la encuesta desde la guía, sin salir del perfil del político. */
export async function publishPoliticoSurveyAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);
  const surveyId = String(formData.get("survey_id") ?? "");
  const politicoId = String(formData.get("politico_id") ?? "");
  if (!surveyId || !politicoId) return { error: "Falta la encuesta." };

  const supabase = await createClient();
  const [{ data: survey }, { data: politico }] = await Promise.all([
    supabase
      .from("surveys")
      .select("id, title, status, organization_id, starts_at, ends_at, web_enabled")
      .eq("id", surveyId)
      .maybeSingle(),
    supabase.from("profiles").select("organization_id, role").eq("id", politicoId).maybeSingle(),
  ]);
  if (!survey || !politico || politico.role !== "politico" || survey.organization_id !== politico.organization_id) {
    return { error: "La encuesta no pertenece a este político." };
  }
  if (survey.status === "activa") return { ok: "Ya está publicada. Los encuestadores la tienen en el celular." };
  if (survey.status !== "borrador" && survey.status !== "pausada") {
    return { error: "Solo se publica una encuesta en borrador o pausada." };
  }
  if (survey.ends_at && new Date(survey.ends_at).getTime() < Date.now()) {
    return { error: "La fecha de cierre ya pasó. Extendela en la ficha antes de publicar." };
  }

  const questions = await loadQuestions(supabase, surveyId);
  if (!questions.length) return { error: "Agregá al menos una pregunta antes de publicar." };
  if (questions.some((q) => (q.type === "opcion_unica" || q.type === "opcion_multiple") && q.options.length < 2)) {
    return { error: "Hay preguntas de opción con menos de dos respuestas." };
  }

  if (!survey.web_enabled) {
    const { count } = await supabase
      .from("survey_assignments")
      .select("id", { count: "exact", head: true })
      .eq("survey_id", surveyId);
    if (!count) return { error: "En campo hace falta al menos un encuestador con cuota." };
  }

  const { error } = await supabase
    .from("surveys")
    .update({
      status: "activa",
      ...(survey.starts_at ? {} : { starts_at: new Date().toISOString() }),
    })
    .eq("id", surveyId);
  if (error) return { error: `No se pudo publicar: ${error.message}` };

  revalidatePath(`/admin/politicos/${politicoId}`);
  revalidatePath(`/cliente/encuestas/${surveyId}`);
  revalidatePath("/cliente/encuestas");
  revalidatePath("/campo");
  return { ok: `«${survey.title}» está en campo. El político ya ve los resultados en vivo.` };
}

export async function resetPoliticoPasswordAction(
  _prev: ActionState & { password?: string | null; email?: string | null },
  formData: FormData,
): Promise<ActionState & { password?: string | null; email?: string | null }> {
  await requireRole(["super_admin"]);
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Falta el usuario." };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", id)
    .maybeSingle();
  if (!profile || profile.role !== "politico") {
    return { error: "Solo se puede regenerar la clave de un perfil Político desde acá." };
  }

  const result = await resetPasswordViaGateway({ id });
  if (result.error) return { error: result.error };

  revalidatePath(`/admin/politicos/${id}`);
  return {
    ok: "Contraseña regenerada. Copiala ahora: no se vuelve a mostrar.",
    password: result.password,
    email: result.email,
  };
}

export async function sendExistingReportToPoliticoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { profile: admin } = await requireRole(["super_admin"]);

  const politicoId = String(formData.get("politico_id") ?? "");
  const reportId = String(formData.get("report_id") ?? "");
  if (!politicoId || !reportId) return { error: "Elegí el informe a enviar." };

  const supabase = await createClient();
  const [{ data: politico }, { data: report }] = await Promise.all([
    supabase.from("profiles").select("id, role, organization_id").eq("id", politicoId).maybeSingle(),
    supabase
      .from("ai_reports")
      .select("id, title, status, organization_id")
      .eq("id", reportId)
      .maybeSingle(),
  ]);

  if (!politico || politico.role !== "politico") return { error: "Perfil político inválido." };
  if (!report || report.status !== "listo") return { error: "Solo se pueden enviar informes listos." };
  if (politico.organization_id && politico.organization_id !== report.organization_id) {
    return { error: "Ese informe es de otra organización. Asigná la org del político o elegí otro informe." };
  }

  const sentAt = new Date().toISOString();
  const { error } = await supabase.from("politico_report_shares").upsert(
    {
      report_id: report.id,
      politico_id: politico.id,
      sent_by: admin.id,
      sent_at: sentAt,
    },
    { onConflict: "report_id,politico_id" },
  );
  if (error) return { error: `No se pudo enviar: ${error.message}` };

  await supabase.from("notifications").insert({
    user_id: politico.id,
    kind: "report_shared",
    title: "Nuevo informe para tu lectura",
    body: report.title,
    href: `/cliente/informes/${report.id}`,
    meta: { report_id: report.id },
  });

  revalidatePath(`/admin/politicos/${politico.id}`);
  revalidatePath("/cliente/informes");
  return { ok: "Informe enviado al perfil del político." };
}

export async function toggleUserActiveAction(formData: FormData) {
  const { profile } = await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "");
  const next = String(formData.get("next") ?? "true") === "true";
  if (!id) return;
  // Bloquearse a uno mismo deja la plataforma sin nadie que pueda deshacerlo.
  if (id === profile.id && !next) return;

  const viaGateway = await toggleUserActiveViaGateway({ id, next });
  if (!viaGateway.error) {
    revalidatePath("/admin/usuarios");
    revalidatePath("/admin/encuestadores");
    return;
  }

  // Respaldo local si la función no está desplegada: corta por perfil; Auth solo
  // si hay service role válida en el entorno de Next.
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    admin = null;
  }

  if (next && admin) {
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
    if (error) return;
  }

  const supabase = await createClient();
  await supabase.from("profiles").update({ is_active: next }).eq("id", id);

  if (!next && admin) {
    await admin.auth.admin.updateUserById(id, { ban_duration: BLOCK_DURATION });
  }
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/encuestadores");
}

// ---------------------------------------------------------------------------
// Equipo de campo
//
// Los encuestadores y sus asignaciones los gestiona solo la administración
// central: el cliente ve el avance, pero no arma ni modifica el equipo. La
// misma regla está en RLS (migración 05), esto es la primera barrera.
// ---------------------------------------------------------------------------

function parseZoneQuotas(formData: FormData): { rows: { zone: string; quota: number }[]; total: number } | { error: string } {
  const zones = formData.getAll("zones").map((v) => String(v).trim()).filter(Boolean);
  const quotas = formData.getAll("quotas").map((v) => Number(v));
  const rows: { zone: string; quota: number }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < zones.length; i += 1) {
    const zone = zones[i].slice(0, 80);
    const quota = quotas[i];
    const key = zone.toLowerCase();
    if (seen.has(key)) continue;
    if (!Number.isInteger(quota) || quota < 1 || quota > 5000) {
      return { error: `La cuota de ${zone} tiene que ser un entero entre 1 y 5000.` };
    }
    seen.add(key);
    rows.push({ zone, quota });
  }
  if (!rows.length) return { error: "Cargá al menos un departamento con su cuota." };
  return { rows, total: rows.reduce((sum, r) => sum + r.quota, 0) };
}

async function replaceZoneQuotas(
  supabase: Awaited<ReturnType<typeof createClient>>,
  assignmentId: string,
  rows: { zone: string; quota: number }[],
) {
  await supabase.from("survey_zone_quotas").delete().eq("assignment_id", assignmentId);
  if (!rows.length) return;
  await supabase.from("survey_zone_quotas").insert(rows.map((r) => ({ assignment_id: assignmentId, ...r })));
}

async function loadAssignable(supabase: Awaited<ReturnType<typeof createClient>>, surveyId: string, surveyorId: string) {
  const [{ data: survey }, { data: surveyor }] = await Promise.all([
    supabase.from("surveys").select("id, title, status, organization_id, target_responses").eq("id", surveyId).maybeSingle(),
    supabase.from("profiles").select("id, full_name, role, organization_id, is_active").eq("id", surveyorId).maybeSingle(),
  ]);
  return { survey, surveyor };
}

export async function assignSurveyorAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const surveyId = String(formData.get("survey_id") ?? "");
  const surveyorId = String(formData.get("surveyor_id") ?? "");
  const parsed = parseZoneQuotas(formData);
  if ("error" in parsed) return { error: parsed.error };
  const quota = parsed.total;
  const zone = parsed.rows.length > 1 ? "Gran San Juan" : (parsed.rows[0]?.zone ?? null);

  if (!surveyId || !surveyorId) return { error: "Elegí la encuesta y el encuestador." };

  const supabase = await createClient();
  const { survey, surveyor } = await loadAssignable(supabase, surveyId, surveyorId);

  if (!survey) return { error: "No se encontró la encuesta." };
  if (!surveyor || surveyor.role !== "surveyor") return { error: "La persona elegida no es encuestadora." };
  if (!surveyor.is_active) return { error: `${surveyor.full_name} está bloqueado. Reactivalo antes de asignarle trabajo.` };
  if (surveyor.organization_id !== survey.organization_id) {
    return { error: "El encuestador pertenece a otra organización que la encuesta." };
  }
  if (survey.status === "cerrada") return { error: "La encuesta está cerrada: no admite nuevas asignaciones." };

  const { data: assignment, error } = await supabase
    .from("survey_assignments")
    .upsert({ survey_id: surveyId, surveyor_id: surveyorId, quota, zone }, { onConflict: "survey_id,surveyor_id" })
    .select("id")
    .single();
  if (error || !assignment) return { error: `No se pudo asignar: ${error?.message ?? "sin detalle"}` };
  await replaceZoneQuotas(supabase, assignment.id, parsed.rows);

  // Aviso útil: si las cuotas no alcanzan la meta, alguien va a tener que cubrir la diferencia.
  const { data: all } = await supabase.from("survey_assignments").select("quota").eq("survey_id", surveyId);
  const totalQuota = (all ?? []).reduce((s, a) => s + a.quota, 0);
  const gap = survey.target_responses - totalQuota;

  revalidatePath("/admin/encuestadores");
  revalidatePath("/admin/encuestas");
  revalidatePath(`/cliente/encuestas/${surveyId}`);
  revalidatePath("/admin/politicos", "layout");
  revalidatePath("/campo");
  return {
    ok:
      gap > 0
        ? `${surveyor.full_name} asignado a «${survey.title}». Las cuotas suman ${totalQuota}: faltan ${gap} para la meta.`
        : `${surveyor.full_name} asignado a «${survey.title}». Las cuotas cubren la meta de ${survey.target_responses}.`,
  };
}

export async function updateAssignmentAction(formData: FormData) {
  await requireRole(["super_admin"]);
  const id = String(formData.get("id") ?? "");
  const parsed = parseZoneQuotas(formData);
  if (!id || "error" in parsed) return;

  const supabase = await createClient();
  const zone = parsed.rows.length > 1 ? "Gran San Juan" : (parsed.rows[0]?.zone ?? null);
  await supabase.from("survey_assignments").update({ quota: parsed.total, zone }).eq("id", id);
  await replaceZoneQuotas(supabase, id, parsed.rows);
  revalidatePath("/admin/encuestadores");
  revalidatePath("/campo");
}

export async function removeAssignmentAction(formData: FormData) {
  await requireRole(["super_admin"]);
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // Las entrevistas ya cargadas no se tocan: siguen en la base con su encuestador.
  const supabase = await createClient();
  await supabase.from("survey_assignments").delete().eq("id", id);
  revalidatePath("/admin/encuestadores");
  revalidatePath("/campo");
}

// ---------------------------------------------------------------------------
// Facturación
//
// Interna de la administración central: la consultora factura a cada
// organización cliente. Ningún otro rol lee ni escribe esta tabla (ver RLS).
// ---------------------------------------------------------------------------

export async function createInvoiceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireRole(["super_admin"]);

  const organizationId = String(formData.get("organization_id") ?? "");
  const number = String(formData.get("number") ?? "").trim();
  const concept = String(formData.get("concept") ?? "").trim();
  const amount = Number(formData.get("amount") ?? 0);
  const currency = String(formData.get("currency") ?? "ARS").trim() || "ARS";
  const dueAt = String(formData.get("due_at") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!organizationId) return { error: "Elegí la organización a facturar." };
  if (number.length < 2) return { error: "Ingresá el número de comprobante." };
  if (concept.length < 3) return { error: "Ingresá el concepto de la factura." };
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "El monto tiene que ser mayor a cero." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("invoices").insert({
    organization_id: organizationId,
    number,
    concept,
    amount,
    currency,
    due_at: dueAt,
    notes,
  });

  if (error) return { error: `No se pudo crear la factura: ${error.message}` };

  revalidatePath("/admin/facturacion");
  revalidatePath("/admin/contabilidad");
  redirect("/admin/facturacion");
}

export async function updateInvoiceStatusAction(formData: FormData) {
  await requireRole(["super_admin"]);

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as InvoiceStatus;
  if (!id || !INVOICE_STATUSES.includes(status)) return;

  const supabase = await createClient();
  await supabase
    .from("invoices")
    .update({ status, paid_at: status === "pagada" ? new Date().toISOString() : null })
    .eq("id", id);

  revalidatePath("/admin/facturacion");
  revalidatePath("/admin/contabilidad");
}
