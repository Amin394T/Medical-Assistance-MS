"use client";

/* TanStack Form's field API uses render functions through its children prop. */
/* eslint-disable react/no-children-prop */

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useRouter } from "next/navigation";

import { createMedicalRecord } from "@/db/actions/medicalRecords";
import { notify, notifyError } from "@/app/_library/notifications";
import { toDateTimeInputValue } from "@/app/_library/date-format";

type PolicyOption = {
  id: number;
  policyNumber: string;
  clientCompanyLabel: string;
  insuranceCompanyLabel: string;
};
type MedicalRecordCallFormProps = {
  policies: PolicyOption[];
  jobs: string[];
  accidentCauses: string[];
  displayReportingDate: string;
};

type CallFormValues = {
  reportingDate: string;
  accidentDate: string;
  accidentEvolution: "INT" | "RLP" | "DTH" | "CMP";
  policyId: string;
  type: "AT" | "MD" | "VP" | "SS" | "MP";
  reporterName: string;
  reporterPhone: string;
  accidentPlace: "WKS" | "RUT" | "OFC" | "CST" | "";
  victimFirstName: string;
  victimLastName: string;
  victimNationalId: string;
  victimPhone: string;
  victimJob: string;
  accidentCause: string;
};

type RenderableField = {
  state: { value: unknown; meta: { errors: unknown[] } };
  handleBlur: () => void;
  handleChange: (value: unknown) => void;
};

type FormRenderer = {
  Field: React.ComponentType<{
    name: keyof CallFormValues;
    validators?: { onBlur?: (args: { value: unknown }) => string | undefined };
    children: (field: RenderableField) => React.ReactNode;
  }>;
};

const initialValues: CallFormValues = {
  reportingDate: "",
  accidentDate: new Date().toISOString().slice(0, 16),
  accidentEvolution: "INT",
  policyId: "",
  type: "AT",
  reporterName: "",
  reporterPhone: "",
  accidentPlace: "",
  victimFirstName: "",
  victimLastName: "",
  victimNationalId: "",
  victimPhone: "",
  victimJob: "",
  accidentCause: "",
};

export function MedicalRecordCallForm({ policies, jobs, accidentCauses, displayReportingDate }: MedicalRecordCallFormProps) {
  const router = useRouter();
  const form = useForm({
    defaultValues: {
      ...initialValues,
      reportingDate: toDateTimeInputValue(displayReportingDate),
    },
    onSubmit: async ({ value }) => {
      try {
        const record = await createMedicalRecord({
          accidentType: value.type,
          policyId: value.policyId ? Number(value.policyId) : null,
          reportingDate: new Date(value.reportingDate),
          reporterName: value.reporterName || null,
          reporterPhone: value.reporterPhone || null,
          accidentPlace: value.accidentPlace || null,
          accidentDate: new Date(value.accidentDate),
          accidentCause: value.accidentCause || null,
          accidentEvolution: value.accidentEvolution,
          victimFirstName: value.victimFirstName || null,
          victimLastName: value.victimLastName || null,
          victimNationalId: value.victimNationalId || null,
          victimPhone: value.victimPhone || null,
          victimJob: value.victimJob || null,
        });
        notify("Dossier médical créé.");
        router.push(`/assistance/records/${record.id}`);
      } catch (error) {
        notifyError(error, "Le dossier médical n'a pas pu être créé.");
      }
    },
  });

  return (
    <>
        <form
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <FormSection title="01 / Données Client">
            <div className="grid gap-5 md:grid-cols-3">
              <form.Field name="policyId" children={(field) => <PolicyPicker field={field as unknown as RenderableField} policies={policies} />} />
              <form.Subscribe selector={(state) => state.values.policyId} children={(policyId) => {
                const selectedPolicy = getSelectedPolicy(policyId, policies);
                return <>
                  <ReadOnlyField label="Société Cliente" value={selectedPolicy?.clientCompanyLabel ?? "Aucune Police Sélectionnée"} />
                  <ReadOnlyField label="Compagnie d'Assurance" value={selectedPolicy?.insuranceCompanyLabel ?? "Aucune Police Sélectionnée"} />
                </>;
              }} />
              <Field form={form as unknown as FormRenderer} name="reportingDate" label="Date de Déclaration" required type="datetime-local" />
              <Field form={form as unknown as FormRenderer} name="reporterName" label="Nom du Déclarant" />
              <Field form={form as unknown as FormRenderer} name="reporterPhone" label="Téléphone du Déclarant" type="tel" />
            </div>
          </FormSection>

          <FormSection title="02 / Données de l'Accident">
            <div className="grid gap-5 md:grid-cols-3">
              <form.Field name="type" children={(field) => <SelectField field={field as unknown as RenderableField} label="Type de Dossier" required options={[{ value: "AT", label: "Accident du Travail" }, { value: "MD", label: "Maladie et Douleur" }, { value: "VP", label: "Vérification de Police" }, { value: "SS", label: "Prestation Spéciale" }, { value: "MP", label: "Maladie Professionnelle" }]} />} />
              <Field form={form as unknown as FormRenderer} name="accidentDate" label="Date de l'Accident" required type="datetime-local" />
              <Field form={form as unknown as FormRenderer} name="accidentCause" label="Cause de l'Accident" options={accidentCauses} />
              <form.Field name="accidentPlace" children={(field) => <SelectField field={field as unknown as RenderableField} label="Lieu de l'Accident" options={[{ value: "WKS", label: "Atelier" }, { value: "RUT", label: "Route" }, { value: "OFC", label: "Bureau" }, { value: "CST", label: "Chantier" }]} />} />
              <form.Field name="accidentEvolution" children={(field) => <SelectField field={field as unknown as RenderableField} label="Évolution du Cas" required options={[{ value: "INT", label: "Initiale" }, { value: "RLP", label: "Rechute" }, { value: "DTH", label: "Décès" }, { value: "CMP", label: "Complément" }]} />} />
            </div>
          </FormSection>

          <FormSection title="03 / Données de la Victime">
            <div className="grid gap-5 md:grid-cols-3">
              <Field form={form as unknown as FormRenderer} name="victimFirstName" label="Prénom de la Victime" />
              <Field form={form as unknown as FormRenderer} name="victimLastName" label="Nom de la Victime" />
              <Field form={form as unknown as FormRenderer} name="victimNationalId" label="Carte Nationale" />
              <Field form={form as unknown as FormRenderer} name="victimPhone" label="Téléphone" type="tel" />
              <Field form={form as unknown as FormRenderer} name="victimJob" label="Profession de la Victime" options={jobs} />
            </div>
          </FormSection>

          <div className="flex justify-end border-t border-slate-200 pt-6">
            <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]} children={([canSubmit, isSubmitting]) => <button type="submit" disabled={!canSubmit || isSubmitting} className="rounded-lg bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300">{isSubmitting ? "Création du Dossier..." : "Créer le Dossier Médical"}</button>} />
          </div>
        </form>
    </>
  );
}

function Field({ form, name, label, required, type = "text", options }: { form: FormRenderer; name: keyof CallFormValues; label: string; required?: boolean; type?: string; options?: string[] }) {
  const listId = options?.length ? `${name}-options` : undefined;
  return <form.Field name={name} validators={{ onBlur: ({ value }) => required && !String(value).trim() ? `${label} is required` : undefined }} children={(field) => <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">{label}{required ? <span className="ml-1 text-teal-700">*</span> : null}</span><input type={type} list={listId} value={String(field.state.value)} required={required} onBlur={field.handleBlur} onChange={(event) => field.handleChange(event.target.value)} className={inputClass} />{listId ? <datalist id={listId}>{options?.map((option) => <option key={option} value={option} />)}</datalist> : null}{field.state.meta.errors[0] ? <span className="mt-1 block text-xs text-rose-600">{String(field.state.meta.errors[0])}</span> : null}</label>} />;
}

function SelectField({ field, label, options, required, placeholder }: { field: RenderableField; label: string; options: { value: string; label: string }[]; required?: boolean; placeholder?: string }) {
  return <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">{label}{required ? <span className="ml-1 text-teal-700">*</span> : null}</span><select value={String(field.state.value)} onBlur={field.handleBlur} onChange={(event) => field.handleChange(event.target.value)} className={inputClass}><option value="">{placeholder ?? "Sélectionner une Option"}</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{field.state.meta.errors[0] ? <span className="mt-1 block text-xs text-rose-600">{String(field.state.meta.errors[0])}</span> : null}</label>;
}

function PolicyPicker({ field, policies }: { field: RenderableField; policies: PolicyOption[] }) {
  const selectedPolicy = policies.find((policy) => String(policy.id) === String(field.state.value));
  const [query, setQuery] = useState(selectedPolicy?.policyNumber ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const matches = policies.filter((policy) => `${policy.policyNumber} ${policy.clientCompanyLabel}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8);

  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-700">Police d&apos;Assurance</span>
      <div className="flex gap-2">
        <input
          value={query}
          onBlur={field.handleBlur}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setIsOpen(true); field.handleChange(""); }}
          className={inputClass}
          placeholder="Rechercher une Police ou un Client"
        />
        {selectedPolicy ? <button
          type="button"
          onClick={() => { field.handleChange(""); setQuery(""); setIsOpen(false); }}
          className="shrink-0 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
        >Effacer</button> : null}
      </div>
      {isOpen && query.trim() ? <div id="policy-picker-options" className="mt-1 max-h-56 overflow-y-auto border border-slate-200 bg-white shadow-lg">
        {matches.length ? matches.map((policy) => <button key={policy.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { field.handleChange(String(policy.id)); setQuery(policy.policyNumber); setIsOpen(false); }} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-teal-50"><span className="block font-semibold text-slate-900">{policy.policyNumber}</span>  <span className="block text-xs text-slate-500">{policy.clientCompanyLabel}</span></button>) : <p className="px-3 py-2 text-sm text-slate-500">Aucune police correspondante.</p>}
      </div> : null}
      {field.state.meta.errors[0] ? <span className="mt-1 block text-xs text-rose-600">{String(field.state.meta.errors[0])}</span> : null}
    </label>
  );
}

function getSelectedPolicy(policyId: string, policies: PolicyOption[]) {
  return policies.find((policy) => policy.id === Number(policyId));
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return <div><span className="mb-2 block text-sm font-semibold text-slate-700">{label}</span><div className="flex h-11 items-center rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600">{value}</div></div>;
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-6 border-b border-slate-100 pb-4"><h2 className="text-lg font-bold text-teal-800">{title}</h2></div>{children}</section>;
}

const inputClass = "h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";