"use server";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";

import { db } from "../index";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { insuranceCoverages, insurancePolicies, insuranceProviders } from "../schemas";
import type { InsurancePolicy, NewInsurancePolicy } from "../schemas";
import { normalizeEmployeeName } from "../library/policyEmployeeNames";
import {
  gridListOptionsSchema,
  insurancePolicyInputSchema,
  positiveIdSchema,
  textInputSchema,
} from "../library/validation";

export async function listInsurancePolicies() {
  const rows = await db.select().from(insurancePolicies)
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .orderBy(desc(insurancePolicies.statusDate));
  return rows.map(({ insurance_policies, insurance_providers }) => ({
    ...insurance_policies,
    insuranceProvider: insurance_providers.label,
    insuranceCompany: insurance_providers.label,
  }));
}

export async function listInsurancePoliciesPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const search = options.search?.trim() ?? "";
  const filters = options.filters ?? {};
  const policyNumber = filters.policyNumber?.trim() ?? "";
  const clientCompany = filters.clientCompany?.trim() ?? "";
  const status = filters.status === "VLD" || filters.status === "SPD" || filters.status === "TRM" ? filters.status : "";
  const statusLabel = sql`case ${insurancePolicies.status} when 'VLD' then 'Valid' when 'SPD' then 'Suspended' when 'TRM' then 'Terminated' end`;
  const conditions = [
    policyNumber ? sql`instr(lower(${insurancePolicies.policyNumber}), lower(${policyNumber})) > 0` : undefined,
    clientCompany ? sql`instr(lower(${insurancePolicies.clientCompany}), lower(${clientCompany})) > 0` : undefined,
    status ? eq(insurancePolicies.status, status) : undefined,
    search ? or(
    sql`instr(lower(${insurancePolicies.policyNumber}), lower(${search})) > 0`,
    sql`instr(lower(${insurancePolicies.clientCompany}), lower(${search})) > 0`,
    sql`instr(lower(${statusLabel}), lower(${search})) > 0`,
    ) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(insurancePolicies).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sortDesc = options.sortDesc !== false;
  const sort = isInsurancePolicySortKey(options.sort) ? options.sort : "statusDate";
  const sortColumn = sort === "insuranceCompany" ? insuranceProviders.label : insurancePolicies[sort];
  const rows = await db.select().from(insurancePolicies)
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(condition)
    .orderBy(sortDesc ? desc(sortColumn) : asc(sortColumn), asc(insurancePolicies.id))
    .limit(pageSize).offset(offset);
  return {
    rows: rows.map(({ insurance_policies, insurance_providers }) => ({
      ...insurance_policies,
      insuranceProvider: insurance_providers.label,
      insuranceCompany: insurance_providers.label,
    })),
    totalCount,
    page,
    pageSize,
    search,
    filters: { policyNumber, clientCompany, status },
    sort,
    sortDesc,
  };
}

const INSURANCE_POLICY_SORT_KEYS = [
  "policyNumber",
  "clientCompany",
  "clientActivity",
  "clientAddress",
  "clientCity",
  "type",
  "status",
  "statusDate",
  "uploadDate",
  "insuranceCompany",
] as const;

function isInsurancePolicySortKey(value: unknown): value is typeof INSURANCE_POLICY_SORT_KEYS[number] {
  return INSURANCE_POLICY_SORT_KEYS.some((key) => key === value);
}

export async function listInsurancePolicyEmployees(policyIdValue: number) {
  const policyId = positiveIdSchema.parse(policyIdValue);
  const [policy] = await db.select({ type: insurancePolicies.type }).from(insurancePolicies).where(eq(insurancePolicies.id, policyId));
  if (!policy) throw new Error("Insurance policy not found.");
  if (policy.type !== "NMT") throw new Error("Covered employees are only available for nominative policies.");
  const rows = await db.select({ employee: insuranceCoverages.employee }).from(insuranceCoverages)
    .where(eq(insuranceCoverages.policyId, policyId)).orderBy(asc(insuranceCoverages.employee));
  return rows.map(({ employee }) => employee);
}

export async function checkInsurancePolicyCoverage(policyIdValue: number, employeeNameValue: string) {
  const policyId = positiveIdSchema.parse(policyIdValue);
  const employeeName = textInputSchema.parse(employeeNameValue);
  const normalizedEmployeeName = normalizeEmployeeName(employeeName);
  const [policy] = await db.select({ type: insurancePolicies.type, status: insurancePolicies.status })
    .from(insurancePolicies).where(eq(insurancePolicies.id, policyId));
  if (!policy) throw new Error("Insurance policy not found.");
  let statusReason: "SPD" | "TRM" | "LMT" | null = null;
  if (policy.status === "SPD") statusReason = "SPD";
  else if (policy.status === "TRM") statusReason = "TRM";
  else if (policy.type === "NMT") {
    const employees = await db.select({ employee: insuranceCoverages.employee }).from(insuranceCoverages)
      .where(eq(insuranceCoverages.policyId, policyId));
    if (!employees.some(({ employee }) => normalizeEmployeeName(employee) === normalizedEmployeeName)) statusReason = "LMT";
  }
  return { status: statusReason ? "RJC" as const : "PRG" as const, statusReason };
}

export async function createInsurancePolicy(input: NewInsurancePolicy) {
  const values = insurancePolicyInputSchema.omit({ id: true }).parse(input);
  const [record] = await db.insert(insurancePolicies).values(values).returning();
  return record;
}

export async function updateInsurancePolicy(id: number, input: InsurancePolicy) {
  id = positiveIdSchema.parse(id);
  const values = insurancePolicyInputSchema.parse(input);
  const [record] = await db.update(insurancePolicies).set({
    policyNumber: values.policyNumber,
    clientCompany: values.clientCompany,
    clientActivity: values.clientActivity,
    clientAddress: values.clientAddress,
    clientCity: values.clientCity,
    type: values.type,
    status: values.status,
    statusDate: values.statusDate,
    uploadDate: values.uploadDate,
    insuranceProviderId: values.insuranceProviderId,
  }).where(eq(insurancePolicies.id, id)).returning();
  return record ?? null;
}

export async function deleteInsurancePolicy(id: number) {
  id = positiveIdSchema.parse(id);
  const [record] = await db.delete(insurancePolicies).where(eq(insurancePolicies.id, id)).returning();
  return record ?? null;
}
