"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_datetime,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";

import { formatDate, formatDateTime } from "@/app/_library/date-format";
import { notifyError } from "@/app/_library/notifications";
import { toggleSingleSort } from "@/app/_library/table-sorting";
import { SortIcon } from "@/app/_components/sort-icon";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";
import { buildGridListHref } from "@/app/_library/grid-list-query";
import { listInsurancePolicyEmployees } from "@/db/actions/insurancePolicies";
import type { listInsurancePoliciesPage } from "@/db/actions/insurancePolicies";

type PolicyList = Awaited<ReturnType<typeof listInsurancePoliciesPage>>;
type PolicyRow = PolicyList["rows"][number];

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    datetime: sortFn_datetime,
    text: (rowA, rowB, columnId) => String(rowA.getValue(columnId) ?? "").localeCompare(String(rowB.getValue(columnId) ?? ""), undefined, { numeric: true, sensitivity: "base" }),
  },
});

const columnHelper = createColumnHelper<typeof features, PolicyRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("policyNumber", { header: "Numéro de Police", sortFn: "text" }),
  columnHelper.accessor("clientCompany", { header: "Société Cliente", sortFn: "text" }),
  columnHelper.accessor("clientActivity", { header: "Activité du Client", sortFn: "text" }),
  columnHelper.accessor("clientAddress", { header: "Adresse du Client", sortFn: "text" }),
  columnHelper.accessor("clientCity", { header: "Ville du Client", sortFn: "text" }),
  columnHelper.accessor("type", { header: "Type", sortFn: "text" }),
  columnHelper.accessor("status", { header: "Statut", sortFn: "text" }),
  columnHelper.accessor("statusDate", { header: "Date d'État", sortFn: "datetime" }),
  columnHelper.accessor("uploadDate", { header: "Date de Chargement", sortFn: "datetime" }),
  columnHelper.accessor("insuranceCompany", { header: "Compagnie d'Assurance", sortFn: "text" }),
]);

const statusLabels: Record<PolicyRow["status"], string> = {
  VLD: "Valide",
  SPD: "Suspendue",
  TRM: "Résiliée",
};

const statusClasses: Record<PolicyRow["status"], string> = {
  VLD: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  SPD: "bg-amber-50 text-amber-700 ring-amber-600/20",
  TRM: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";

export function InsurancePoliciesTable({ rows, totalCount, page, pageSize, filters: initialFilters, sort, sortDesc }: PolicyList) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: sortDesc }]);
  const [dialog, setDialog] = useState<{ policyId: number; employees: string[]; loading: boolean } | null>(null);
  const [employeeQuery, setEmployeeQuery] = useState("");

  const applyFilters = () => router.replace(buildGridListHref(pathname, filters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  const applyFilterChange = (key: keyof typeof initialFilters, value: string) => {
    const nextFilters = { ...initialFilters, [key]: value };
    setFilters((current) => ({ ...current, [key]: value }));
    router.replace(buildGridListHref(pathname, nextFilters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  };
  const table = useTable({ features, columns, data: rows, state: { sorting }, manualSorting: true });

  const resetTable = () => {
    const emptyFilters = { policyNumber: "", clientCompany: "", status: "" };
    setFilters(emptyFilters);
    setSorting([{ id: "statusDate", desc: true }]);
    router.replace(buildGridListHref(pathname, emptyFilters, 1, "statusDate", true), { scroll: false });
  };
  const updateSort = (columnId: string) => {
    const [next] = toggleSingleSort(sorting, columnId, { id: "statusDate", desc: true });
    setSorting([next]);
    router.replace(buildGridListHref(pathname, initialFilters, 1, next.id, next.desc), { scroll: false });
  };

  const openEmployees = async (policyId: number) => {
    setEmployeeQuery("");
    setDialog({ policyId, employees: [], loading: true });
    try {
      const employees = await listInsurancePolicyEmployees(policyId);
      setDialog((current) => current?.policyId === policyId ? { ...current, employees, loading: false } : current);
    } catch (error) {
      notifyError(error, "Impossible de charger les salariés couverts.");
      setDialog((current) => current?.policyId === policyId ? null : current);
    }
  };

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-end gap-3 px-5 py-5">
          <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Numéro de Police</span><input value={filters.policyNumber} onChange={(event) => setFilters((current) => ({ ...current, policyNumber: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
          <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Société Cliente</span><input value={filters.clientCompany} onChange={(event) => setFilters((current) => ({ ...current, clientCompany: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
          <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Statut</span><select value={filters.status} onChange={(event) => applyFilterChange("status", event.target.value)} className={filterClass}><option value="">Tous les Statuts</option><option value="VLD">Valide</option><option value="SPD">Suspendue</option><option value="TRM">Résiliée</option></select></label>
          <div className="ml-auto flex shrink-0 items-end justify-end"><button type="button" onClick={resetTable} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><RotateCcw className="h-3.5 w-3.5" />Réinitialiser le Tableau</button></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              {table.getHeaderGroups().map((group) => <tr key={group.id}>{group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return <th key={header.id} className="whitespace-nowrap px-5 py-3 font-semibold"><button type="button" onClick={() => updateSort(header.column.id)} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"><table.FlexRender header={header} /><SortIcon direction={sorted} /></button></th>;
              })}</tr>)}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => {
                const policy = row.original;
                return <tr key={row.id} className="transition-colors hover:bg-teal-50/40">{row.getAllCells().map((cell) => {
                  const value = cell.getValue();
                  if (cell.column.id === "type") return <td key={cell.id} className="whitespace-nowrap px-5 py-4">{policy.type === "NMT"
                    ? <button type="button" onClick={() => void openEmployees(policy.id)} className="font-medium text-teal-700 hover:underline">Nominative</button>
                    : "Forfaitaire"}</td>;
                  if (cell.column.id === "status") return <td key={cell.id} className="whitespace-nowrap px-5 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusClasses[policy.status]}`}>{statusLabels[policy.status]}</span></td>;
                  if (cell.column.id === "statusDate") return <td key={cell.id} className="whitespace-nowrap px-5 py-4">{formatDate(value as Date)}</td>;
                  if (cell.column.id === "uploadDate") return <td key={cell.id} className="whitespace-nowrap px-5 py-4">{formatDateTime(value as Date)}</td>;
                  return <td key={cell.id} className="whitespace-nowrap px-5 py-4 text-slate-700">{value == null ? "—" : String(value)}</td>;
                })}</tr>;
              }) : <tr><td colSpan={columns.length} className="px-5 py-16 text-center text-sm text-slate-500">Aucune Police Cliente.</td></tr>}
            </tbody>
          </table>
        </div>
        <ServerGridPagination pathname={pathname} page={page} pageSize={pageSize} totalCount={totalCount} filters={initialFilters} sort={sorting[0]?.id ?? sort} sortDesc={sorting[0]?.desc ?? sortDesc} />
      </div>

      {dialog ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
        <section  className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div><h2 id="covered-employees-title" className="text-lg font-semibold text-slate-900">Salariés Couverts</h2><p className="mt-1 text-sm text-slate-500">{dialog.loading ? "Chargement..." : `${dialog.employees.length} salariés`}</p></div>
            <button type="button" onClick={() => setDialog(null)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          </div>
          <div className="p-5">
            <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} disabled={dialog.loading} placeholder="Rechercher un Salarié" className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:opacity-50" /></label>
            <ul className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {!dialog.loading && dialog.employees.filter((employee) => employee.toLowerCase().includes(employeeQuery.trim().toLowerCase())).map((employee, index) => <li key={`${employee}-${index}`} className="px-4 py-3 text-sm text-slate-700">{employee}</li>)}
              {dialog.loading ? <li className="px-4 py-8 text-center text-sm text-slate-500">Chargement des salariés couverts...</li> : null}
              {!dialog.loading && !dialog.employees.some((employee) => employee.toLowerCase().includes(employeeQuery.trim().toLowerCase())) ? <li className="px-4 py-8 text-center text-sm text-slate-500">{dialog.employees.length ? "Aucun salarié ne correspond à la recherche." : "Aucun salarié couvert n'est associé à cette police."}</li> : null}
            </ul>
          </div>
        </section>
      </div> : null}
    </>
  );
}

