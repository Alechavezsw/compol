"use server";

import { interpretarProyeccion } from "@/lib/ai/electoral";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { armarEscenario } from "@/lib/electoral/proyeccion-data";
import { leerParams } from "@/lib/electoral/proyeccion-params";
import { briefingParaIA, lecturaLocal, respuestaLocal } from "@/lib/electoral/proyeccion-texto";

export type ConsultaProyeccion = { ok: true; answer: string; source: string } | { ok: false; error: string };

/**
 * «Preguntale a la proyección»: la IA interpreta el escenario que el usuario está viendo. El navegador solo
 * manda los parámetros de la URL: el escenario se recalcula acá, con la sesión del usuario, y las cifras que
 * recibe la IA son siempre las del modelo (nunca texto que haya mandado el cliente).
 */
export async function consultarProyeccionAction(payload: {
  query: string;
  pregunta: string | null;
}): Promise<ConsultaProyeccion> {
  const pregunta = typeof payload?.pregunta === "string" ? payload.pregunta.trim() : "";
  if (pregunta && pregunta.length < 4) return { ok: false, error: "Escribí una pregunta más completa." };
  if (pregunta.length > 400) return { ok: false, error: "La pregunta es demasiado larga (máximo 400 caracteres)." };
  const query = typeof payload?.query === "string" ? payload.query.slice(0, 1500) : "";

  const escenario = await armarEscenario(leerParams(new URLSearchParams(query)));
  const { proyeccion, contexto, organizacion } = escenario;
  const local = () => (pregunta ? respuestaLocal(proyeccion, contexto, pregunta) : lecturaLocal(proyeccion, contexto));

  if (!isGeminiConfigured()) return { ok: true, answer: local(), source: "Lectura automática" };

  try {
    const { answer, model } = await interpretarProyeccion({
      briefing: briefingParaIA(proyeccion, contexto),
      pregunta: pregunta || null,
      organizationId: organizacion?.id,
    });
    return { ok: true, answer, source: model };
  } catch (e) {
    // Si el modelo falla, la lectura automática sigue siendo mejor que un error seco.
    const motivo = e instanceof Error ? e.message : "error del modelo";
    return {
      ok: true,
      answer: `${local()}\n\n_El modelo de IA no respondió (${motivo.slice(0, 120)}); se muestra la lectura automática._`,
      source: "Lectura automática",
    };
  }
}
