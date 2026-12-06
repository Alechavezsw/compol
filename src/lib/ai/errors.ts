/** Errores de facturación / crédito prepago de Gemini. */
export function isGeminiBillingError(message: string) {
  return /prepayment credits are depleted|créditos prepago|ai\.studio|billing#prepay|RESOURCE_EXHAUSTED|quota|insufficient.?credit/i.test(
    message,
  );
}

/** Fallos genéricos de la Edge Function donde a veces no llega el cuerpo del error. */
export function isAiGatewayTransportError(message: string) {
  return /Edge Function returned a non-2xx|capa de IA respondió con error|FunctionsFetchError|FunctionsHttpError/i.test(
    message,
  );
}

/** Si falla Gemini (crédito o transporte), el informe puede armarse con la plantilla local. */
export function shouldFallbackToLocalReport(message: string) {
  return isGeminiBillingError(message) || isAiGatewayTransportError(message);
}

export function humanizeAiError(message: string) {
  if (isGeminiBillingError(message)) {
    return "Los créditos prepago de Gemini están agotados. Recargá en AI Studio (ai.studio) o usá una clave con saldo.";
  }
  if (isAiGatewayTransportError(message)) {
    return "La capa de IA respondió con error. Revisá los secretos de la función ai o los créditos de Gemini.";
  }
  return message;
}
