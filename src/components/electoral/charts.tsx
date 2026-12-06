"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ESPACIOS } from "@/lib/electoral/espacios";
import { pct1 } from "@/lib/electoral/format";
import type { EspacioKey } from "@/lib/electoral/types";

const axis = {
  stroke: "var(--border)",
  tick: { fill: "var(--muted)", fontSize: 12 },
  tickLine: false,
  axisLine: false,
};

type PuntoEspacios = { name: string } & Partial<Record<EspacioKey, number | null>>;

function Leyenda({ espacios }: { espacios: EspacioKey[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[var(--muted)]">
      {espacios.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 rounded" style={{ background: ESPACIOS[k].color }} />
          {ESPACIOS[k].label}
        </li>
      ))}
    </ul>
  );
}

function CajaTooltip({
  active,
  payload,
  label,
  espacios,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number | null }>;
  label?: string;
  espacios: EspacioKey[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-lg">
      <p className="text-xs font-semibold text-[var(--foreground)]">{label}</p>
      <ul className="mt-1.5 space-y-0.5 text-xs tabular-nums">
        {espacios.map((k) => {
          const v = payload.find((p) => p.dataKey === k)?.value;
          if (v === null || v === undefined) return null;
          return (
            <li key={k} className="flex justify-between gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{ background: ESPACIOS[k].color }} />
                {ESPACIOS[k].label}
              </span>
              <span className="font-semibold">{pct1(v)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Evolución del voto por espacio entre elecciones (porcentaje sobre positivos). */
export function EvolucionEspacios({
  datos,
  espacios,
  height = 300,
}: {
  datos: PuntoEspacios[];
  espacios: EspacioKey[];
  height?: number;
}) {
  const max = Math.max(10, ...datos.flatMap((d) => espacios.map((k) => d[k] ?? 0)));
  const techo = Math.ceil((max + 2) / 10) * 10;
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={datos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" {...axis} interval={0} padding={{ left: 28, right: 36 }} />
          <YAxis {...axis} width={44} domain={[0, techo]} tickFormatter={(v) => `${v}%`} />
          <Tooltip content={<CajaTooltip espacios={espacios} />} cursor={{ stroke: "var(--muted)", strokeWidth: 1 }} />
          {espacios.map((k) => (
            <Line
              key={k}
              type="monotone"
              dataKey={k}
              stroke={ESPACIOS[k].color}
              strokeWidth={2.5}
              dot={{ r: 4, strokeWidth: 0, fill: ESPACIOS[k].color }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <Leyenda espacios={espacios} />
    </div>
  );
}

/**
 * Encuestas (puntos) contra el resultado real (línea punteada) por espacio:
 * se ve de un vistazo quién subestimó o sobrestimó a cada fuerza.
 */
export function EncuestasVsResultado({
  puntos,
  reales,
  espacios,
  height = 300,
}: {
  puntos: PuntoEspacios[];
  reales: Partial<Record<EspacioKey, number>>;
  espacios: EspacioKey[];
  height?: number;
}) {
  const max = Math.max(
    10,
    ...puntos.flatMap((d) => espacios.map((k) => d[k] ?? 0)),
    ...espacios.map((k) => reales[k] ?? 0),
  );
  const techo = Math.ceil((max + 3) / 10) * 10;
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={puntos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" {...axis} interval={0} padding={{ left: 28, right: 36 }} />
          <YAxis {...axis} width={44} domain={[0, techo]} tickFormatter={(v) => `${v}%`} />
          <Tooltip content={<CajaTooltip espacios={espacios} />} cursor={{ stroke: "var(--muted)", strokeWidth: 1 }} />
          {espacios.map((k) =>
            reales[k] !== undefined ? (
              <ReferenceLine
                key={`real-${k}`}
                y={reales[k]}
                stroke={ESPACIOS[k].color}
                strokeDasharray="6 4"
                strokeOpacity={0.7}
                label={{ value: `Real ${pct1(reales[k])}`, position: "insideRight", fill: ESPACIOS[k].color, fontSize: 11, dy: -6 }}
              />
            ) : null,
          )}
          {espacios.map((k) => (
            <Line
              key={k}
              type="monotone"
              dataKey={k}
              stroke={ESPACIOS[k].color}
              strokeWidth={2}
              dot={{ r: 5, strokeWidth: 0, fill: ESPACIOS[k].color }}
              activeDot={{ r: 7 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <Leyenda espacios={espacios} />
      <p className="mt-1 text-[11px] text-[var(--muted)]">Línea punteada: resultado real sobre votos positivos. Puntos: lo que midió cada encuesta.</p>
    </div>
  );
}

export type PuntoImagen = { name: string; positiva: number; negativa: number | null };

/** Imagen positiva del gobernador en el tiempo. */
export function EvolucionImagen({ datos, height = 240 }: { datos: PuntoImagen[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={datos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" {...axis} interval={0} padding={{ left: 28, right: 36 }} />
        <YAxis {...axis} width={44} domain={[0, 80]} ticks={[0, 20, 40, 60, 80]} tickFormatter={(v) => `${v}%`} />
        <Tooltip
          cursor={{ stroke: "var(--muted)", strokeWidth: 1 }}
          formatter={(v, name) => [pct1(Number(v)), name === "positiva" ? "Imagen positiva" : "Imagen negativa"]}
          contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--surface)", fontSize: 12 }}
        />
        <Line type="monotone" dataKey="positiva" stroke="var(--success)" strokeWidth={2.5} dot={{ r: 5, strokeWidth: 0, fill: "var(--success)" }} connectNulls isAnimationActive={false} />
        <Line type="monotone" dataKey="negativa" stroke="var(--danger)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 4, strokeWidth: 0, fill: "var(--danger)" }} connectNulls isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
