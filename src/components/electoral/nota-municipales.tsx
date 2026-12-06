import { ExternalLink, Info } from "lucide-react";
import { FUENTES_BANCAS } from "@/lib/electoral/concejos";
import type { CargoMunicipalId } from "@/lib/electoral/municipales";

/** Fuente y alcance de los datos de las municipales de 2023, al pie de sus vistas. */
export function NotaMunicipales({
  fuente,
  fuenteNombre,
  cargo,
}: {
  fuente: string;
  fuenteNombre: string;
  cargo?: CargoMunicipalId;
}) {
  return (
    <aside className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-[var(--muted)]">
      <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
      <div className="space-y-1.5">
        <p>
          <strong className="font-semibold text-[var(--foreground)]">Escrutinio final.</strong> Votos por agrupación, subagrupación y lista según el{" "}
          <a
            href={fuente}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
          >
            {fuenteNombre}
            <ExternalLink className="size-3" />
          </a>
          .
        </p>
        <p>
          Se votó con el sistema SIPAD (equivalente a lemas): cada agrupación lleva varias listas y gana el candidato más votado de la
          agrupación más votada. Las internas de cada frente (sublemas) se muestran bajo cada barra.
        </p>
        <p>
          De esta elección solo hay resultados por departamento: no hay datos abiertos por mesa ni por circuito.
          {cargo === "concejales" ? "" : " Las bancas de los concejos están en la vista de concejales."}
        </p>
        {cargo === "concejales" ? (
          <>
            <p>
              <strong className="font-semibold text-[var(--foreground)]">Bancas de concejales.</strong> El Tribunal no publicó una planilla
              con las bancas, así que se calcularon con los votos oficiales: las bancas de cada Concejo se reparten entre los frentes por
              D&apos;Hondt y, dentro de cada frente, entre las listas que reunieron al menos el 10 % de sus votos. El tamaño de cada Concejo
              y el reparto se contrastaron con lo que informó la prensa y coinciden en todos los departamentos donde hay datos publicados, con
              una excepción: en Capital el Tribunal no le asignó la banca que la fórmula le daba a Desarrollo y Libertad. Suman 131
              concejales, y los 44 de Unidos por San Juan son la cifra que publicó Diario de Cuyo para esa coalición.
            </p>
            <p>
              Los nombres vienen de notas de Diario de Cuyo, Tiempo de San Juan y San Juan 8 (2023 a 2026): hay nóminas completas en 11
              departamentos y parciales en otros 6; en Ullum y 9 de Julio no se publicó ningún nombre. Los cargos y bloques son los de la fecha de
              cada nota, y algunos nombres se escriben distinto según el medio. En Angaco, Iglesia y Valle Fértil el tamaño (5 concejales) surge
              de notas de 2017 a 2026; no se publicó el reparto por lista de Iglesia ni de Angaco.
            </p>
            <p>
              En diciembre de 2027 crecen seis Concejos por el Censo 2022: Chimbas (12), Rivadavia (11), Pocito (9), Santa Lucía (9),
              Albardón (7) y San Martín (6).
            </p>
            <ul className="space-y-1 pt-1">
              {FUENTES_BANCAS.map((f) => (
                <li key={f.url}>
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
                  >
                    {f.label}
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </aside>
  );
}
