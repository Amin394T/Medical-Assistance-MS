"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Download, RotateCcw, SquarePlus } from "lucide-react";
import { createColumnHelper, createSortedRowModel, rowSortingFeature, sortFn_datetime, tableFeatures, useTable } from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";

import { formatBillingReference } from "@/app/_library/billing-reference";
import { formatDate } from "@/app/_library/date-format";
import { formatMedicalRecordReference } from "@/app/_library/medical-record-reference";
import { toggleSingleSort } from "@/app/_library/table-sorting";
import { SortIcon } from "@/app/_components/sort-icon";
import { downloadCsvFile } from "@/app/_library/csv-export";
import { buildGridListHref } from "@/app/_library/grid-list-query";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";
import { notifyError } from "@/app/_library/notifications";
import { listInvoices } from "@/db/actions/invoices";
import type { listInvoicesPage } from "@/db/actions/invoices";

type InvoiceList = Awaited<ReturnType<typeof listInvoicesPage>>;
type InvoiceRow = InvoiceList["rows"][number];

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    datetime: sortFn_datetime,
    text: (rowA, rowB, columnId) => String(rowA.getValue(columnId) ?? "").localeCompare(String(rowB.getValue(columnId) ?? ""), undefined, { numeric: true, sensitivity: "base" }),
  },
});

const columnHelper = createColumnHelper<typeof features, InvoiceRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("reference", { header: "Référence" }),
  columnHelper.accessor((row) => formatMedicalRecordReference(row.accidentType, row.medicalRecordReference), { id: "record", header: "Dossier", sortFn: "text" }),
  columnHelper.accessor("issueDate", { header: "Date d'Émission", sortFn: "datetime" }),
  columnHelper.accessor("totalAmount", { header: "Montant à Facturer" }),
  columnHelper.accessor((row) => row.collectionId === null ? "Not Collected" : row.collected ? "Collected" : "Pending", { id: "collection", header: "Encaissement", sortFn: "text" }),
  columnHelper.accessor((row) => row.id, { id: "file", header: "Fichier" }),
]);

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";

export function InvoicesTable({ rows, totalCount, page, pageSize, filters: initialFilters, sort, sortDesc }: InvoiceList) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: sortDesc }]);
  const applyFilters = () => router.replace(buildGridListHref(pathname, filters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  const applyFilterChange = (key: keyof typeof initialFilters, value: string) => {
    const nextFilters = { ...initialFilters, [key]: value };
    setFilters((current) => ({ ...current, [key]: value }));
    router.replace(buildGridListHref(pathname, nextFilters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  };
  const table = useTable({ features, columns, data: rows, state: { sorting }, manualSorting: true });

  const exportRows = async () => {
    try {
      const allRows = await listInvoices();
      const matchingRows = allRows.filter((row) =>
        formatBillingReference("invoice", row.reference).toLowerCase().includes(initialFilters.reference.trim().toLowerCase()) &&
        formatMedicalRecordReference(row.accidentType, row.medicalRecordReference).toLowerCase().includes(initialFilters.record.trim().toLowerCase()) &&
        (initialFilters.cashed === "" || String(row.collected) === initialFilters.cashed),
      );
      downloadCsvFile("facturation-des-dossiers.csv", ["Référence", "Dossier", "Date d'Émission", "Montant à Facturer", "Encaissement"],
        matchingRows.map((row) => [
          formatBillingReference("invoice", row.reference),
          formatMedicalRecordReference(row.accidentType, row.medicalRecordReference),
          formatDate(row.issueDate),
          Number(row.totalAmount).toFixed(2),
          row.collectionId === null ? "Non Encaissée" : row.collected ? "Encaissée" : "En Attente",
        ]));
    } catch (error) {
      notifyError(error, "Les factures n'ont pas pu être exportées.");
    }
  };
  const resetTable = () => {
    const emptyFilters = { reference: "", record: "", cashed: "" };
    setFilters(emptyFilters);
    setSorting([{ id: "issueDate", desc: true }]);
    router.replace(buildGridListHref(pathname, emptyFilters, 1, "issueDate", true), { scroll: false });
  };
  const updateSort = (columnId: string) => {
    const [next] = toggleSingleSort(sorting, columnId, { id: "issueDate", desc: true });
    setSorting([next]);
    router.replace(buildGridListHref(pathname, initialFilters, 1, next.id, next.desc), { scroll: false });
  };
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-end gap-3 px-5 py-5">
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Référence</span><input value={filters.reference} onChange={(event) => setFilters((current) => ({ ...current, reference: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Toutes" /></label>
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Dossier</span><input value={filters.record} onChange={(event) => setFilters((current) => ({ ...current, record: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Encaissée</span><select value={filters.cashed} onChange={(event) => applyFilterChange("cashed", event.target.value)} className={filterClass}><option value="">Tout</option><option value="true">Oui</option><option value="false">Non</option></select></label>
      <div className="ml-auto flex shrink-0 items-end justify-end gap-2"><button type="button" onClick={exportRows} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><Download className="h-3.5 w-3.5" />Télécharger</button><button type="button" onClick={resetTable} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><RotateCcw className="h-3.5 w-3.5" />Réinitialiser</button><Link href="/billing/invoices/new" className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"><SquarePlus className="h-3.5 w-3.5" />Nouvelle Facture</Link></div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}>{group.headers.map((header) => { const sorted = header.column.getIsSorted(); return <th key={header.id} className="whitespace-nowrap px-5 py-3 font-semibold"><button type="button" onClick={() => updateSort(header.column.id)} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"><table.FlexRender header={header} /><SortIcon direction={sorted} /></button></th>; })}</tr>)}</thead>
        <tbody className="divide-y divide-slate-100">{table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => <tr key={row.id} className="transition-colors hover:bg-teal-50/40">{row.getAllCells().map((cell) => {
          if (cell.column.id === "reference") return <td key={cell.id} className="whitespace-nowrap px-5 py-4"><Link href={`/billing/invoices/${row.original.id}`} className="font-semibold text-teal-800 hover:underline">{formatBillingReference("invoice", row.original.reference)}</Link></td>;
          if (cell.column.id === "issueDate") return <td key={cell.id} className="whitespace-nowrap px-5 py-4">{formatDate(cell.getValue() as Date)}</td>;
          if (cell.column.id === "totalAmount") return <td key={cell.id} className="whitespace-nowrap px-5 py-4">{Number(cell.getValue()).toFixed(2)}</td>;
          if (cell.column.id === "file") return <td key={cell.id} className="whitespace-nowrap px-5 py-4"><a href={`/api/files/invoices/${row.original.id}`} className="font-medium text-teal-700 decoration-teal-300 hover:text-teal-900">{row.original.fileName}</a></td>;
          if (cell.column.id === "collection") {
            const status = String(cell.getValue());
            const statusClass = status === "Collected"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
              : status === "Pending"
                ? "bg-amber-50 text-amber-700 ring-amber-600/20"
                : "bg-rose-50 text-rose-700 ring-rose-600/20";
            const label = status === "Collected" ? "Encaissée" : status === "Pending" ? "En Attente" : "Non Encaissée";
            return <td key={cell.id} className="whitespace-nowrap px-5 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusClass}`}>{label}</span></td>;
          }
          return <td key={cell.id} className="whitespace-nowrap px-5 py-4 text-slate-700">{String(cell.getValue())}</td>;
        })}</tr>) : <tr><td colSpan={columns.length} className="px-5 py-16 text-center text-sm text-slate-500">Aucune facture ne correspond à ces filtres.</td></tr>}</tbody>
      </table>
    </div>
    <ServerGridPagination pathname={pathname} page={page} pageSize={pageSize} totalCount={totalCount} filters={initialFilters} sort={sorting[0]?.id ?? sort} sortDesc={sorting[0]?.desc ?? sortDesc} />
  </div>;
}

