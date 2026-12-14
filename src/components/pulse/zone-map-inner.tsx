"use client";

import { useEffect } from "react";
import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { LiveBadge } from "@/components/results/live-badge";

export type MapZone = {
  index: number;
  name: string;
  center: [number, number];
  /** Radio en píxeles: crece con la cantidad de casos. */
  radius: number;
  color: string;
  value: string;
  /** Menos casos que la base mínima: el dato se lee con cuidado. */
  few: boolean;
};

export type MapDot = { id: number; point: [number, number]; color: string };

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length)
      map.fitBounds(points, { padding: [56, 56], maxZoom: 13 });
    // Solo al montar: filtrar no tiene que mover el mapa bajo los dedos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/**
 * Los íconos se guardan por contenido: si una zona no cambió entre dos
 * actualizaciones en vivo, Leaflet conserva su burbuja; si cambió, la vuelve a
 * crear y la animación de entrada marca que llegó algo nuevo.
 */
const ORB_CACHE = new Map<string, L.DivIcon>();

function orbIcon(zone: MapZone, active: boolean, dimmed: boolean) {
  const size = Math.round(zone.radius * 2);
  const html =
    `<div class="zone-orb${active ? " is-active" : ""}${dimmed ? " is-dim" : ""}" style="--c:${zone.color};--d:${size}px;--speed:${(3.6 - Math.min(1.6, size / 60)).toFixed(2)}s">` +
    `<span class="zone-orb-ring"></span><span class="zone-orb-ring zone-orb-ring-late"></span>` +
    `<span class="zone-orb-core"><span class="zone-orb-value">${escapeHtml(zone.value)}</span>` +
    `<span class="zone-orb-name">${escapeHtml(zone.name)}</span>` +
    `${zone.few ? `<span class="zone-orb-few">pocos casos</span>` : ""}</span>` +
    `</div>`;
  let icon = ORB_CACHE.get(html);
  if (!icon) {
    if (ORB_CACHE.size > 400) ORB_CACHE.clear();
    icon = L.divIcon({
      html,
      className: "zone-orb-host",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
    ORB_CACHE.set(html, icon);
  }
  return icon;
}

export function ZoneMapInner({
  zones,
  dots,
  selected,
  onSelect,
  compact = false,
  live = false,
}: {
  zones: MapZone[];
  /** Si viene, se dibujan los casos de a uno en lugar de las zonas. */
  dots: MapDot[] | null;
  selected: number | null;
  onSelect: (zone: number) => void;
  /** Altura fija más baja, para cuando va al lado de poco contenido. */
  compact?: boolean;
  /** Operativo en curso: indicador "En vivo" sobre el mapa. */
  live?: boolean;
}) {
  const centers = zones.map((z) => z.center);
  const start: [number, number] = centers[0] ??
    dots?.[0]?.point ?? [-31.5375, -68.5364];

  return (
    <>
      <MapContainer
        center={start}
        zoom={12}
        scrollWheelZoom={false}
        preferCanvas={(dots?.length ?? 0) > 1500}
        className={
          compact
            ? "field-map h-[460px] w-full"
            : "field-map h-[440px] w-full xl:h-[690px]"
        }
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <Fit
          points={centers.length ? centers : (dots ?? []).map((d) => d.point)}
        />
        {dots
          ? dots.map((dot) => (
              <CircleMarker
                key={`dot-${dot.id}`}
                center={dot.point}
                radius={5}
                className="pulse-bubble field-map-dot"
                pathOptions={{
                  color: "#070b14",
                  weight: 1,
                  fillColor: dot.color,
                  fillOpacity: 0.9,
                }}
              />
            ))
          : zones.map((zone) => {
              const active = selected === zone.index;
              const dimmed = selected !== null && !active;
              return (
                <Marker
                  key={`zone-${zone.index}`}
                  position={zone.center}
                  icon={orbIcon(zone, active, dimmed)}
                  zIndexOffset={active ? 1000 : Math.round(zone.radius)}
                  title={`${zone.name}: ${zone.value}`}
                  eventHandlers={{ click: () => onSelect(zone.index) }}
                />
              );
            })}
      </MapContainer>
      {live ? <LiveBadge /> : null}
    </>
  );
}
