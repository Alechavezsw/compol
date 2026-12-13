import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * `true` en el navegador una vez hidratado, `false` en el servidor. Sirve para
 * portales y cosas que solo existen en el cliente, sin un `setState` en un efecto.
 */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}
