import "server-only";

export const rows = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);
export const chunks = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// The Data API returns at most 1,000 rows a request, so a big table is read a page at a time.
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown }>, size = 1000): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const got = rows<T>((await page(from, from + size - 1)).data);
    all.push(...got);
    if (got.length < size) return all;
  }
}

