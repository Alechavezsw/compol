import type { QuestionType, SurveyStatus } from "@/lib/types";

/** Tipos de pregunta que necesitan al menos dos opciones para poder responderse. */
export const NEEDS_OPTIONS: QuestionType[] = ["opcion_unica", "opcion_multiple"];

/** Transiciones de estado permitidas. La UI solo ofrece estas; el servidor lo vuelve a exigir. */
export const STATUS_FLOW: Record<SurveyStatus, SurveyStatus[]> = {
  borrador: ["activa"],
  activa: ["pausada", "cerrada"],
  pausada: ["activa", "cerrada"],
  cerrada: ["activa"],
};

/** La fecha de cierre ya pasó. Hasta que se extienda, la encuesta no recibe respuestas. */
export function isExpired(survey: { ends_at: string | null }, now = Date.now()) {
  return Boolean(survey.ends_at) && new Date(survey.ends_at as string).getTime() < now;
}

/** Cuánto tiempo puede esperar una entrevista guardada sin señal antes de enviarse. */
export const MAX_OFFLINE_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Una entrevista guardada sin señal vale con la fecha en que se tomó, no con la
 * del envío: si el encuestador la hizo antes del cierre y la sincroniza después,
 * no se pierde, y los conteos por día y el control de calidad la ven en su día.
 * La hora la manda el teléfono, así que se acota: sin futuro ni más de 14 días atrás.
 */
export function collectedWhen(collectedAt: unknown, now = Date.now()) {
  if (typeof collectedAt !== "number" || !Number.isFinite(collectedAt)) return now;
  if (collectedAt > now || now - collectedAt > MAX_OFFLINE_AGE_MS) return now;
  return collectedAt;
}

/** Una encuesta recibe respuestas si está activa y no venció: lo exigen el campo y la web. */
export function acceptsResponses(survey: { status: string; ends_at: string | null }, now = Date.now()) {
  return survey.status === "activa" && !isExpired(survey, now);
}

/** Texto del botón para pasar a cada estado, según desde dónde se viene. */
export function transitionLabel(from: SurveyStatus, to: SurveyStatus) {
  if (to === "activa") return from === "borrador" ? "Salir a campo" : from === "cerrada" ? "Reabrir" : "Reanudar";
  if (to === "pausada") return "Pausar";
  return "Cerrar encuesta";
}

/** Avisos que las acciones dejan en la URL (?aviso=) y el detalle muestra. */
export const NOTICES: Record<string, { tone: "success" | "warning" | "danger" | "primary"; text: string }> = {
  "en-campo": { tone: "success", text: "La encuesta salió a campo. Los encuestadores asignados ya pueden cargar entrevistas." },
  reactivada: { tone: "success", text: "La encuesta volvió a estar en campo." },
  pausada: { tone: "warning", text: "Encuesta pausada: nadie puede cargar entrevistas hasta reanudarla." },
  cerrada: { tone: "primary", text: "Encuesta cerrada. Los resultados quedan disponibles y se pueden generar informes." },
  transicion: { tone: "danger", text: "Ese cambio de estado no está permitido desde el estado actual." },
  "sin-preguntas": { tone: "danger", text: "Cargá al menos una pregunta antes de salir a campo." },
  "sin-opciones": { tone: "danger", text: "Hay preguntas de opción con menos de dos opciones." },
  "sin-canal": {
    tone: "danger",
    text: "Nadie podría responderla todavía: habilitá el canal web o pedí equipo de campo antes de salir.",
  },
  "equipo-pedido": {
    tone: "success",
    text: "Pedido enviado. La administración central lo ve en su campana con esta encuesta ya elegida para asignar.",
  },
  "equipo-ya-pedido": { tone: "primary", text: "Ya hay un pedido de equipo sin leer para esta encuesta." },
  "logica-rota": { tone: "danger", text: "Hay saltos que apuntan a preguntas inexistentes o posteriores. Revisalos antes de salir a campo." },
  "con-respuestas": {
    tone: "danger",
    text: "Esa pregunta ya tiene respuestas cargadas: borrarla eliminaría datos de campo. Si no va más, cerrá la encuesta y armá una nueva ola.",
  },
  dependencia: { tone: "danger", text: "Otra pregunta depende de esta por un salto. Quitá primero esa condición." },
  "orden-logica": { tone: "warning", text: "No se puede mover: un salto quedaría apuntando a una pregunta posterior." },
  "logica-quitada": { tone: "success", text: "Condición quitada." },
  borrada: { tone: "success", text: "Pregunta eliminada y cuestionario renumerado." },
  copiado: { tone: "success", text: "Cuestionario copiado con sus opciones y saltos." },
  duplicada: { tone: "success", text: "Nueva ola creada en borrador con el mismo cuestionario." },
  "no-vacia": { tone: "warning", text: "Solo se puede copiar un cuestionario sobre una encuesta vacía." },
  vencida: { tone: "danger", text: "La fecha de cierre ya pasó. Extendela o quitala antes de volver a poner la encuesta en campo." },
  "fecha-actualizada": { tone: "success", text: "Fecha de cierre actualizada." },
  "fecha-quitada": { tone: "success", text: "Se quitó la fecha de cierre: la encuesta sigue abierta hasta que la cierres a mano." },
  "fecha-invalida": { tone: "danger", text: "La fecha de cierre tiene que ser de hoy en adelante y no anterior al inicio de la encuesta." },
  "token-nuevo": { tone: "warning", text: "Se generó un link nuevo. Los links y widgets publicados antes dejaron de funcionar." },
  error: { tone: "danger", text: "Algo salió mal. Probá de nuevo." },
};
