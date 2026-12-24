// The database hands back at most 1,000 rows at a time and doesn't say when it's
// left some out. Anything that grows with every night, like answers and
// payments, has to be asked for a page at a time.

export const PAGE = 1000;

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;

/**
 * Every row, however many. `page` must put them in a fixed order, or a row
 * could be missed between two pages. The first error stops it, with no data.
 */
export async function readAll<T>(
  page: (from: number, to: number) => Page,
): Promise<{ data: T[] | null; error: { message: string; code?: string } | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) return { data: rows, error: null };
  }
}
