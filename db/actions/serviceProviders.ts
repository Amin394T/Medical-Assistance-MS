"use server";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import { db } from "../index";
import { serviceProviders, serviceTypes } from "../schemas";
import type { NewServiceProvider, ServiceProvider } from "../schemas";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema, positiveIdSchema, serviceProviderInputSchema } from "../library/validation";

export async function listServiceProviders() {
  return db
    .select()
    .from(serviceProviders);
}

const SERVICE_PROVIDER_SORT_KEYS = [
  "label",
  "profile",
  "contactName",
  "phone",
  "email",
] as const;

export async function listServiceProvidersPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const search = options.search?.trim() ?? "";
  const filters = options.filters ?? {};
  const labelFilter = filters.label?.trim() ?? "";
  const profileFilter = filters.profile?.trim() ?? "";
  const contains = (value: SQLWrapper) => sql`instr(lower(coalesce(cast(${value} as text), '-')), lower(${search})) > 0`;
  const conditions = [
    labelFilter ? sql`instr(lower(${serviceProviders.label}), lower(${labelFilter})) > 0` : undefined,
    profileFilter ? eq(serviceProviders.profile, profileFilter) : undefined,
    search ? or(
      contains(serviceProviders.label),
      contains(serviceProviders.profile),
      contains(serviceProviders.contactName),
      contains(serviceProviders.phone),
      contains(serviceProviders.email),
    ) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(serviceProviders).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isServiceProviderSortKey(options.sort) ? options.sort : "label";
  const sortColumn = sort === "label" ? serviceProviders.label
    : sort === "profile" ? serviceProviders.profile
      : sort === "contactName" ? serviceProviders.contactName
        : sort === "phone" ? serviceProviders.phone : serviceProviders.email;
  const rows = await db
    .select()
    .from(serviceProviders)
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(serviceProviders.id))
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

function isServiceProviderSortKey(value: unknown): value is typeof SERVICE_PROVIDER_SORT_KEYS[number] {
  return SERVICE_PROVIDER_SORT_KEYS.some((key) => key === value);
}

export async function createServiceProvider(input: NewServiceProvider) {
  const values = serviceProviderInputSchema.omit({ id: true }).parse(input);
  await validateProfile(values.profile);
  const [record] = await db
    .insert(serviceProviders)
    .values(values)
    .returning();
  return record;
}

export async function updateServiceProvider(id: number, input: ServiceProvider) {
  id = positiveIdSchema.parse(id);
  const values = serviceProviderInputSchema.parse(input);
  await validateProfile(values.profile);
  const [record] = await db
    .update(serviceProviders)
    .set({
      label: values.label,
      profile: values.profile,
      contactName: values.contactName,
      phone: values.phone,
      email: values.email,
    })
    .where(eq(serviceProviders.id, id))
    .returning();
  return record ?? null;
}

export async function deleteServiceProvider(id: number) {
  id = positiveIdSchema.parse(id);
  const [record] = await db
    .delete(serviceProviders)
    .where(eq(serviceProviders.id, id))
    .returning();
  return record ?? null;
}

async function validateProfile(profile: string) {
  const [result] = await db
    .select({ id: serviceTypes.id })
    .from(serviceTypes)
    .where(eq(serviceTypes.targetProfile, profile))
    .limit(1);
  if (!result) throw new Error("No Such Service Profile");
}
