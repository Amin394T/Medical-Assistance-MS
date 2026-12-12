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
        if (!updated) throw new Error("Medical record not found.");
        notify("Changes saved.");
        router.refresh();
        if (scrollContainer) {
          scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch (error) {
        notifyError(error, "Unable to save changes.");
      } finally {
        setPending(false);
      }
    }}>
      <fieldset disabled={readOnly} className="space-y-6">
      <Section title="01 / Client Data">
        <div className="grid gap-5 md:grid-cols-3">
          {record.policyId === null
            ? <SelectField name="policyId" label="Insurance Policy" defaultValue="" options={[
              ["", "No policy"],
              ...policies.map((policy) => [String(policy.id), `${policy.policyNumber} — ${policy.clientCompany}`] as [string, string]),
            ]} />
            : <ReadOnly label="Insurance Policy" value={record.policyNumber} />}
          <ReadOnly label="Client Company" value={record.clientCompany} />
          <ReadOnly label="Insurance Provider" value={record.insuranceCompany} />
          <DateTimeField name="reportingDate" label="Reporting Date" value={record.reportingDate} required />
          <TextField name="reporterName" label="Reporter Name" defaultValue={record.reporterName ?? ""} />
          <TextField name="reporterPhone" label="Reporter Phone" defaultValue={record.reporterPhone ?? ""} type="tel" />
        </div>
      </Section>

      <Section title="02 / Accident Data">
        <div className="grid gap-5 md:grid-cols-3">
          <SelectField name="accidentType" label="Record Type" defaultValue={record.accidentType} required options={[
            ["AT", "Workplace accident"], ["MD", "Illness & pain"], ["VP", "Policy verification"], ["SS", "Special service"], ["MP", "Occupational disease"],
          ]} />
          <DateTimeField name="accidentDate" label="Accident Date" value={record.accidentDate} required />
          <TextField name="accidentCause" label="Accident Cause" defaultValue={record.accidentCause ?? ""} options={accidentCauses} />
          <SelectField name="accidentPlace" label="Accident Place" defaultValue={record.accidentPlace ?? ""} options={[
            ["", "Not specified"], ["WKS", "Workshop"], ["RUT", "Route"], ["OFC", "Office"], ["CST", "Construction"],
          ]} />
          <SelectField name="accidentEvolution" label="Case Evolution" defaultValue={record.accidentEvolution} required options={[
            ["INT", "Initial"], ["RLP", "Relapse"], ["DTH", "Death"], ["CMP", "Complement"],
          ]} />
        </div>
      </Section>

      <Section title="03 / Victim Data">
        <div className="grid gap-5 md:grid-cols-3">
          <TextField name="victimFirstName" label="Victim First Name" defaultValue={record.victimFirstName ?? ""} />
          <TextField name="victimLastName" label="Victim Last Name" defaultValue={record.victimLastName ?? ""} />
          <TextField name="victimNationalId" label="Victim National ID" defaultValue={record.victimNationalId ?? ""} />
          <TextField name="victimPhone" label="Victim Phone" defaultValue={record.victimPhone ?? ""} type="tel" />
          <TextField name="victimJob" label="Victim Job" defaultValue={record.victimJob ?? ""} options={jobs} />
        </div>
      </Section>

      <Section title="04 / Status Data">
        <div className="grid gap-5 md:grid-cols-3">
          {record.policyId === null
            ? <ReadOnly label="Record Status" value="Rejected" />
            : <SelectField name="status" label="Record Status" defaultValue={record.status} required options={[
              ["PRG", "In progress"], ["DSP", "Disputed"], ["RJC", "Rejected"], ["CLS", "Closed"], ["ABN", "Abandoned"],
            ]} />}
          <ReadOnly label="Status Reason" value={getStatusReasonLabel(record.statusReason)} />
          <TextField name="regulatoryDoctor" label="Regulatory Doctor" defaultValue={record.regulatoryDoctor ?? ""} options={regulatoryDoctors} />
          <ReadOnly label="Manager" value={record.manager} />
          <TextField name="observation" label="Observation" defaultValue={record.observation ?? ""} />
        </div>
      </Section>

      <div className="mb-12 flex items-start justify-between border-t border-slate-200 pt-6">
        <div className="space-y-1 text-xs text-slate-500">
          <p>Modified by <b>{record.lastUpdater}</b> at <b>{formatDateTime(record.lastUpdated)}</b></p>
        </div>
        {!readOnly ? <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300">
          {pending ? "Saving..." : "Save Changes"}
        </button> : <p className="text-sm font-semibold text-slate-500">This record is closed and cannot be modified.</p>}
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
    case "SPD": return "Policy suspended";
    case "TRM": return "Policy terminated";
    case "LMT": return "Coverage limited";
    case "MSN": return "Missing Policy";
    default: return "-";
  }
}

const inputClass = "h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";
