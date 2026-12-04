"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buildGridListHref } from "@/app/_lib/grid-list-query";

export function ServerGridPagination({
  pathname,
  page,
  pageSize,
  totalCount,
  filters,
  sort,
  sortDesc,
}: {
  pathname: string;
  page: number;
  pageSize: number;
  totalCount: number;
  filters: Record<string, string>;
  sort: string;
  sortDesc: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalCount);
  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <span>Showing {firstItem}-{lastItem} of {totalCount}</span>
      <nav aria-label="Table pages" className="flex items-center gap-3">
        {page > 1
          ? <Link href={buildGridListHref(pathname, filters, page - 1, sort, sortDesc)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:border-teal-300 hover:text-teal-700"><ChevronLeft className="h-4 w-4" />Previous</Link>
          : <span aria-disabled="true" className="inline-flex items-center gap-1 rounded-lg border border-slate-100 px-3 py-2 text-xs font-semibold text-slate-400"><ChevronLeft className="h-4 w-4" />Previous</span>}
        <span>Page {page} / {pageCount}</span>
        {page < pageCount
          ? <Link href={buildGridListHref(pathname, filters, page + 1, sort, sortDesc)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:border-teal-300 hover:text-teal-700">Next<ChevronRight className="h-4 w-4" /></Link>
          : <span aria-disabled="true" className="inline-flex items-center gap-1 rounded-lg border border-slate-100 px-3 py-2 text-xs font-semibold text-slate-400">Next<ChevronRight className="h-4 w-4" /></span>}
      </nav>
    </div>
  );
}
