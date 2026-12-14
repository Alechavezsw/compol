/** Indicador de operativo en curso: el mapa se actualiza solo cada pocos segundos. */
export function LiveBadge() {
  return (
    <span className="pointer-events-none absolute top-3 left-14 z-[1000] inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-[#070b14]/90 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-emerald-200 uppercase backdrop-blur">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
      </span>
      En vivo
    </span>
  );
}
