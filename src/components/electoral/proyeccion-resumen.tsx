import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { nro, pct1, puntos } from "@/lib/electoral/format";
import { ESPACIOS_PROY, type Proyeccion } from "@/lib/electoral/proyeccion";
import type { Hallazgo } from "@/lib/electoral/proyeccion-texto";
import type { EspacioKey } from "@/lib/electoral/types";
import { cn } from "@/lib/utils";

const pct0 = (v: number) => `${Math.round(v)} %`;

function Punto({ espacio }: { espacio: EspacioKey }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: ESPACIOS[espacio].color }} />;
}

/** Cuatro indicadores: favorito provincial, departamentos, bancas de los Concejos e insumos del modelo. */
export function KpisProyeccion({ p }: { p: Proyeccion }) {
  const prov = p.provincia;
  const lider = prov.lider;
  const enDeptos = ESPACIOS_PROY.filter((k) => prov.deptosGanados[k] > 0).sort((a, b) => prov.deptosGanados[b] - prov.deptosGanados[a]);
  const enBancas = ESPACIOS_PROY.filter((k) => (p.bancas.proy[k] ?? 0) > 0).sort((a, b) => (p.bancas.proy[b] ?? 0) - (p.bancas.proy[a] ?? 0));
  const enc = p.parametros.encuesta;
  return (
    <section aria-label="Indicadores de la proyección" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Favorito en la provincia</p>
        <p className="mt-3 flex items-center gap-2 text-[15px] font-semibold text-[var(--foreground)]">
          <Punto espacio={lider} />
          {ESPACIOS[lider].label}
        </p>
        <p className="display mt-1 text-[30px] leading-none tabular-nums">{pct1(prov.proy[lider])}</p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Gana el {pct0(prov.probGana[lider])} de las simulaciones · {puntos(prov.margen).replace("+", "")} sobre {ESPACIOS[prov.segundo].label}
        </p>
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Departamentos que lidera cada espacio</p>
        <ul className="mt-3 space-y-1.5">
          {enDeptos.map((k) => (
            <li key={k} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <Punto espacio={k} />
                <span className="truncate">{ESPACIOS[k].label}</span>
              </span>
              <span className="display text-xl tabular-nums">{prov.deptosGanados[k]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--muted)]">de 19, en la proyección puntual</p>
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Concejales desde diciembre de 2027</p>
        <ul className="mt-3 space-y-1.5">
          {enBancas.map((k) => {
            const antes = p.bancas.actual[k] ?? 0;
            const ahora = p.bancas.proy[k] ?? 0;
            return (
              <li key={k} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <Punto espacio={k} />
                  <span className="truncate">{ESPACIOS[k].label}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="display text-xl">{ahora}</span>
                  <span className="ml-1.5 text-xs text-[var(--muted)]">hoy {antes}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {nro(p.bancas.total2027)} bancas (hoy {nro(p.bancas.total2023)}: seis Concejos crecen)
          {p.parametros.libConcejos === "municipal"
            ? ` · libertarios al ${pct0(p.parametros.ratioLib * 100)} de su porcentaje, como en las municipales de 2023`
            : " · libertarios con su porcentaje completo (techo)"}
        </p>
      </Card>

      <Card className="p-5">
        <p className="text-[13px] font-medium text-[var(--muted)]">Qué sostiene la proyección</p>
        <p className="mt-3 text-[15px] font-semibold text-[var(--foreground)]">{enc ? enc.etiqueta : "Solo historia electoral"}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {enc
            ? `${nro(enc.n)} casos con voto definido${p.encuesta ? ` · pesa ${pct0(p.encuesta.peso.m * 100)} en la ventaja` : ""}`
            : `${p.fotos.length} elecciones ponderadas por cercanía`}
        </p>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Error típico supuesto: <strong className="font-semibold text-[var(--foreground)]">±{p.incertidumbre.prov.m.toFixed(1).replace(".", ",")} pp</strong> en la ventaja provincial y{" "}
          <strong className="font-semibold text-[var(--foreground)]">±{p.incertidumbre.dep.m.toFixed(0)} pp</strong> por departamento.
        </p>
      </Card>
    </section>
  );
}

/** Total provincial: proyección contra la última elección, con la probabilidad de ganar de cada espacio. */
export function BarrasProvincia({ p }: { p: Proyeccion }) {
  const prov = p.provincia;
  const filas = ESPACIOS_PROY.filter((k) => prov.proy[k] >= 0.5 || prov.ultima[k] >= 0.5);
  const max = Math.max(...filas.map((k) => Math.max(prov.proy[k], prov.ultima[k])), 1) * 1.08;
  return (
    <div>
      <ul className="space-y-4">
        {filas.map((k) => {
          const d = prov.proy[k] - prov.ultima[k];
          return (
            <li key={k}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                  <Punto espacio={k} />
                  <span className="truncate">{ESPACIOS[k].label}</span>
                </p>
                <p className="shrink-0 text-sm tabular-nums">
                  <span className="font-semibold">{pct1(prov.proy[k])}</span>
                  <span className={cn("ml-2 text-xs", Math.abs(d) < 0.05 ? "text-[var(--muted)]" : d > 0 ? "text-[var(--success)]" : "text-[var(--danger)]")}>
                    {puntos(d)}
                  </span>
                </p>
              </div>
              <div className="relative mt-1.5 h-3 rounded-full bg-[var(--surface-2)]">
                <div className="h-full rounded-full" style={{ width: `${(prov.proy[k] / max) * 100}%`, background: ESPACIOS[k].color }} />
                <span
                  aria-hidden
                  className="absolute top-[-3px] h-[18px] w-[3px] rounded-full bg-[var(--foreground)]"
                  style={{ left: `calc(${(prov.ultima[k] / max) * 100}% - 1.5px)` }}
                  title={`Última elección: ${pct1(prov.ultima[k])}`}
                />
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                Última elección {pct1(prov.ultima[k])} · gana la provincia en {pct0(prov.probGana[k])} de las simulaciones
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[11px] leading-relaxed text-[var(--muted)]">
        La marca vertical es el resultado de {p.ultimaEleccion?.label ?? "la última elección"}. El total provincial pondera cada departamento por sus votos.
      </p>
    </div>
  );
}

const TONO: Record<Hallazgo["tono"], { icon: typeof Info; clase: string; icono: string }> = {
  ok: { icon: CheckCircle2, clase: "border-l-[var(--success)]", icono: "text-[var(--success)]" },
  alerta: { icon: AlertTriangle, clase: "border-l-[var(--warning)]", icono: "text-[var(--warning)]" },
  info: { icon: Info, clase: "border-l-[var(--primary)]", icono: "text-[var(--primary)]" },
};

/** Comparaciones y alertas calculadas a partir del modelo (determinísticas: la IA no inventa ninguna). */
export function ListaHallazgos({ hallazgos }: { hallazgos: Hallazgo[] }) {
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {hallazgos.map((h) => {
        const t = TONO[h.tono];
        const Icono = t.icon;
        return (
          <li key={h.id} className={cn("rounded-2xl border border-l-4 border-[var(--border)] bg-[var(--surface)] p-4", t.clase)}>
            <p className="flex items-start gap-2 text-sm font-semibold text-[var(--foreground)]">
              <Icono className={cn("mt-0.5 size-4 shrink-0", t.icono)} />
              {h.titulo}
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">{h.detalle}</p>
          </li>
        );
      })}
    </ul>
  );
}
