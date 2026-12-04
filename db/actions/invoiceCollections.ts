"use server";

import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "../index";
import {
  billingInvoices,
  insurancePolicies,
  insuranceProviders,
  invoiceCollections,
  medicalRecords,
} from "../schemas";
import { invoiceCollectionInputSchema, positiveIdSchema, textInputSchema } from "./validation";
import { getGridPage } from "./gridList";
import type { GridListOptions } from "./gridListTypes";
import { gridListOptionsSchema } from "./validation";

export async function listInvoiceCollections() {
  const rows = await db.select({
    id: invoiceCollections.id,
    reference: invoiceCollections.reference,
    insuranceProviderId: invoiceCollections.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
    requestDate: invoiceCollections.requestDate,
    totalAmount: invoiceCollections.totalAmount,
    paymentMode: invoiceCollections.paymentMode,
    paymentReference: invoiceCollections.paymentReference,
    bank: invoiceCollections.bank,
    collected: invoiceCollections.collected,
    collectionDate: invoiceCollections.collectionDate,
    invoiceCount: count(billingInvoices.id),
  }).from(invoiceCollections)
    .innerJoin(insuranceProviders, eq(invoiceCollections.insuranceProviderId, insuranceProviders.id))
    .leftJoin(billingInvoices, eq(billingInvoices.collectionId, invoiceCollections.id))
    .groupBy(invoiceCollections.id)
    .orderBy(desc(invoiceCollections.requestDate), asc(invoiceCollections.id));
  return rows.map((row) => ({ ...row, collected: Boolean(row.collected) }));
}

const COLLECTION_SORT_KEYS = [
  "reference", "insuranceProvider", "requestDate", "totalAmount", "paymentMode",
  "paymentReference", "bank", "collected", "collectionDate",
] as const;

export async function listInvoiceCollectionsPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const filters = options.filters ?? {};
  const reference = filters.reference?.trim() ?? "";
  const provider = filters.insuranceProvider?.trim() ?? "";
  const collected = filters.collected === "true" || filters.collected === "false" ? filters.collected : "";
  const requestFrom = parseDateFilter(filters.requestFrom);
  const requestTo = parseDateFilter(filters.requestTo);
  const conditions = [
    reference ? sql`instr(lower('COL-' || cast(${invoiceCollections.reference} as text)), lower(${reference})) > 0` : undefined,
    provider ? eq(insuranceProviders.label, provider) : undefined,
    requestFrom ? gte(invoiceCollections.requestDate, requestFrom) : undefined,
    requestTo ? lte(invoiceCollections.requestDate, endOfDate(requestTo)) : undefined,
    collected ? eq(invoiceCollections.collected, collected === "true") : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() })
    .from(invoiceCollections)
    .innerJoin(insuranceProviders, eq(invoiceCollections.insuranceProviderId, insuranceProviders.id))
    .where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isCollectionSortKey(options.sort) ? options.sort : "requestDate";
  const sortColumn = sort === "insuranceProvider" ? insuranceProviders.label
    : sort === "totalAmount" ? invoiceCollections.totalAmount
      : sort === "paymentMode" ? invoiceCollections.paymentMode
        : sort === "paymentReference" ? invoiceCollections.paymentReference
          : sort === "bank" ? invoiceCollections.bank
            : sort === "collected" ? invoiceCollections.collected
              : sort === "collectionDate" ? invoiceCollections.collectionDate
                : sort === "reference" ? invoiceCollections.reference : invoiceCollections.requestDate;
  const rows = await db.select({
    id: invoiceCollections.id,
    reference: invoiceCollections.reference,
    insuranceProviderId: invoiceCollections.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
    requestDate: invoiceCollections.requestDate,
    totalAmount: invoiceCollections.totalAmount,
    paymentMode: invoiceCollections.paymentMode,
    paymentReference: invoiceCollections.paymentReference,
    bank: invoiceCollections.bank,
    collected: invoiceCollections.collected,
    collectionDate: invoiceCollections.collectionDate,
    invoiceCount: count(billingInvoices.id),
  }).from(invoiceCollections)
    .innerJoin(insuranceProviders, eq(invoiceCollections.insuranceProviderId, insuranceProviders.id))
    .leftJoin(billingInvoices, eq(billingInvoices.collectionId, invoiceCollections.id))
    .where(condition)
    .groupBy(invoiceCollections.id)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(invoiceCollections.id))
    .limit(pageSize).offset(offset);
  return {
    rows: rows.map((row) => ({ ...row, collected: Boolean(row.collected) })),
    totalCount,
    page,
    pageSize,
    filters: { reference, insuranceProvider: provider, requestFrom: filters.requestFrom ?? "", requestTo: filters.requestTo ?? "", collected },
    sort,
    sortDesc: options.sortDesc !== false,
  };
}

function isCollectionSortKey(value: unknown): value is typeof COLLECTION_SORT_KEYS[number] {
  return COLLECTION_SORT_KEYS.some((key) => key === value);
}

function parseDateFilter(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function endOfDate(date: Date) {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end;
}

export async function getInvoiceCollection(id: number) {
  id = positiveIdSchema.parse(id);
  const [collection] = await db.select().from(invoiceCollections).where(eq(invoiceCollections.id, id));
  if (!collection) return null;
  const invoiceIds = await db.select({ id: billingInvoices.id }).from(billingInvoices)
    .where(eq(billingInvoices.collectionId, id))
    .orderBy(asc(billingInvoices.id));
  return { ...collection, collected: Boolean(collection.collected), invoiceIds: invoiceIds.map(({ id: invoiceId }) => invoiceId) };
}

export async function listInvoiceCollectionInvoicesPage(collectionIdValue: number, options: GridListOptions = {}) {
  const collectionId = positiveIdSchema.parse(collectionIdValue);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(billingInvoices)
    .where(eq(billingInvoices.collectionId, collectionId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: billingInvoices.id,
    reference: billingInvoices.reference,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    medicalRecordType: medicalRecords.accidentType,
  }).from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .where(eq(billingInvoices.collectionId, collectionId))
    .orderBy(desc(billingInvoices.issueDate), asc(billingInvoices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

export async function listAvailableCollectionInvoices(collectionId?: number) {
  if (collectionId !== undefined) collectionId = positiveIdSchema.parse(collectionId);
  return db.select({
    id: billingInvoices.id,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    medicalRecordType: medicalRecords.accidentType,
    reference: billingInvoices.reference,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    insuranceProviderId: insurancePolicies.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
    collectionId: billingInvoices.collectionId,
  }).from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(collectionId === undefined
      ? isNull(billingInvoices.collectionId)
      : and(isNull(billingInvoices.collectionId), eq(billingInvoices.collectionId, collectionId)))
    .orderBy(desc(billingInvoices.issueDate));
}

export async function listAvailableCollectionInvoicesPage(
  providerIdValue: number | undefined,
  recordFilterValue: string,
  options: GridListOptions = {},
) {
  const providerId = providerIdValue === undefined ? undefined : positiveIdSchema.parse(providerIdValue);
  const recordFilter = textInputSchema.parse(recordFilterValue).trim();
  options = gridListOptionsSchema.parse(options);
  const conditions = [
    isNull(billingInvoices.collectionId),
    providerId === undefined ? undefined : eq(insurancePolicies.insuranceProviderId, providerId),
    recordFilter ? or(
      sql`instr(lower(${medicalRecords.reference}), lower(${recordFilter})) > 0`,
      sql`instr(lower(${medicalRecords.accidentType}), lower(${recordFilter})) > 0`,
      sql`instr(lower(${medicalRecords.accidentType} || '-' || substr(cast(${medicalRecords.reference} as text), 1, length(cast(${medicalRecords.reference} as text)) - 2) || '-' || substr(cast(${medicalRecords.reference} as text), -2)), lower(${recordFilter})) > 0`,
    ) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: billingInvoices.id,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    medicalRecordType: medicalRecords.accidentType,
    reference: billingInvoices.reference,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    insuranceProviderId: insurancePolicies.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
  }).from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(condition)
    .orderBy(desc(billingInvoices.issueDate), asc(billingInvoices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

type CollectionInput = {
  insuranceProviderId: number;
  invoiceIds: number[];
  totalAmount?: number;
  paymentMode?: "CHQ" | "VRM" | "CSH" | null;
  paymentReference?: string | null;
  bank?: string | null;
  collected?: boolean;
  collectionDate?: Date | null;
};

export async function createInvoiceCollection(input: CollectionInput) {
  const parsed = parseInput(input);
  return db.transaction((tx) => {
    const invoiceRows = getInvoices(tx, parsed.invoiceIds, parsed.insuranceProviderId);
    const totalAmount = roundCurrency(invoiceRows.reduce((total, row) => total + row.totalAmount, 0));
    const now = new Date();
    const reference = nextReference(tx, now);
    const [collection] = tx.insert(invoiceCollections).values({
      reference,
      insuranceProviderId: parsed.insuranceProviderId,
      requestDate: now,
      totalAmount,
      paymentMode: parsed.paymentMode,
      paymentReference: parsed.paymentReference,
      bank: parsed.bank,
      collected: parsed.collected,
      collectionDate: parsed.collectionDate,
    }).returning().all();
    if (!collection) throw new Error("The invoice collection could not be created.");
    tx.update(billingInvoices).set({ collectionId: collection.id }).where(inArray(billingInvoices.id, parsed.invoiceIds)).run();
    return collection;
  });
}

export async function updateInvoiceCollection(id: number, input: CollectionInput) {
  id = positiveIdSchema.parse(id);
  const parsed = parseInput(input);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(invoiceCollections).where(eq(invoiceCollections.id, id)).all();
    if (!existing) return null;
    if (existing.collected && (!parsed.collected || existing.insuranceProviderId !== parsed.insuranceProviderId)) {
      throw new Error("A collected invoice collection cannot be reopened or reassigned.");
    }
    const currentIds = tx.select({ id: billingInvoices.id }).from(billingInvoices).where(eq(billingInvoices.collectionId, id)).all().map(({ id: invoiceId }) => invoiceId);
    if (currentIds.length !== parsed.invoiceIds.length || currentIds.some((invoiceId) => !parsed.invoiceIds.includes(invoiceId))) {
      throw new Error("Invoices cannot be changed after collection creation.");
    }
    if (existing.insuranceProviderId !== parsed.insuranceProviderId) {
      throw new Error("The insurance provider cannot be changed after collection creation.");
    }
    const invoices = getInvoices(tx, parsed.invoiceIds, parsed.insuranceProviderId, id);
    const [updated] = tx.update(invoiceCollections).set({
      insuranceProviderId: parsed.insuranceProviderId,
      totalAmount: roundCurrency(invoices.reduce((total, invoice) => total + invoice.totalAmount, 0)),
      paymentMode: parsed.paymentMode,
      paymentReference: parsed.paymentReference,
      bank: parsed.bank,
      collected: parsed.collected,
      collectionDate: parsed.collectionDate,
    }).where(eq(invoiceCollections.id, id)).returning().all();
    if (!updated) return null;
    return updated;
  });
}

export async function deleteInvoiceCollection(id: number) {
  id = positiveIdSchema.parse(id);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(invoiceCollections).where(eq(invoiceCollections.id, id)).all();
    if (!existing) return null;
    if (existing.collected) throw new Error("A collected invoice collection cannot be deleted.");
    tx.update(billingInvoices).set({ collectionId: null }).where(eq(billingInvoices.collectionId, id)).run();
    const [deleted] = tx.delete(invoiceCollections).where(eq(invoiceCollections.id, id)).returning().all();
    return deleted ?? null;
  });
}

function getInvoices(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], invoiceIds: number[], providerId: number, currentCollectionId?: number) {
  if (!invoiceIds.length || new Set(invoiceIds).size !== invoiceIds.length) throw new Error("Select at least one invoice.");
  const rows = tx.select({
    id: billingInvoices.id,
    totalAmount: billingInvoices.totalAmount,
    collectionId: billingInvoices.collectionId,
    providerId: insurancePolicies.insuranceProviderId,
  }).from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .where(inArray(billingInvoices.id, invoiceIds)).all();
  if (rows.length !== invoiceIds.length) throw new Error("One or more selected invoices were not found.");
  if (rows.some((invoice) => invoice.providerId !== providerId)) throw new Error("All invoices must belong to the selected insurance provider.");
  if (rows.some((invoice) => invoice.collectionId !== null && invoice.collectionId !== currentCollectionId)) {
    throw new Error("One or more invoices already belong to another collection.");
  }
  return rows;
}

function nextReference(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], date: Date) {
  const year = String(date.getFullYear()).slice(-2);
  const yearStart = Number(`${year}00000000`);
  const yearEnd = Number(`${year}99999999`);
  const references = tx.select({ reference: invoiceCollections.reference }).from(invoiceCollections)
    .where(and(gte(invoiceCollections.reference, yearStart), lte(invoiceCollections.reference, yearEnd))).all();
  const sequence = references.reduce((max, row) => Math.max(max, row.reference % 10_000), 0) + 1;
  if (sequence > 9999) throw new Error("The yearly invoice-collection reference limit has been reached.");
  return Number(`${year}${String(date.getMonth() + 1).padStart(2, "0")}${String(sequence).padStart(4, "0")}`);
}

function parseInput(input: CollectionInput) {
  const values = invoiceCollectionInputSchema.parse(input);
  return {
    insuranceProviderId: values.insuranceProviderId,
    invoiceIds: values.invoiceIds,
    paymentMode: values.paymentMode ?? null,
    paymentReference: values.paymentReference?.trim() || null,
    bank: values.bank?.trim() || null,
    collected: values.collected === true,
    collectionDate: values.collectionDate ?? null,
  };
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
