"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { updateMedicalRecord } from "@/db/actions/medicalRecords";
import type { getMedicalRecord } from "@/db/actions/medicalRecords";
import type { SetMedicalRecord } from "@/db/schemas";
import { formatDateTime, toDateTimeInputValue } from "@/app/_library/date-format";
import { notify, notifyError } from "@/app/_library/notifications";

type MedicalRecordDetails = NonNullable<Awaited<ReturnType<typeof getMedicalRecord>>>;

type MedicalRecordEditFormProps = {
  record: MedicalRecordDetails;
  policies: { id: number; policyNumber: string; clientCompany: string }[];
  jobs: string[];
  accidentCauses: string[];
  regulatoryDoctors: string[];
  readOnly: boolean;
};

export function MedicalRecordEditForm({ record, policies, jobs, accidentCauses, regulatoryDoctors, readOnly }: MedicalRecordEditFormProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <form className="mb-6 space-y-6" onSubmit={async (event) => {
      event.preventDefault();
      if (readOnly) return;
      const form = event.currentTarget;
      const scrollContainer = form.closest("main");
      setPending(true);
      const data = new FormData(form);
      try {
        const parseDate = (name: string) => {
          const value = String(data.get(name) ?? "");
          return value ? new Date(value) : null;
        };
        const values: SetMedicalRecord = {
          policyId: record.policyId === null
            ? String(data.get("policyId") ?? "") ? Number(data.get("policyId")) : null
            : record.policyId,
          accidentType: String(data.get("accidentType")) as SetMedicalRecord["accidentType"],
          reportingDate: parseDate("reportingDate") ?? new Date(),
          reporterName: String(data.get("reporterName") ?? "") || null,
          reporterPhone: String(data.get("reporterPhone") ?? "") || null,
          accidentPlace: String(data.get("accidentPlace")) as SetMedicalRecord["accidentPlace"],
          accidentDate: parseDate("accidentDate") ?? new Date(),
          accidentCause: (String(data.get("accidentCause") ?? "") || null) as SetMedicalRecord["accidentCause"],
          victimFirstName: String(data.get("victimFirstName") ?? "") || null,
          victimLastName: String(data.get("victimLastName") ?? "") || null,
          victimPhone: String(data.get("victimPhone") ?? "") || null,
          victimNationalId: String(data.get("victimNationalId") ?? "") || null,
          victimJob: String(data.get("victimJob") ?? "") || null,
          accidentEvolution: String(data.get("accidentEvolution")) as SetMedicalRecord["accidentEvolution"],
          regulatoryDoctor: String(data.get("regulatoryDoctor") ?? "") || null,
          status: record.policyId === null
            ? "RJC"
            : String(data.get("status")) as SetMedicalRecord["status"],
          statusReason: record.statusReason,
          observation: String(data.get("observation") ?? "") || null,
        };
        const updated = await updateMedicalRecord(record.id, values);
        if (!updated) throw new Error("Dossier médical introuvable.");
        notify("Modifications enregistrées.");
        router.refresh();
        if (scrollContainer) {
          scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch (error) {
        notifyError(error, "Les modifications n'ont pas pu être enregistrées.");
      } finally {
        setPending(false);
      }
    }}>
      <fieldset disabled={readOnly} className="space-y-6">
      <Section title="01 / Données Client">
        <div className="grid gap-5 md:grid-cols-3">
          {record.policyId === null
            ? <SelectField name="policyId" label="Police d'Assurance" defaultValue="" options={[
              ["", "Aucune Police"],
              ...policies.map((policy) => [String(policy.id), `${policy.policyNumber} — ${policy.clientCompany}`] as [string, string]),
            ]} />
            : <ReadOnly label="Police d'Assurance" value={record.policyNumber} />}
          <ReadOnly label="Société Cliente" value={record.clientCompany} />
          <ReadOnly label="Compagnie d'Assurance" value={record.insuranceCompany} />
          <DateTimeField name="reportingDate" label="Date de Déclaration" value={record.reportingDate} required />
          <TextField name="reporterName" label="Nom du Déclarant" defaultValue={record.reporterName ?? ""} />
          <TextField name="reporterPhone" label="Téléphone du Déclarant" defaultValue={record.reporterPhone ?? ""} type="tel" />
        </div>
      </Section>

      <Section title="02 / Données de l'Accident">
        <div className="grid gap-5 md:grid-cols-3">
          <SelectField name="accidentType" label="Type de Dossier" defaultValue={record.accidentType} required options={[
            ["AT", "Accident du Travail"], ["MD", "Maladie et Douleur"], ["VP", "Vérification de Police"], ["SS", "Prestation Spéciale"], ["MP", "Maladie Professionnelle"],
          ]} />
          <DateTimeField name="accidentDate" label="Date de l'Accident" value={record.accidentDate} required />
          <TextField name="accidentCause" label="Cause de l'Accident" defaultValue={record.accidentCause ?? ""} options={accidentCauses} />
          <SelectField name="accidentPlace" label="Lieu de l'Accident" defaultValue={record.accidentPlace ?? ""} options={[
            ["", "Non Précisé"], ["WKS", "Atelier"], ["RUT", "Route"], ["OFC", "Bureau"], ["CST", "Chantier"],
          ]} />
          <SelectField name="accidentEvolution" label="Évolution du Cas" defaultValue={record.accidentEvolution} required options={[
            ["INT", "Initiale"], ["RLP", "Rechute"], ["DTH", "Décès"], ["CMP", "Complément"],
          ]} />
        </div>
      </Section>

      <Section title="03 / Données de la Victime">
        <div className="grid gap-5 md:grid-cols-3">
          <TextField name="victimFirstName" label="Prénom de la Victime" defaultValue={record.victimFirstName ?? ""} />
          <TextField name="victimLastName" label="Nom de la Victime" defaultValue={record.victimLastName ?? ""} />
          <TextField name="victimNationalId" label="Carte Nationale" defaultValue={record.victimNationalId ?? ""} />
          <TextField name="victimPhone" label="Téléphone de la Victime" defaultValue={record.victimPhone ?? ""} type="tel" />
          <TextField name="victimJob" label="Profession de la Victime" defaultValue={record.victimJob ?? ""} options={jobs} />
        </div>
      </Section>

      <Section title="04 / Données de Statut">
        <div className="grid gap-5 md:grid-cols-3">
          {record.policyId === null
            ? <ReadOnly label="Statut du Dossier" value="Rejeté" />
            : <SelectField name="status" label="Statut du Dossier" defaultValue={record.status} required options={[
              ["PRG", "En Cours"], ["DSP", "Contesté"], ["RJC", "Rejeté"], ["CLS", "Clôturé"], ["ABN", "Abandonné"],
            ]} />}
          <ReadOnly label="Motif du Statut" value={getStatusReasonLabel(record.statusReason)} />
          <TextField name="regulatoryDoctor" label="Médecin-Conseil" defaultValue={record.regulatoryDoctor ?? ""} options={regulatoryDoctors} />
          <ReadOnly label="Gestionnaire" value={record.manager} />
          <TextField name="observation" label="Observation" defaultValue={record.observation ?? ""} />
        </div>
      </Section>

      <div className="mb-12 flex items-start justify-between border-t border-slate-200 pt-6">
        <div className="space-y-1 text-xs text-slate-500">
          <p>Dernier Modificateur : <b>{record.lastUpdater}</b> · Dernière Modification : <b>{formatDateTime(record.lastUpdated)}</b></p>
        </div>
        {!readOnly ? <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300">
          {pending ? "Enregistrement..." : "Enregistrer les Modifications"}
        </button> : <p className="text-sm font-semibold text-slate-500">Ce dossier est clôturé et ne peut pas être modifié.</p>}
      </div>
      </fieldset>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-6 border-b border-slate-100 pb-4"><h2 className="text-lg font-bold text-teal-800">{title}</h2></div>{children}</section>;
}

function TextField({ name, label, defaultValue, required, type = "text", options }: { name: string; label: string; defaultValue: string; required?: boolean; type?: string; options?: string[] }) {
  const listId = options?.length ? `${name}-options` : undefined;
  return <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">{label}{required ? <span className="ml-1 text-teal-700">*</span> : null}</span><input name={name} type={type} list={listId} defaultValue={defaultValue} required={required} className={inputClass} />{listId ? <datalist id={listId}>{options?.map((option) => <option key={option} value={option} />)}</datalist> : null}</label>;
}

function SelectField({ name, label, defaultValue, options, required }: { name: string; label: string; defaultValue: string; options: [string, string][]; required?: boolean }) {
  return <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">{label}{required ? <span className="ml-1 text-teal-700">*</span> : null}</span><select name={name} defaultValue={defaultValue} required={required} className={inputClass}>{options.map(([value, text]) => <option key={value || "empty"} value={value}>{text}</option>)}</select></label>;
}

function DateTimeField({ name, label, value, required }: { name: string; label: string; value: Date | null; required?: boolean }) {
  return <TextField name={name} label={label} type="datetime-local" defaultValue={value ? toDateTimeInputValue(value) : ""} required={required} />;
}

function ReadOnly({ label, value }: { label: string; value: string | number | null }) {
  return <div><span className="mb-2 block text-sm font-semibold text-slate-700">{label}</span><div className="flex h-11 items-center rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600">{value ?? "-"}</div></div>;
}

function getStatusReasonLabel(reason: MedicalRecordDetails["statusReason"]) {
  switch (reason) {
    case "SPD": return "Police Suspendue";
    case "TRM": return "Police Résiliée";
    case "LMT": return "Garantie Limitée";
    case "MSN": return "Police Manquante";
    default: return "-";
  }
}

const inputClass = "h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";
