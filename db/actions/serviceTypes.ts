"use server";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import { db } from "../index";
import { serviceTypes } from "../schemas";
import type { NewServiceType, ServiceType } from "../schemas";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import {
  gridListOptionsSchema,
  positiveIdSchema,
  serviceTypeInputSchema,
  textInputSchema,
} from "../library/validation";

export async function listServiceTypes() {
  return db
    .select()
    .from(serviceTypes);
}

const SERVICE_TYPE_SORT_KEYS = ["id", "label", "paymentAmount", "billingAmount", "taxRate", "targetProfile"] as const;

export async function listServiceTypesPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const search = options.search?.trim() ?? "";
  const filters = options.filters ?? {};
  const labelFilter = filters.label?.trim() ?? "";
  const profileFilter = filters.profile?.trim() ?? "";
  const contains = (value: SQLWrapper) => sql`instr(lower(coalesce(cast(${value} as text), '-')), lower(${search})) > 0`;
  const conditions = [
    labelFilter ? sql`instr(lower(${serviceTypes.label}), lower(${labelFilter})) > 0` : undefined,
    profileFilter ? sql`instr(lower(${serviceTypes.targetProfile}), lower(${profileFilter})) > 0` : undefined,
    search ? or(
      contains(serviceTypes.label),
      contains(serviceTypes.paymentAmount),
      contains(serviceTypes.billingAmount),
      contains(serviceTypes.taxRate),
      contains(serviceTypes.targetProfile),
    ) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(serviceTypes).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isServiceTypeSortKey(options.sort) ? options.sort : "label";
  const sortColumn = serviceTypes[sort];
  const rows = await db
    .select()
    .from(serviceTypes)
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(serviceTypes.id))
    .limit(pageSize)
    .offset(offset);
  return {
    rows,
    totalCount,
    page,
    pageSize,
    search,
    filters: { label: labelFilter, profile: profileFilter },
    sort,
    sortDesc: options.sortDesc !== false,
  };
}

function isServiceTypeSortKey(value: unknown): value is typeof SERVICE_TYPE_SORT_KEYS[number] {
  return SERVICE_TYPE_SORT_KEYS.some((key) => key === value);
}

export async function listProfileServices(profile: string) {
  profile = textInputSchema.parse(profile);
  return await db
    .select()
    .from(serviceTypes)
    .where(eq(serviceTypes.targetProfile, profile));
}

export async function listProfiles() {
  const rows = await db
    .selectDistinct({ profile: serviceTypes.targetProfile })
    .from(serviceTypes);
  return rows.map(({ profile }) => profile);
}

export async function createServiceType(input: NewServiceType) {
  const values = serviceTypeInputSchema.omit({ id: true }).parse(input);
  const [record] = await db
    .insert(serviceTypes)
    .values(values)
    .returning();
  return record;
}

export async function updateServiceType(id: number, input: ServiceType) {
  id = positiveIdSchema.parse(id);
  const values = serviceTypeInputSchema.parse(input);
  const [record] = await db
    .update(serviceTypes)
    .set({
      label: values.label,
      paymentAmount: values.paymentAmount,
      billingAmount: values.billingAmount,
      taxRate: values.taxRate,
      targetProfile: values.targetProfile,
    })
    .where(eq(serviceTypes.id, id))
    .returning();
  return record ?? null;
}

export async function deleteServiceType(id: number) {
  id = positiveIdSchema.parse(id);
  const [record] = await db
    .delete(serviceTypes)
    .where(eq(serviceTypes.id, id))
    .returning();
  return record ?? null;
}