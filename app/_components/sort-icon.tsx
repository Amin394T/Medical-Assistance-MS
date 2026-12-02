import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

export type SortDirection = false | "asc" | "desc";

export function SortIcon({ direction }: { direction: SortDirection }) {
  if (direction === "asc") return <ArrowUp className="h-3.5 w-3.5" />;
  if (direction === "desc") return <ArrowDown className="h-3.5 w-3.5" />;
  return <ChevronsUpDown className="h-3.5 w-3.5 text-slate-300" />;
}
