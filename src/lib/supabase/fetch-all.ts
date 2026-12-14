/**
 * Lee todas las filas de una consulta paginando de a `pageSize`.
 *
 * PostgREST corta cada respuesta en `max-rows` (1000 por defecto en Supabase)
 * sin avisar: un `.limit(100000)` devuelve igual 1000 filas. En un operativo
 * con 400 entrevistas y 10 preguntas ya hay 4000 respuestas, así que cualquier
 * agregado que no pagine calcula sobre una fracción de los datos.
 *
 * `build` tiene que armar la consulta de cero en cada página (los builders de
 * supabase-js no se pueden reutilizar) y conviene que tenga un `order` estable.
 *
 * Velocidad: la primera página va sola (la mayoría de las consultas entra en
 * una). Si vino llena, las siguientes se piden de a `parallel` a la vez en lugar
 * de una detrás de otra: 20 páginas pasan de 20 viajes a la base a 6. Como mucho
 * se piden `parallel - 1` páginas de más, que vuelven vacías.
 */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>,
  {
    pageSize = 1000,
    max = 500_000,
    parallel = 4,
  }: { pageSize?: number; max?: number; parallel?: number } = {},
): Promise<T[]> {
  const page = async (index: number) => {
    const from = index * pageSize;
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    return (data ?? []) as T[];
  };

  const rows: T[] = await page(0);
  if (rows.length < pageSize) return rows;

  const lastPage = Math.ceil(max / pageSize);
  for (let next = 1; next < lastPage; next += parallel) {
    const indexes = Array.from({ length: Math.min(parallel, lastPage - next) }, (_, i) => next + i);
    const pages = await Promise.all(indexes.map(page));
    for (const chunk of pages) {
      rows.push(...chunk);
      // Una página corta es la última: las que siguen en la tanda vienen vacías.
      if (chunk.length < pageSize) return rows;
    }
  }
  return rows;
}

/**
 * Corre `task` sobre cada elemento con a lo sumo `limit` en vuelo a la vez.
 * Devuelve los resultados en el mismo orden que `items`.
 */
export async function mapLimit<I, O>(items: I[], limit: number, task: (item: I) => Promise<O>): Promise<O[]> {
  const out = new Array<O>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await task(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
