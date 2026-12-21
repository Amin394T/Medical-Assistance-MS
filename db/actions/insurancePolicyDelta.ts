"use server";

import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { eq, inArray } from "drizzle-orm";

import { db } from "../index";
import { insurancePolicies, insuranceCoverages, insuranceProviders } from "../schemas";
import { normalizeEmployeeName } from "../library/policyEmployeeNames";
import {
  employeeDeltaRowSchema,
  policyDeltaRowSchema,
  policyDeltaUploadInputSchema,
} from "../library/validation";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

type PolicyStatus = "VLD" | "SPD" | "TRM";
type PolicyType = "GLB" | "NMT";

type PolicyDeltaRow = {
  rowNumber: number;
  policyNumber: string;
  clientCompany: string;
  clientActivity: string | null;
  clientAddress: string | null;
  clientCity: string | null;
  insurer: string | null;
  type: PolicyType | null;
  statusDate: Date;
  status: PolicyStatus;
};

type EmployeeDeltaRow = {
  rowNumber: number;
  policyNumber: string;
  employee: string;
};

export type PolicyDeltaImportResult = {
  policiesCreated: number;
  statusesUpdated: number;
  unchangedPolicies: number;
  coveredEmployeesReplaced: number;
};

export async function uploadPolicyDeltaFiles(formData: FormData): Promise<PolicyDeltaImportResult> {
  const inputResult = policyDeltaUploadInputSchema.safeParse({
    insuranceProviderId: formData.get("insuranceProviderId"),
    policyFile: formData.get("policyFile"),
    employeeFile: formData.get("employeeFile"),
  });
  if (!inputResult.success) {
    throw new Error("Le formulaire est invalide. Vérifiez la compagnie sélectionnée et les fichiers.");
  }
  const parsedInput = inputResult.data;
  const { insuranceProviderId, policyFile } = parsedInput;
  const employeeFile = parsedInput.employeeFile && parsedInput.employeeFile.size > 0 ? parsedInput.employeeFile : null;

  const [policyWorksheet, employeeWorksheet] = await Promise.all([
    readWorksheet(policyFile, "des polices"),
    employeeFile ? readWorksheet(employeeFile, "des salariés") : Promise.resolve(null),
  ]);
  const policyRows = parsePolicyDeltaRows(policyWorksheet);
  const employeeRows = employeeWorksheet ? parseEmployeeDeltaRows(employeeWorksheet) : [];
  if (policyRows.length === 0) throw new Error("Le fichier des polices ne contient aucune ligne de police.");

  return db.transaction((tx) => {
    const [company] = tx
      .select()
      .from(insuranceProviders)
      .where(eq(insuranceProviders.id, insuranceProviderId))
      .all();
    if (!company) throw new Error("Sélectionnez une compagnie d'assurance valide.");

    const policies = tx.select().from(insurancePolicies).all();
    const policiesByNumber = new Map(policies.map((policy) => [normalize(policy.policyNumber), policy]));
    let policiesCreated = 0;
    let statusesUpdated = 0;
    let unchangedPolicies = 0;

    for (const row of policyRows) {
      if (row.insurer && normalize(row.insurer) !== normalize(company.label)) {
        throw new Error(`Ligne ${row.rowNumber} : la compagnie "${row.insurer}" ne correspond pas à la compagnie sélectionnée.`);
      }
      const current = policiesByNumber.get(normalize(row.policyNumber));
      if (current && current.insuranceProviderId !== insuranceProviderId) {
        throw new Error(`Ligne ${row.rowNumber} : la police "${row.policyNumber}" appartient à une autre compagnie d'assurance.`);
      }

      if (!current) {
        const now = new Date();
        const rowType = row.type ?? (employeeRows.some((employee) => normalize(employee.policyNumber) === normalize(row.policyNumber)) ? "NMT" : "GLB");
        const [created] = tx.insert(insurancePolicies).values({
          policyNumber: row.policyNumber,
          clientCompany: row.clientCompany,
          clientActivity: row.clientActivity,
          clientAddress: row.clientAddress,
          clientCity: row.clientCity,
          type: rowType,
          statusDate: row.statusDate,
          insuranceProviderId,
          status: row.status,
          uploadDate: now,
        }).returning().all();
        if (!created) throw new Error(`Ligne ${row.rowNumber} : la police n'a pas pu être créée.`);
        policiesByNumber.set(normalize(created.policyNumber), created);
        policiesCreated += 1;
      } else if (current.status !== row.status) {
        const [updated] = tx.update(insurancePolicies)
          .set({ status: row.status, statusDate: row.statusDate })
          .where(eq(insurancePolicies.id, current.id))
          .returning()
          .all();
        if (!updated) throw new Error(`Ligne ${row.rowNumber} : le statut de la police n'a pas pu être mis à jour.`);
        policiesByNumber.set(normalize(updated.policyNumber), updated);
        statusesUpdated += 1;
      } else {
        unchangedPolicies += 1;
      }
    }

    const employeesByPolicy = new Map<number, Map<string, string>>();
    for (const row of employeeRows) {
      const policy = policiesByNumber.get(normalize(row.policyNumber));
      if (!policy || policy.insuranceProviderId !== insuranceProviderId || policy.type !== "NMT") {
        throw new Error(`Ligne ${row.rowNumber} : la police "${row.policyNumber}" n'est pas une police nominative de la compagnie sélectionnée.`);
      }
      const employees = employeesByPolicy.get(policy.id) ?? new Map<string, string>();
      const employeeKey = normalizeEmployeeName(row.employee);
      if (employees.has(employeeKey)) throw new Error(`Ligne ${row.rowNumber} : le salarié "${row.employee}" est présent plusieurs fois pour cette police.`);
      employees.set(employeeKey, row.employee);
      employeesByPolicy.set(policy.id, employees);
    }

    const employeeRecords = [...employeesByPolicy].flatMap(([policyId, employees]) =>
      [...employees.values()].map((employee) => ({ policyId, employee })),
    );
    if (employeeFile) {
      const nominativePolicyIds = [...policiesByNumber.values()]
        .filter((policy) => policy.insuranceProviderId === insuranceProviderId && policy.type === "NMT")
        .map((policy) => policy.id);
      if (nominativePolicyIds.length) {
        tx        .delete(insuranceCoverages)
          .where(inArray(insuranceCoverages.policyId, nominativePolicyIds))
          .run();
      }
      if (employeeRecords.length) tx.insert(insuranceCoverages).values(employeeRecords).run();
    }

    return {
      policiesCreated,
      statusesUpdated,
      unchangedPolicies,
      coveredEmployeesReplaced: employeeRecords.length,
    };
  });
}

async function readWorksheet(file: File, label: string) {
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new Error(`Le fichier ${label} doit être au format .xlsx.`);
  if (file.size === 0) throw new Error(`Le fichier ${label} est vide.`);
  if (file.size > MAX_FILE_SIZE) throw new Error(`Le fichier ${label} ne doit pas dépasser 5 Mo.`);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.read(Readable.from([Buffer.from(await file.arrayBuffer())]));
  } catch (error) {
    throw new Error(`Le fichier ${label} n'est pas un classeur Excel .xlsx valide.`, { cause: error });
  }
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error(`Le fichier ${label} ne contient aucune feuille de calcul.`);
  return worksheet;
}

function parsePolicyDeltaRows(worksheet: ExcelJS.Worksheet): PolicyDeltaRow[] {
  const headers = getHeaders(worksheet);
  const requiredHeaders = [
    ["policy", "Police"],
    ["client", "Nom Client"],
    ["status", "Etat Police"],
    ["status date", "Date Etat"],
  ] as const;
  for (const [header, label] of requiredHeaders) {
    if (!headers.has(header)) throw new Error(`Le fichier des polices ne contient pas la colonne obligatoire "${label}".`);
  }

  const rows: PolicyDeltaRow[] = [];
  const seenPolicies = new Set<string>();
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!row.hasValues) continue;
    const value = (header: string) => cellText(row, headers, header);
    const policyNumber = value("policy");
    const clientCompany = value("client");
    const statusDate = parseEffectiveDate(row, headers.get("status date")!, rowNumber);
    const type = headers.has("type") && value("type") ? parsePolicyType(value("type"), rowNumber) : null;
    const status = parsePolicyStatus(value("status"), rowNumber);
    for (const [label, field] of [["Police", policyNumber], ["Nom Client", clientCompany]] as const) {
      if (!field) throw new Error(`Ligne ${rowNumber} : la colonne "${label}" est obligatoire.`);
    }
    const key = normalize(policyNumber);
    if (seenPolicies.has(key)) throw new Error(`Ligne ${rowNumber} : la police "${policyNumber}" apparaît plusieurs fois dans le fichier.`);
    seenPolicies.add(key);
    const parsedRow = policyDeltaRowSchema.safeParse({
      rowNumber,
      policyNumber,
      clientCompany,
      clientActivity: value("client activity") || null,
      clientAddress: value("client address") || null,
      clientCity: value("client city") || null,
      insurer: value("insurer") || null,
      type,
      statusDate,
      status,
    });
    if (!parsedRow.success) throw new Error(`Ligne ${rowNumber} : les données de la police ne sont pas valides.`);
    rows.push(parsedRow.data);
  }
  return rows;
}

function parseEmployeeDeltaRows(worksheet: ExcelJS.Worksheet): EmployeeDeltaRow[] {
  const headers = getHeaders(worksheet);
  const requiredHeaders = [
    ["policy", "NumPlce"],
    ["employee", "NomEmpl"],
  ] as const;
  for (const [header, label] of requiredHeaders) {
    if (!headers.has(header)) throw new Error(`Le fichier des salariés ne contient pas la colonne obligatoire "${label}".`);
  }

  const rows: EmployeeDeltaRow[] = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!row.hasValues) continue;
    const policyNumber = cellText(row, headers, "policy");
    const employee = cellText(row, headers, "employee");
    if (!policyNumber || !employee) throw new Error(`Ligne ${rowNumber} : les colonnes "NumPlce" et "NomEmpl" sont obligatoires.`);
    const parsedRow = employeeDeltaRowSchema.safeParse({ rowNumber, policyNumber, employee });
    if (!parsedRow.success) throw new Error(`Ligne ${rowNumber} : les données du salarié ne sont pas valides.`);
    rows.push(parsedRow.data);
  }
  return rows;
}

function getHeaders(worksheet: ExcelJS.Worksheet) {
  const headers = new Map<string, number>();
  worksheet.getRow(1).eachCell((cell, columnNumber) => {
    const header = canonicalHeader(cell.text);
    if (!header) return;
    if (headers.has(header)) throw new Error(`Le classeur contient plusieurs colonnes "${getHeaderLabel(header)}".`);
    headers.set(header, columnNumber);
  });
  return headers;
}

function getHeaderLabel(header: string) {
  switch (header) {
    case "policy": return "Police / NumPlce";
    case "client": return "Nom Client";
    case "client activity": return "Activité";
    case "client address": return "Adresse Client";
    case "client city": return "Ville";
    case "type": return "Type Police";
    case "status": return "Etat Police";
    case "status date": return "Date Etat";
    case "insurer": return "Compagnie d'assurance";
    case "employee": return "NomEmpl";
    default: return header;
  }
}

function canonicalHeader(value: string) {
  const header = value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  switch (header) {
    case "police":
    case "numplce":
    case "policy number": return "policy";
    case "nom client":
    case "client company": return "client";
    case "activite":
    case "client activity": return "client activity";
    case "adresse client":
    case "client address": return "client address";
    case "ville":
    case "client city": return "client city";
    case "type police":
    case "policy type": return "type";
    case "etat police":
    case "etat":
    case "policy status": return "status";
    case "date etat":
    case "effective date": return "status date";
    case "insurance company": return "insurer";
    case "employee name":
    case "employee full name":
    case "nomempl": return "employee";
    default: return header;
  }
}

function cellText(row: ExcelJS.Row, headers: Map<string, number>, header: string) {
  const columnNumber = headers.get(header);
  return columnNumber === undefined ? "" : row.getCell(columnNumber).text.trim();
}

function parseEffectiveDate(row: ExcelJS.Row, columnNumber: number, rowNumber: number) {
  const value = row.getCell(columnNumber).value;
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number" && Number.isFinite(value)) {
    date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * DAY_IN_MILLISECONDS);
  } else if (typeof value === "string" && value.trim()) {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
    if (!match) throw invalidEffectiveDateError(rowNumber);
    const [, dayText, monthText, yearText] = match;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw invalidEffectiveDateError(rowNumber);
    }
  } else {
    throw invalidEffectiveDateError(rowNumber);
  }
  if (Number.isNaN(date.getTime())) throw invalidEffectiveDateError(rowNumber);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function invalidEffectiveDateError(rowNumber: number) {
  return new Error(`Ligne ${rowNumber} : "Date Etat" doit être une date valide au format DD/MM/YYYY.`);
}

function parsePolicyType(value: string, rowNumber: number): PolicyType {
  switch (value.trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_-]+/g, "")) {
    case "GLB":
    case "GLOBAL": return "GLB";
    case "FORFAITAIRE": return "GLB";
    case "NMT":
    case "NOMINATIVE":
    case "REVISABLE": return "NMT";
    default: throw new Error(`Ligne ${rowNumber} : "Type Police" doit être FORFAITAIRE ou REVISABLE.`);
  }
}

function parsePolicyStatus(value: string, rowNumber: number): PolicyStatus {
  switch (value.trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_-]+/g, "")) {
    case "VLD":
    case "VALID":
    case "VALIDE": return "VLD";
    case "ENCOURS": return "VLD";
    case "SPD":
    case "SUSPENDED":
    case "SUSPENDUE": return "SPD";
    case "SUSPENDU": return "SPD";
    case "TRM":
    case "TERMINATED":
    case "RESILIE":
    case "RESILIEE": return "TRM";
    default: throw new Error(`Ligne ${rowNumber} : "Etat Police" doit être EN COURS, SUSPENDU ou RESILIE.`);
  }
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}
