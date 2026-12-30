export type PageResult<T> = Readonly<{
  data: T[] | null;
  error: { message: string } | null;
}>;

/** Reads a PostgREST result in bounded pages so recipient and feed processing can resume safely. */
export async function fetchAllPages<T>(
  load: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 500,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const result = await load(from, from + pageSize - 1);
    if (result.error) throw new Error(result.error.message);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function chunks<T>(values: readonly T[], size = 100): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) result.push([...values.slice(index, index + size)]);
  return result;
}
