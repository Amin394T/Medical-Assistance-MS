"use server";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import { db } from "../index";
import { insuranceCommissions, insuranceProviders } from "../schemas";
import type { NewInsuranceProvider, InsuranceProvider } from "../schemas";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import {
  insuranceCommissionInputSchema,
  insuranceCommissionValueSchema,
  insuranceProviderInputSchema,
  gridListOptionsSchema,
  positiveIdSchema,
} from "../library/validation";

export async function listInsuranceProviders() {
  return db.select({
    id: insuranceProviders.id,
    label: insuranceProviders.label,
    phone: insuranceProviders.phone,
    email: insuranceProviders.email,
    recordFees: insuranceCommissions.commission,
  }).from(insuranceProviders)
    .leftJoin(insuranceCommissions, and(
      eq(insuranceCommissions.providerId, insuranceProviders.id),
      eq(insuranceCommissions.recordType, "AT"),
    ));
}

export async function listInsuranceProviderCommissions(providerId: number) {
  providerId = positiveIdSchema.parse(providerId);
  const rows = await db.select({
    recordType: insuranceCommissions.recordType,
    commission: insuranceCommissions.commission,
  }).from(insuranceCommissions).where(eq(insuranceCommissions.providerId, providerId));
  const values = new Map(rows.map(({ recordType, commission }) => [recordType, commission]));
  return ["AT", "MD", "VP", "SS", "MP"].map((type) => `${type}|${values.get(type as typeof rows[number]["recordType"]) ?? 0}`);
}

export async function updateInsuranceProviderCommissions(providerId: number, items: string[]) {
  providerId = positiveIdSchema.parse(providerId);
  items = insuranceCommissionInputSchema.parse(items);
  const types = ["AT", "MD", "VP", "SS", "MP"] as const;
  const commissions = items.map((item, index) => {
    const [type, rawCommission] = item.split("|");
    const value = insuranceCommissionValueSchema.parse({ recordType: type, commission: rawCommission });
    if (value.recordType !== types[index]) throw new Error("Enter a valid commission for each record type.");
    return { providerId, ...value };
  });
  await db.transaction((tx) => {
    tx.delete(insuranceCommissions).where(eq(insuranceCommissions.providerId, providerId)).run();
    tx.insert(insuranceCommissions).values(commissions).run();
  });
  return commissions;
}

const INSURANCE_PROVIDER_SORT_KEYS = ["label", "phone", "email", "recordFees"] as const;

export async function listInsuranceProvidersPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const search = options.search?.trim() ?? "";
  const labelFilter = options.filters?.label?.trim() ?? "";
  const contains = (value: SQLWrapper) => sql`instr(lower(coalesce(cast(${value} as text), '-')), lower(${search})) > 0`;
  const conditions = [
    labelFilter ? sql`instr(lower(${insuranceProviders.label}), lower(${labelFilter})) > 0` : undefined,
    search ? or(
      contains(insuranceProviders.label),
      contains(insuranceProviders.phone),
      contains(insuranceProviders.email),
    ) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(insuranceProviders).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isInsuranceProviderSortKey(options.sort) ? options.sort : "label";
  const sortColumn = sort === "label" ? insuranceProviders.label
    : sort === "phone" ? insuranceProviders.phone
      : sort === "email" ? insuranceProviders.email : insuranceCommissions.commission;
  const rows = await db
    .select({
      id: insuranceProviders.id,
      label: insuranceProviders.label,
      phone: insuranceProviders.phone,
      email: insuranceProviders.email,
      recordFees: insuranceCommissions.commission,
    })
    .from(insuranceProviders)
    .leftJoin(insuranceCommissions, and(
      eq(insuranceCommissions.providerId, insuranceProviders.id),
      eq(insuranceCommissions.recordType, "AT"),
    ))
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(insuranceProviders.id))
    .limit(pageSize)
    .offset(offset);
  return {
    rows,
    totalCount,
    page,
    pageSize,
    search,
    filters: { label: labelFilter },
    sort,
    sortDesc: options.sortDesc !== false,
  };
}

function isInsuranceProviderSortKey(value: unknown): value is typeof INSURANCE_PROVIDER_SORT_KEYS[number] {
  return INSURANCE_PROVIDER_SORT_KEYS.some((key) => key === value);
}

export async function createInsuranceProvider(input: NewInsuranceProvider) {
  const values = insuranceProviderInputSchema.omit({ id: true }).parse(input);
  const [record] = await db
    .insert(insuranceProviders)
    .values(values)
    .returning();
  return record;
}

export async function updateInsuranceProvider(id: number, input: InsuranceProvider) {
  id = positiveIdSchema.parse(id);
  const values = insuranceProviderInputSchema.parse(input);
  const [record] = await db
    .update(insuranceProviders)
    .set({ label: values.label, phone: values.phone, email: values.email })
    .where(eq(insuranceProviders.id, id))
    .returning();
  return record ?? null;
}

export async function deleteInsuranceProvider(id: number) {
  id = positiveIdSchema.parse(id);
  const [record] = await db
    .delete(insuranceProviders)
    .where(eq(insuranceProviders.id, id))
    .returning();
  return record ?? null;
}

// TODO: prevent deletion if used by insurance policy