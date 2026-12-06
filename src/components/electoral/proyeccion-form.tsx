import Form from "next/form";
import { RefreshCw } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import type { FuentePropia } from "@/lib/electoral/encuestas-propias";
import { fechaCorta, nro } from "@/lib/electoral/format";
import { MOV_MAX, aQuery, type ParamsProyeccion } from "@/lib/electoral/proyeccion-params";

const valor = (n: number) => (n ? String(n) : "");

/**
 * Escenario de la proyección. Es un formulario GET: lo que se elige queda en la URL, así el escenario se
 * puede compartir y funciona sin JavaScript.
 */
export function FormularioEscenario({
  params,
  activa,
  fuentes,
  basePath,
}: {
  params: ParamsProyeccion;
  activa: string;
  fuentes: FuentePropia[];
  basePath: string;
}) {
  const reset = params.org ? `${basePath}?org=${params.org}` : basePath;
  return (
    <Form action={basePath} key={`${aQuery(params)}|${activa}`} className="space-y-5">
      {params.org ? <input type="hidden" name="org" value={params.org} /> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div>
            <Label htmlFor="enc">Encuesta que se suma a la historia</Label>
            <Select id="enc" name="enc" defaultValue={activa}>
              <option value="ninguna">Solo historia (sin encuesta)</option>
              {fuentes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.surveyTitle} · {f.fecha ? fechaCorta(f.fecha) : "sin fecha"} · {nro(f.decididos)} casos
                </option>
              ))}
              <option value="manual">Cargar una encuesta a mano</option>
            </Select>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              {fuentes.length
                ? "Se detectaron preguntas de intención de voto en las encuestas de la organización."
                : "No se detectó ninguna pregunta de intención de voto en las encuestas de la organización: se puede cargar una a mano."}
            </p>
          </div>

        </div>

        <div>
          <p className="text-[13px] font-medium text-[var(--foreground)]">¿Qué pasaría si…? (puntos, en todos los departamentos)</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Mueve la proyección para probar un escenario. Cero deja el modelo como está; el máximo es ±{MOV_MAX}.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["mov_m", "Ventaja del peronismo", params.mov.m, "Positivo favorece al peronismo; negativo, a Juntos / Orreguismo."],
                ["mov_lib", "Libertarios", params.mov.lib, "Lo que suman o restan los libertarios."],
                ["mov_izq", "Izquierda", params.mov.izq, "Lo que suma o resta la izquierda."],
              ] as const
            ).map(([name, label, v, hint]) => (
              <div key={name}>
                <Label htmlFor={name} className="text-xs">
                  {label}
                </Label>
                <Input id={name} name={name} type="number" inputMode="decimal" min={-MOV_MAX} max={MOV_MAX} step="0.5" defaultValue={valor(v)} placeholder="0" aria-describedby={`${name}-hint`} />
                <p id={`${name}-hint`} className="mt-1 text-[11px] leading-snug text-[var(--muted)]">
                  {hint}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <details open={activa === "manual"} className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[var(--foreground)]">Datos de la encuesta cargada a mano</summary>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Porcentaje de cada espacio entre quienes ya definieron su voto (se reescala a 100). Se usa solo si arriba elegís «Cargar una encuesta a mano».
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {(
            [
              ["man_pe", "Peronismo", params.manual.pe],
              ["man_ca", "Juntos / Orreguismo", params.manual.ca],
              ["man_li", "Libertarios", params.manual.li],
              ["man_iz", "Izquierda", params.manual.iz],
              ["man_ot", "Otros", params.manual.ot],
            ] as const
          ).map(([name, label, v]) => (
            <div key={name}>
              <Label htmlFor={name} className="text-xs">
                {label} %
              </Label>
              <Input id={name} name={name} type="number" inputMode="decimal" min={0} max={100} step="0.1" defaultValue={valor(v)} placeholder="0" />
            </div>
          ))}
        </div>
        <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
          <div>
            <Label htmlFor="man_n" className="text-xs">
              Casos con voto definido
            </Label>
            <Input id="man_n" name="man_n" type="number" inputMode="numeric" min={1} max={100000} step="1" defaultValue={params.manual.n} />
          </div>
          <div>
            <Label htmlFor="man_f" className="text-xs">
              Fin del trabajo de campo
            </Label>
            <Input id="man_f" name="man_f" type="date" defaultValue={params.manual.fecha} />
          </div>
        </div>
      </details>

      <div className="max-w-xl">
        <Label htmlFor="lc">Bancas de concejales: cómo se miden los libertarios</Label>
        <Select id="lc" name="lc" defaultValue={params.libConcejos}>
          <option value="municipal">Con su rendimiento en elecciones municipales (2023)</option>
          <option value="nacional">Con su porcentaje proyectado completo (techo)</option>
        </Select>
        <p className="mt-1.5 text-xs text-[var(--muted)]">
          Los Concejos se eligen en elecciones locales, donde los libertarios rindieron mucho menos que en las nacionales. Solo afecta el reparto de bancas.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">
          <RefreshCw className="size-4" />
          Recalcular
        </Button>
        <ButtonLink href={reset} variant="outline">
          Restablecer
        </ButtonLink>
      </div>
    </Form>
  );
}
