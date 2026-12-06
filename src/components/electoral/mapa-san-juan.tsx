"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import geoJson from "@/data/electoral/san-juan/mapa.json";
import type { MapaDepto } from "@/lib/electoral/mapa";
import { cn } from "@/lib/utils";

type Geo = {
  viewBox: [number, number, number, number];
  granSanJuan: { viewBox: [number, number, number, number]; slugs: string[] };
  departamentos: { slug: string; nombre: string; d: string; cx: number; cy: number; area: number }[];
};
const GEO = geoJson as unknown as Geo;


type Vista = "provincia" | "gran";

/** Superficie mínima (en unidades del mapa) para rotular un departamento en la vista provincial. */
const AREA_ROTULO = 7000;

/**
 * Mapa temático de los 19 departamentos de San Juan (límites del IGN), dibujado en SVG sin
 * librerías. Cada departamento se colorea con lo que se le pase en `datos`; pasando el cursor
 * (o enfocándolo con el teclado) se ve su detalle, y al tocarlo se navega a su `href`.
 * En pantallas táctiles, el primer toque selecciona y el segundo navega.
 */
export function MapaSanJuan({
  datos,
  leyenda,
  destacado,
  vistaInicial,
  zoom = true,
  detalle = true,
  ariaLabel = "Mapa de los departamentos de San Juan",
  className,
}: {
  datos: Record<string, MapaDepto>;
  leyenda?: { color: string; label: string }[];
  /** Departamento resaltado con un contorno (por ejemplo, el de la página actual). */
  destacado?: string;
  vistaInicial?: Vista;
  /** Muestra el selector «Toda la provincia / Gran San Juan». */
  zoom?: boolean;
  /** Muestra el recuadro con el detalle del departamento bajo el cursor. */
  detalle?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [vista, setVista] = useState<Vista>(vistaInicial ?? "provincia");
  const [activo, setActivo] = useState<string | null>(null);

  const gran = vista === "gran";
  const viewBox = (gran ? GEO.granSanJuan.viewBox : GEO.viewBox).join(" ");
  const [vx, vy, vw, vh] = gran ? GEO.granSanJuan.viewBox : GEO.viewBox;
  const tamRotulo = gran ? 2.4 : 16;

  // El departamento activo se dibuja al final para que su contorno quede por encima.
  const orden = useMemo(() => {
    const fin = [activo, destacado].filter((s): s is string => !!s);
    return [...GEO.departamentos].sort((a, b) => fin.indexOf(a.slug) - fin.indexOf(b.slug));
  }, [activo, destacado]);

  const info = activo ? datos[activo] : undefined;
  const nombreActivo = activo ? GEO.departamentos.find((d) => d.slug === activo)?.nombre : undefined;

  return (
    <div className={cn("space-y-3", className)}>
      {zoom ? (
        <div role="group" aria-label="Encuadre del mapa" className="flex flex-wrap gap-1.5">
          {(
            [
              ["provincia", "Toda la provincia"],
              ["gran", "Gran San Juan"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={vista === v}
              onClick={() => setVista(v)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                vista === v
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-2)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <svg
        viewBox={viewBox}
        role="group"
        aria-label={ariaLabel}
        className="mx-auto h-auto w-full max-w-[460px] overflow-hidden rounded-xl"
        onPointerLeave={() => setActivo(null)}
      >
        {orden.map((d) => {
          const dato = datos[d.slug];
          const sel = d.slug === activo;
          const dest = d.slug === destacado;
          const etiqueta = [dato?.titulo ?? d.nombre, ...(dato?.lineas ?? []).map((l) => `${l.k}: ${l.v}`)].join(". ");
          const trazo = (
            <path
              d={d.d}
              fillRule="evenodd"
              fill={dato?.fill ?? "var(--surface-2)"}
              fillOpacity={dato ? (dato.opacidad ?? 1) : 1}
              stroke={sel || dest ? "var(--foreground)" : "var(--surface)"}
              strokeWidth={sel || dest ? 2 : 1}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              className={cn("transition-[fill-opacity] duration-150", dato?.href && "cursor-pointer")}
            >
              <title>{etiqueta}</title>
            </path>
          );
          const manejadores = {
            onPointerEnter: () => setActivo(d.slug),
            onFocus: () => setActivo(d.slug),
            onBlur: () => setActivo((a) => (a === d.slug ? null : a)),
          };
          return dato?.href ? (
            <Link
              key={d.slug}
              href={dato.href}
              prefetch={false}
              aria-label={etiqueta}
              className="outline-none focus-visible:[&_path]:stroke-[var(--primary)]"
              {...manejadores}
              onClick={(e) => {
                // Táctil: el primer toque muestra el detalle; el segundo navega.
                const tipo = (e.nativeEvent as PointerEvent).pointerType;
                if (tipo === "touch" && activo !== d.slug) {
                  e.preventDefault();
                  setActivo(d.slug);
                }
              }}
            >
              {trazo}
            </Link>
          ) : (
            <g key={d.slug} tabIndex={0} role="img" aria-label={etiqueta} className="outline-none" {...manejadores}>
              {trazo}
            </g>
          );
        })}

        {GEO.departamentos.map((d) => {
          // En el zoom solo se rotula lo que cae bien adentro del encuadre (así no se cortan los nombres).
          const visible = gran
            ? d.cx > vx + 6 && d.cx < vx + vw - 6 && d.cy > vy + 3 && d.cy < vy + vh - 3
            : d.area >= AREA_ROTULO;
          if (!visible) return null;
          return (
            <text
              key={d.slug}
              x={d.cx}
              y={d.cy}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={tamRotulo}
              fontWeight={600}
              fill="var(--foreground)"
              stroke="var(--surface)"
              strokeWidth={tamRotulo * 0.28}
              strokeLinejoin="round"
              paintOrder="stroke"
              pointerEvents="none"
              className="select-none"
            >
              {d.nombre}
            </text>
          );
        })}
      </svg>

      {leyenda?.length ? (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--muted)]">
          {leyenda.map((l) => (
            <li key={l.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: l.color }} />
              {l.label}
            </li>
          ))}
        </ul>
      ) : null}

      {detalle ? (
        <div
          aria-live="polite"
          className="min-h-[88px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm"
        >
          {activo && nombreActivo ? (
            <>
              <p className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <MapPin className="size-3.5 text-[var(--primary)]" />
                  {info?.titulo ?? nombreActivo}
                </span>
                {info?.href ? (
                  <Link href={info.href} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline">
                    Ver detalle
                    <ArrowRight className="size-3" />
                  </Link>
                ) : null}
              </p>
              {info?.lineas?.length ? (
                <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                  {info.lineas.map((l) => (
                    <div key={l.k} className="contents">
                      <dt className="text-[var(--muted)]">{l.k}</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                        {l.color ? <span aria-hidden className="size-2 rounded-full" style={{ background: l.color }} /> : null}
                        {l.v}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              Pasá el cursor por un departamento (o tocalo) para ver su resultado. Los límites son del Instituto Geográfico Nacional.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
