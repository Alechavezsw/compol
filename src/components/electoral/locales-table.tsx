"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { nro } from "@/lib/electoral/format";

export type FilaLocal = {
  id: string;
  nombre: string;
  direccion: string;
  localidad: string;
  depto: string;
  deptoSlug: string;
  circuito: string;
  mesas: number;
  electores: number;
};

const PAGINA = 40;

/** Locales de votación de la última elección, con buscador por escuela, calle o departamento. */
export function LocalesTable({ filas }: { filas: FilaLocal[] }) {
  const [q, setQ] = useState("");
  const [limite, setLimite] = useState(PAGINA);

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return filas;
    return filas.filter((f) => `${f.nombre} ${f.direccion} ${f.localidad} ${f.depto} ${f.circuito}`.toLowerCase().includes(t));
  }, [filas, q]);

  return (
    <div>
      <label className="relative mb-4 block w-full max-w-sm">
        <span className="sr-only">Buscar local de votación</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimite(PAGINA);
          }}
          placeholder="Buscar escuela, calle o departamento…"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--primary)_25%,transparent)]"
        />
      </label>
      <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
              <th scope="col" className="px-3 py-2.5">Local de votación</th>
              <th scope="col" className="px-3 py-2.5">Departamento</th>
              <th scope="col" className="px-3 py-2.5">Distrito</th>
              <th scope="col" className="px-3 py-2.5 text-right">Mesas</th>
              <th scope="col" className="px-3 py-2.5 text-right">Electores</th>
            </tr>
          </thead>
          <tbody>
            {visibles.slice(0, limite).map((f) => (
              <tr key={f.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                <td className="px-3 py-2.5">
                  <span className="font-semibold">{f.nombre}</span>
                  <span className="block text-xs text-[var(--muted)]">
                    {f.direccion}
                    {f.localidad ? ` · ${f.localidad}` : ""}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <Link href={`/cliente/electoral/territorio/${f.deptoSlug}`} className="hover:text-[var(--primary)] hover:underline">
                    {f.depto}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-[var(--muted)]">{f.circuito}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.mesas)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{nro(f.electores)}</td>
              </tr>
            ))}
            {visibles.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center text-sm text-[var(--muted)]">
                  Ningún local coincide con “{q}”.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]" aria-live="polite">
        <span>
          Mostrando {nro(Math.min(limite, visibles.length))} de {nro(visibles.length)} locales
        </span>
        {limite < visibles.length ? (
          <button
            type="button"
            onClick={() => setLimite((l) => l + PAGINA)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-2)]"
          >
            Ver {nro(Math.min(PAGINA, visibles.length - limite))} más
          </button>
        ) : null}
      </div>
    </div>
  );
}
