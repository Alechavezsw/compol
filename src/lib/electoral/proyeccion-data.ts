import "server-only";
import { resolveClientOrganization } from "@/lib/admin-org";
import { computeAnalytics, loadSurveyData, type SurveyAnalytics, type SurveyData } from "@/lib/analytics";
import { requireClientViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ENCUESTAS } from "./encuestas";
import {
  clasificarDistribucion,
  deptoDeZona,
  entradaDesdeFuente,
  idFuente,
  mejorPreguntaDeVoto,
  type FuentePropia,
  type OpcionDist,
} from "./encuestas-propias";
import { getEleccionesCompletas, getMunicipales, getTerritorio } from "./data";
import {
  agregar,
  calibrarEncuestas,
  proyectar,
  type CalibracionEncuestas,
  type EncuestaEntrada,
  type Entradas,
  type Proyeccion,
} from "./proyeccion";
import { armarEntradas } from "./proyeccion-entradas";
import { entradaManual, type ParamsProyeccion } from "./proyeccion-params";
import { hallazgosDe, type ContextoTexto, type Hallazgo } from "./proyeccion-texto";

const ELECCIONES = ["2021-generales", "2023-generales", "2025-legislativas"];

type Base = { entradas: Entradas; calibracion: CalibracionEncuestas; contexto: ContextoTexto };
let base: Promise<Base> | null = null;

/** Datos históricos y calibración: no dependen del usuario, se calculan una vez por proceso. */
export function cargarBase(): Promise<Base> {
  base ??= (async () => {
    const [elecciones, municipales] = await Promise.all([getEleccionesCompletas(ELECCIONES), getMunicipales()]);
    const entradas = armarEntradas(elecciones, getTerritorio(), municipales);
    const calibracion = calibrarEncuestas(ENCUESTAS, entradas.reales);
    const lib = (id: string) => {
      const f = entradas.fotos.find((x) => x.id === id);
      return f ? agregar(f.shares, f.votos).libertario : null;
    };
    const municipal = lib("2023-municipales");
    const nacional = lib("2023-generales");
    return {
      entradas,
      calibracion,
      contexto: {
        calibracion,
        libertariosMunicipal: municipal !== null && nacional !== null ? { municipal, nacional } : null,
      },
    };
  })();
  // Si falla la carga, que el próximo pedido pueda reintentar.
  base.catch(() => {
    base = null;
  });
  return base;
}

// ------------------------------------------------------------------ encuestas propias

type Detectada = { fuente: FuentePropia; data: SurveyData; analytics: SurveyAnalytics; questionId: string };

const MIN_CASOS = 30;
const MAX_ENCUESTAS = 6;

/** Busca, en las encuestas de la organización, preguntas de intención de voto con casos suficientes. */
async function detectarFuentes(orgId: string): Promise<Detectada[]> {
  const supabase = await createClient();
  const { data: filas } = await supabase
    .from("surveys")
    .select("id, title, status, updated_at")
    .eq("organization_id", orgId)
    .neq("status", "borrador")
    .order("updated_at", { ascending: false })
    .limit(MAX_ENCUESTAS);

  const resultados = await Promise.all(
    ((filas ?? []) as { id: string; title: string }[]).map(async (s): Promise<Detectada | null> => {
      try {
        const data = await loadSurveyData(supabase, s.id);
        if (!data) return null;
        const analytics = computeAnalytics(data);
        if (analytics.totals.completed < MIN_CASOS) return null;
        const mejor = mejorPreguntaDeVoto(
          analytics.questions.map((q) => ({
            id: q.question.id,
            text: q.question.text,
            type: q.question.type,
            distribution: q.distribution.map((d) => ({ name: d.name, value: d.value })),
          })),
        );
        if (!mejor || !mejor.voto.shares || mejor.voto.decididos < MIN_CASOS) return null;
        const fuente: FuentePropia = {
          id: idFuente(s.id, mejor.questionId),
          surveyId: s.id,
          surveyTitle: s.title,
          questionId: mejor.questionId,
          questionText: mejor.text,
          fecha: analytics.totals.lastResponseAt ? analytics.totals.lastResponseAt.slice(0, 10) : null,
          n: mejor.voto.total,
          decididos: mejor.voto.decididos,
          indecisos: mejor.voto.indecisos,
          provincia: mejor.voto.shares,
          mapeo: mejor.voto.mapeo,
        };
        return { fuente, data, analytics, questionId: mejor.questionId };
      } catch {
        return null;
      }
    }),
  );
  return resultados
    .filter((x): x is Detectada => x !== null)
    .sort((a, b) => (b.fuente.fecha ?? "").localeCompare(a.fuente.fecha ?? ""));
}

/** Si la encuesta tiene zonas que se reconocen como departamentos, arma el desglose de cada uno. */
function desglosePorDepto(d: Detectada, deptos: { slug: string; nombre: string }[]): EncuestaEntrada["deptos"] {
  const porSlug = new Map<string, Map<string, number>>();
  for (const z of d.analytics.byZone) {
    if (z.value < MIN_CASOS) continue;
    const slug = deptoDeZona(z.name, deptos);
    if (!slug) continue;
    const q = computeAnalytics(d.data, { zone: z.name }).questions.find((x) => x.question.id === d.questionId);
    if (!q) continue;
    const acc = porSlug.get(slug) ?? new Map<string, number>();
    for (const o of q.distribution) acc.set(o.name, (acc.get(o.name) ?? 0) + o.value);
    porSlug.set(slug, acc);
  }
  const out: EncuestaEntrada["deptos"] = {};
  for (const [slug, acc] of porSlug) {
    const dist: OpcionDist[] = [...acc.entries()].map(([name, value]) => ({ name, value }));
    const voto = clasificarDistribucion(dist);
    if (voto.shares && voto.decididos >= MIN_CASOS) out[slug] = { n: voto.decididos, shares: voto.shares };
  }
  return out;
}

// ------------------------------------------------------------------ escenario

export type Escenario = {
  proyeccion: Proyeccion;
  contexto: ContextoTexto;
  hallazgos: Hallazgo[];
  calibracion: CalibracionEncuestas;
  /** Encuestas propias con intención de voto detectadas, de la más reciente a la más antigua. */
  fuentes: FuentePropia[];
  /** Lo que realmente se usó: «ninguna», «manual» o el id de una encuesta propia. */
  fuenteActiva: string;
  organizacion: { id: string; nombre: string } | null;
  /** Cómo se interpretaron las opciones de la encuesta elegida (para que se pueda auditar). */
  mapeo: FuentePropia["mapeo"] | null;
  avisos: string[];
};

/**
 * Calcula el escenario completo para el usuario actual: histórico + encuesta elegida + «qué pasaría si».
 * Valida el acceso (lo usan la página y la acción de la IA, que no confían en lo que manda el navegador).
 */
export async function armarEscenario(params: ParamsProyeccion): Promise<Escenario> {
  const viewer = await requireClientViewer(["org_admin", "org_analyst", "politico"]);
  const organization = await resolveClientOrganization(viewer, params.org || undefined);
  const { entradas, calibracion, contexto } = await cargarBase();
  const avisos: string[] = [];

  const detectadas = organization ? await detectarFuentes(organization.id) : [];
  let encuesta: EncuestaEntrada | null = null;
  let activa = "ninguna";
  let mapeo: FuentePropia["mapeo"] | null = null;

  if (params.enc === "manual") {
    encuesta = entradaManual(params.manual);
    if (encuesta) activa = "manual";
    else avisos.push("La carga manual está vacía: completá al menos un porcentaje para incorporarla.");
  } else if (params.enc !== "ninguna") {
    const elegida = params.enc === "auto" ? detectadas[0] : detectadas.find((d) => d.fuente.id === params.enc);
    if (elegida) {
      encuesta = entradaDesdeFuente(elegida.fuente, desglosePorDepto(elegida, entradas.deptos));
      activa = elegida.fuente.id;
      mapeo = elegida.fuente.mapeo;
    } else if (params.enc !== "auto") {
      avisos.push("La encuesta elegida ya no está disponible o no tiene casos suficientes; se muestra la proyección histórica.");
    }
  }

  const proyeccion = proyectar(entradas, {
    encuesta,
    mov: params.mov,
    libConcejos: params.libConcejos,
    hoy: new Date().toISOString().slice(0, 10),
    casa: calibracion.casa,
  });

  return {
    proyeccion,
    contexto,
    hallazgos: hallazgosDe(proyeccion, contexto),
    calibracion,
    fuentes: detectadas.map((d) => d.fuente),
    fuenteActiva: activa,
    organizacion: organization ? { id: organization.id, nombre: organization.name } : null,
    mapeo,
    avisos,
  };
}
