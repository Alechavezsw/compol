"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Info, RefreshCw } from "lucide-react";
import { createUserAction, type ActionState } from "../../actions";
import { Field, FormMessage, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";
import { SAN_JUAN_DEPARTAMENTOS, type IncidenceScope } from "@/lib/incidence";
import type { UserRole } from "@/lib/types";

function randomPassword() {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%";
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function UserForm({
  organizations,
  defaultRole = "surveyor",
  defaultOrganization = "",
  returnTo,
}: {
  organizations: { id: string; name: string }[];
  defaultRole?: UserRole;
  defaultOrganization?: string;
  returnTo?: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(createUserAction, {});
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [password, setPassword] = useState("");
  const [incidenceScope, setIncidenceScope] = useState<IncidenceScope | "">("");
  const [departments, setDepartments] = useState<string[]>([]);

  const centralAdmin = role === "super_admin";
  const showIncidence = role === "politico" || role === "org_admin" || role === "org_analyst";

  function toggleDepartment(slug: string) {
    setDepartments((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      {returnTo ? <input type="hidden" name="volver" value={returnTo} /> : null}
      <Field label="Nombre y apellido">
        <Input name="full_name" required placeholder="Diego Ferreyra" autoFocus />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Correo">
          <Input name="email" type="email" required placeholder="persona@organismo.gob.ar" />
        </Field>
        <Field label="Teléfono" hint="Opcional">
          <Input name="phone" placeholder="+54 9 260 400 0000" />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Rol">
          <Select
            name="role"
            value={role}
            onChange={(e) => {
              const next = e.target.value as UserRole;
              setRole(next);
              if (next !== "politico" && next !== "org_admin" && next !== "org_analyst") {
                setIncidenceScope("");
                setDepartments([]);
              }
            }}
          >
            <optgroup label="Político">
              <option value="org_admin">Político · edita</option>
              <option value="politico">Político · solo mira</option>
            </optgroup>
            <option value="surveyor">Encuestador</option>
            <option value="super_admin">Central</option>
          </Select>
        </Field>

        <Field
          label="Organización"
          hint={
            centralAdmin
              ? "La central no pertenece a ningún político."
              : "Opcional. Podés asignarla después desde el listado."
          }
        >
          <Select
            name="organization_id"
            disabled={centralAdmin}
            defaultValue={centralAdmin ? "" : defaultOrganization}
          >
            <option value="">Sin organización</option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {showIncidence ? (
        <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
          <Field
            label="Zona de incidencia"
            hint="Territorio político sobre el que opera o lee: provincia entera o departamentos."
          >
            <Select
              name="incidence_scope"
              value={incidenceScope}
              onChange={(e) => {
                const next = e.target.value as IncidenceScope | "";
                setIncidenceScope(next);
                if (next !== "departamentos") setDepartments([]);
              }}
            >
              <option value="">Sin definir todavía</option>
              <option value="provincia">Toda la provincia (San Juan)</option>
              <option value="departamentos">Por departamento</option>
            </Select>
          </Field>

          <aside className="flex gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs leading-relaxed text-[var(--muted)]">
            <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--primary)]" />
            <p>
              La zona de incidencia indica el mapa territorial de este perfil: si es toda la
              provincia o solo algunos departamentos. Sirve para enfocar informes, estimaciones y
              lectura electoral; no limita el acceso técnico a la cuenta.
            </p>
          </aside>

          {incidenceScope === "departamentos" ? (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-[var(--foreground)]">
                Departamentos de San Juan
              </legend>
              <p className="text-xs text-[var(--muted)]">
                Marcá uno o más. Quedan asociados a este perfil.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SAN_JUAN_DEPARTAMENTOS.map((d) => {
                  const checked = departments.includes(d.slug);
                  return (
                    <label
                      key={d.slug}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] transition-colors hover:border-[color-mix(in_oklab,var(--primary)_30%,var(--border))]"
                    >
                      <input
                        type="checkbox"
                        name="incidence_departments"
                        value={d.slug}
                        checked={checked}
                        onChange={() => toggleDepartment(d.slug)}
                        className="size-4 rounded border-[var(--border)] accent-[var(--primary)]"
                      />
                      {d.nombre}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </div>
      ) : null}

      <Field
        label="Contraseña inicial"
        htmlFor="contrasena-inicial"
        hint="Mínimo 8 caracteres. Entregásela a la persona por un canal seguro."
      >
        <div className="flex gap-2">
          <Input
            id="contrasena-inicial"
            name="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="font-mono"
          />
          <button
            type="button"
            onClick={() => setPassword(randomPassword())}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
          >
            <RefreshCw className="size-3.5" />
            Generar
          </button>
        </div>
      </Field>

      {state.error ? <FormMessage>{state.error}</FormMessage> : null}

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <SubmitButton pendingLabel="Creando…">Crear usuario</SubmitButton>
        <Link
          href={returnTo ?? "/admin/usuarios"}
          className="text-sm font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
