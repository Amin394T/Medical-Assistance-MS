"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export function ClientServerPagination({
  page,
  pageSize,
  totalCount,
  pending,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  pending?: boolean;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalCount);
  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <span>Showing {firstItem}-{lastItem} of {totalCount}</span>
      <nav aria-label="Table pages" className="flex items-center gap-3">
        <button type="button" onClick={() => onPageChange(page - 1)} disabled={pending || page <= 1} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Previous</button>
        <span>Page {page} / {pageCount}</span>
        <button type="button" onClick={() => onPageChange(page + 1)} disabled={pending || page >= pageCount} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40">Next<ChevronRight className="h-4 w-4" /></button>
      </nav>
    </div>
  );
}
