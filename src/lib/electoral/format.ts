/** Formatos compartidos del módulo Electoral (seguros para cliente y servidor). */

const dosDecimales = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const unDecimal = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const entero = new Intl.NumberFormat("es-AR");

export const nro = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : entero.format(v));

export const pct1 = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${unDecimal.format(v)} %`;

export const pct2 = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${dosDecimales.format(v)} %`;

/** Diferencia con signo, en puntos porcentuales: "+3,4 pp". */
export function puntos(v: number | null | undefined, decimales = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const f = new Intl.NumberFormat("es-AR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  // Un valor que se redondea a cero no lleva signo («−0,0 pp» no tiene sentido).
  const cero = Math.round(Math.abs(v) * 10 ** decimales) === 0;
  const signo = cero ? "" : v > 0 ? "+" : "−";
  return `${signo}${f.format(Math.abs(v))} pp`;
}

export function delta(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const signo = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${signo}${entero.format(Math.abs(v))}`;
}

function parteFecha(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function fechaLarga(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(parteFecha(iso));
}

export function fechaCorta(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(parteFecha(iso))
    .replace(/\./g, "");
}
