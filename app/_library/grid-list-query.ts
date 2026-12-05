type SearchParams = Record<string, string | string[] | undefined>;

export async function getGridListFilters(
  searchParams: Promise<SearchParams>,
  keys: string[],
): Promise<Record<string, string>> {
  const params = await searchParams;
  return Object.fromEntries(keys.map((key) => [key, getParam(params[key])]));
}

export async function getGridListQuery(
  searchParams: Promise<SearchParams>,
  defaultSort: string,
  defaultSortDesc = true,
): Promise<{ page: number; search: string; sort: string; sortDesc: boolean }> {
  const params = await searchParams;
  const parsedPage = Number(getParam(params.page));
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const requestedSort = getParam(params.sort);
  return {
    page,
    search: getParam(params.search),
    sort: requestedSort || defaultSort,
    sortDesc: params.direction === undefined
      ? defaultSortDesc
      : getParam(params.direction) !== "asc",
  };
}

export function buildGridListHref(
  pathname: string,
  filters: Record<string, string>,
  page: number,
  sort: string,
  sortDesc: boolean,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  params.set("sort", sort);
  params.set("direction", sortDesc ? "desc" : "asc");
  return `${pathname}?${params.toString()}`;
}

function getParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
