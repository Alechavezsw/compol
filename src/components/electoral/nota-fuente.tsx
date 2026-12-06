import { ExternalLink, Info } from "lucide-react";

/** Aviso de fuente y alcance de los datos, al pie de cada vista. */
export function NotaFuente({ eleccion, extra }: { eleccion?: { fuente: string; nombre: string } | null; extra?: React.ReactNode }) {
  return (
    <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
      <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
      <div className="space-y-1.5">
        <p>
          <strong className="font-semibold text-[var(--foreground)]">Escrutinio provisorio.</strong> Resultados por mesa publicados como datos abiertos por la Dirección Nacional Electoral (Ministerio del Interior). Pueden diferir levemente del escrutinio definitivo.
          {eleccion ? (
            <>
              {" "}
              <a
                href={eleccion.fuente}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
              >
                Archivo de {eleccion.nombre}
                <ExternalLink className="size-3" />
              </a>
            </>
          ) : null}
        </p>
        <p>
          Los distritos son los circuitos electorales. Circuitos y departamentos se pueden comparar entre elecciones; los números de mesa no, porque se reasignan en cada elección.
        </p>
        {extra}
      </div>
    </aside>
  );
}
