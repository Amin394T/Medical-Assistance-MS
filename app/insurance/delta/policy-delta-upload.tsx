"use client";

import { useTransition } from "react";
import { Upload } from "lucide-react";

import { uploadPolicyDeltaFiles } from "@/db/actions/insurancePolicyDelta";
import { notify, notifyError } from "@/app/_library/notifications";

type ProviderOption = { id: number; label: string };

export function PolicyDeltaUpload({ providers }: { providers: ProviderOption[] }) {
  const [pending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        const result = await uploadPolicyDeltaFiles(formData);
        notify(`Import terminé : ${result.policiesCreated} polices créées, ${result.statusesUpdated} statuts mis à jour, ${result.unchangedPolicies} polices inchangées et ${result.coveredEmployeesReplaced} salariés couverts importés.`);
        form.reset();
      } catch (caught) {
        notifyError(caught, "Le fichier Delta des polices n'a pas pu être importé.");
      }
    });
  };

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm w-max m-auto">
      <form onSubmit={submit} className="space-y-5 px-5 py-5 sm:px-6">
        <label className="block max-w-2xl">
          <span className="mb-2 block text-xs font-semibold text-slate-600">Compagnie d&apos;Assurance<span className="ml-1 text-teal-700">*</span></span>
          <select name="insuranceProviderId" required defaultValue="" className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100">
            <option value="" disabled>Sélectionnez une Compagnie</option>
            {providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}
          </select>
          <span className="mt-2 block text-xs text-slate-500">Compagnie responsable des polices importées.</span>
        </label>

        <label className="block max-w-2xl">
          <span className="mb-2 block text-xs font-semibold text-slate-600">Fichier des Polices<span className="ml-1 text-teal-700">*</span></span>
          <input name="policyFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required className="block w-full rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700 file:mr-4 file:border-0 file:bg-slate-100 file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200" />
          <span className="mt-2 block text-xs text-slate-500">Colonnes, dans l&apos;ordre : Police, Nom Client, Activité, Adresse Client, Ville, Type Police, Garantie, Etat Police, Date Etat.</span>
        </label>
        <label className="block max-w-2xl">
          <span className="mb-2 block text-xs font-semibold text-slate-600">Fichier des Salariés</span>
          <input name="employeeFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="block w-full rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700 file:mr-4 file:border-0 file:bg-slate-100 file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200" />
          <span className="mt-2 block text-xs text-slate-500">Colonnes, dans l&apos;ordre : NumPlce, NomEmpl.</span>
        </label>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={pending} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60">
            <Upload className="h-3.5 w-3.5" />
            {pending ? "Importation des Fichiers..." : "Importer les Fichiers"}
          </button>
        </div>
      </form>
    </section>
  );
}
