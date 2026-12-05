import type { SortingState } from "@tanstack/react-table";

type DefaultSort = { id: string; desc: boolean };

export function toggleSingleSort(sorting: SortingState, id: string, defaultSort?: DefaultSort): SortingState {
  const current = sorting.find((entry) => entry.id === id);
  const desc = current ? !current.desc : defaultSort?.id === id ? defaultSort.desc : false;
  return [{ id, desc }];
}
