"use server";

import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "../index";
import { invoiceSettlements, medicalRecords, medicalServices, serviceProviders, serviceTypes } from "../schemas";
import { invoiceSettlementInputSchema, positiveIdSchema } from "./validation";
import { getGridPage } from "./gridList";
import type { GridListOptions } from "./gridListTypes";
import { gridListOptionsSchema } from "./validation";

export async function listInvoiceSettlements() {
  const rows = await db.select({
    id: invoiceSettlements.id,
    reference: invoiceSettlements.reference,
    serviceProviderId: invoiceSettlements.serviceProviderId,
    serviceProvider: serviceProviders.label,
    receptionDate: invoiceSettlements.receptionDate,
    totalAmount: invoiceSettlements.totalAmount,
    paymentMode: invoiceSettlements.paymentMode,
    paymentReference: invoiceSettlements.paymentReference,
    bank: invoiceSettlements.bank,
    settled: invoiceSettlements.settled,
    settlementDate: invoiceSettlements.settlementDate,
  }).from(invoiceSettlements)
    .innerJoin(serviceProviders, eq(invoiceSettlements.serviceProviderId, serviceProviders.id))
    .orderBy(desc(invoiceSettlements.receptionDate), asc(invoiceSettlements.id));
  return rows.map((row) => ({ ...row, settled: Boolean(row.settled) }));
}

const SETTLEMENT_SORT_KEYS = [
  "reference", "serviceProvider", "receptionDate", "totalAmount", "paymentMode",
  "paymentReference", "bank", "settled", "settlementDate",
] as const;

export async function listInvoiceSettlementsPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const filters = options.filters ?? {};
  const reference = filters.reference?.trim() ?? "";
  const provider = filters.serviceProvider?.trim() ?? "";
  const settled = filters.settled === "true" || filters.settled === "false" ? filters.settled : "";
  const receptionFrom = parseDateFilter(filters.receptionFrom);
  const receptionTo = parseDateFilter(filters.receptionTo);
  const conditions = [
    reference ? sql`instr(lower('SET-' || cast(${invoiceSettlements.reference} as text)), lower(${reference})) > 0` : undefined,
    provider ? eq(serviceProviders.label, provider) : undefined,
    receptionFrom ? gte(invoiceSettlements.receptionDate, receptionFrom) : undefined,
    receptionTo ? lte(invoiceSettlements.receptionDate, endOfDate(receptionTo)) : undefined,
    settled ? eq(invoiceSettlements.settled, settled === "true") : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() })
    .from(invoiceSettlements)
    .innerJoin(serviceProviders, eq(invoiceSettlements.serviceProviderId, serviceProviders.id))
    .where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isSettlementSortKey(options.sort) ? options.sort : "receptionDate";
  const sortColumn = sort === "serviceProvider" ? serviceProviders.label
    : sort === "totalAmount" ? invoiceSettlements.totalAmount
      : sort === "paymentMode" ? invoiceSettlements.paymentMode
        : sort === "paymentReference" ? invoiceSettlements.paymentReference
          : sort === "bank" ? invoiceSettlements.bank
            : sort === "settled" ? invoiceSettlements.settled
              : sort === "settlementDate" ? invoiceSettlements.settlementDate
                : sort === "reference" ? invoiceSettlements.reference : invoiceSettlements.receptionDate;
  const rows = await db.select({
    id: invoiceSettlements.id,
    reference: invoiceSettlements.reference,
    serviceProviderId: invoiceSettlements.serviceProviderId,
    serviceProvider: serviceProviders.label,
    receptionDate: invoiceSettlements.receptionDate,
    totalAmount: invoiceSettlements.totalAmount,
    paymentMode: invoiceSettlements.paymentMode,
    paymentReference: invoiceSettlements.paymentReference,
    bank: invoiceSettlements.bank,
    settled: invoiceSettlements.settled,
    settlementDate: invoiceSettlements.settlementDate,
  }).from(invoiceSettlements)
    .innerJoin(serviceProviders, eq(invoiceSettlements.serviceProviderId, serviceProviders.id))
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(invoiceSettlements.id))
    .limit(pageSize).offset(offset);
  return {
    rows: rows.map((row) => ({ ...row, settled: Boolean(row.settled) })),
    totalCount,
    page,
    pageSize,
    filters: { reference, serviceProvider: provider, receptionFrom: filters.receptionFrom ?? "", receptionTo: filters.receptionTo ?? "", settled },
    sort,
    sortDesc: options.sortDesc !== false,
  };
}

function isSettlementSortKey(value: unknown): value is typeof SETTLEMENT_SORT_KEYS[number] {
  return SETTLEMENT_SORT_KEYS.some((key) => key === value);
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

export async function listSettlementServices(settlementId?: number) {
  if (settlementId !== undefined) settlementId = positiveIdSchema.parse(settlementId);
  const conditions = settlementId === undefined
    ? isNull(medicalServices.settlementId)
    : or(isNull(medicalServices.settlementId), eq(medicalServices.settlementId, settlementId));
  return db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    recordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    serviceType: serviceTypes.label,
    serviceProviderId: medicalServices.serviceProviderId,
    serviceProvider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
    settlementId: medicalServices.settlementId,
  }).from(medicalServices)
    .innerJoin(medicalRecords, eq(medicalServices.medicalRecordId, medicalRecords.id))
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(conditions)
    .orderBy(asc(medicalServices.date));
}

export async function listSettlementServicesPage(
  providerIdValue: number | undefined,
  options: GridListOptions = {},
) {
  const providerId = providerIdValue === undefined ? undefined : positiveIdSchema.parse(providerIdValue);
  options = gridListOptionsSchema.parse(options);
  const conditions = [
    isNull(medicalServices.settlementId),
    providerId === undefined ? undefined : eq(medicalServices.serviceProviderId, providerId),
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(medicalServices).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    recordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    serviceType: serviceTypes.label,
    serviceProviderId: medicalServices.serviceProviderId,
    serviceProvider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
    settlementId: medicalServices.settlementId,
  }).from(medicalServices)
    .innerJoin(medicalRecords, eq(medicalServices.medicalRecordId, medicalRecords.id))
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(condition)
    .orderBy(asc(medicalServices.date), asc(medicalServices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

export async function listInvoiceSettlementServicesPage(settlementIdValue: number, options: GridListOptions = {}) {
  const settlementId = positiveIdSchema.parse(settlementIdValue);
  options = gridListOptionsSchema.parse(options);
  const condition = eq(medicalServices.settlementId, settlementId);
  const [countRow] = await db.select({ total: count() }).from(medicalServices).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    recordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    serviceType: serviceTypes.label,
    serviceProviderId: medicalServices.serviceProviderId,
    serviceProvider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
    settlementId: medicalServices.settlementId,
  }).from(medicalServices)
    .innerJoin(medicalRecords, eq(medicalServices.medicalRecordId, medicalRecords.id))
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(condition)
    .orderBy(asc(medicalServices.date), asc(medicalServices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

export async function getInvoiceSettlement(id: number) {
  id = positiveIdSchema.parse(id);
  const [settlement] = await db.select().from(invoiceSettlements).where(eq(invoiceSettlements.id, id));
  if (!settlement) return null;
  const serviceIds = await db.select({ id: medicalServices.id }).from(medicalServices)
    .where(eq(medicalServices.settlementId, id))
    .orderBy(asc(medicalServices.id));
  return { ...settlement, settled: Boolean(settlement.settled), serviceIds: serviceIds.map(({ id: serviceId }) => serviceId) };
}

type SettlementInput = {
  serviceProviderId: number;
  serviceIds: number[];
  receptionDate?: Date | null;
  totalAmount?: number;
  paymentMode?: "CHQ" | "VRM" | "CSH" | null;
  paymentReference?: string | null;
  bank?: string | null;
  settled?: boolean;
  settlementDate?: Date | null;
};

export async function createInvoiceSettlement(input: SettlementInput) {
  const values = parseInput(input);
  return db.transaction((tx) => {
    const services = getServices(tx, values.serviceIds, values.serviceProviderId);
    const date = new Date();
    const reference = nextReference(tx, date);
    const [settlement] = tx.insert(invoiceSettlements).values({
      reference,
      serviceProviderId: values.serviceProviderId,
      receptionDate: values.receptionDate ?? date,
      totalAmount: roundCurrency(services.reduce((total, row) => total + row.paymentAmount, 0)),
      paymentMode: values.paymentMode,
      paymentReference: values.paymentReference,
      bank: values.bank,
      settled: values.settled,
      settlementDate: values.settlementDate,
    }).returning().all();
    if (!settlement) throw new Error("The invoice settlement could not be created.");
    tx.update(medicalServices).set({ settlementId: settlement.id }).where(inArray(medicalServices.id, values.serviceIds)).run();
    return settlement;
  });
}

export async function updateInvoiceSettlement(id: number, input: SettlementInput) {
  id = positiveIdSchema.parse(id);
  const values = parseInput(input);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(invoiceSettlements).where(eq(invoiceSettlements.id, id)).all();
    if (!existing) return null;
    if (existing.settled && !values.settled) throw new Error("A settled invoice settlement cannot be reopened.");
    const currentIds = tx.select({ id: medicalServices.id }).from(medicalServices).where(eq(medicalServices.settlementId, id)).all().map(({ id: serviceId }) => serviceId);
    if (currentIds.length !== values.serviceIds.length || currentIds.some((serviceId) => !values.serviceIds.includes(serviceId))) {
      throw new Error("Services cannot be changed after settlement creation.");
    }
    if (existing.serviceProviderId !== values.serviceProviderId) {
      throw new Error("The service provider cannot be changed after settlement creation.");
    }
    const services = getServices(tx, values.serviceIds, values.serviceProviderId, id);
    const [updated] = tx.update(invoiceSettlements).set({
      serviceProviderId: values.serviceProviderId,
      receptionDate: values.receptionDate,
      totalAmount: roundCurrency(services.reduce((total, row) => total + row.paymentAmount, 0)),
      paymentMode: values.paymentMode,
      paymentReference: values.paymentReference,
      bank: values.bank,
      settled: values.settled,
      settlementDate: values.settlementDate,
    }).where(eq(invoiceSettlements.id, id)).returning().all();
    if (!updated) return null;
    return updated;
  });
}

export async function deleteInvoiceSettlement(id: number) {
  id = positiveIdSchema.parse(id);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(invoiceSettlements).where(eq(invoiceSettlements.id, id)).all();
    if (!existing) return null;
    if (existing.settled) throw new Error("A settled invoice settlement cannot be deleted.");
    tx.update(medicalServices).set({ settlementId: null }).where(eq(medicalServices.settlementId, id)).run();
    const [deleted] = tx.delete(invoiceSettlements).where(eq(invoiceSettlements.id, id)).returning().all();
    return deleted ?? null;
  });
}

function getServices(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], ids: number[], providerId: number, currentId?: number) {
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error("Select at least one service.");
  const rows = tx.select({
    id: medicalServices.id,
    paymentAmount: medicalServices.paymentAmount,
    settlementId: medicalServices.settlementId,
    providerId: medicalServices.serviceProviderId,
  }).from(medicalServices).where(inArray(medicalServices.id, ids)).all();
  if (rows.length !== ids.length) throw new Error("One or more selected services were not found.");
  if (rows.some((row) => row.providerId !== providerId)) throw new Error("All services must belong to the selected service provider.");
  if (rows.some((row) => row.settlementId !== null && row.settlementId !== currentId)) throw new Error("One or more services already belong to another settlement.");
  return rows;
}

function nextReference(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], date: Date) {
  const year = String(date.getFullYear()).slice(-2);
  const low = Number(`${year}00000000`);
  const high = Number(`${year}99999999`);
  const rows = tx.select({ reference: invoiceSettlements.reference }).from(invoiceSettlements)
    .where(and(gte(invoiceSettlements.reference, low), lte(invoiceSettlements.reference, high))).all();
  const sequence = rows.reduce((max, row) => Math.max(max, row.reference % 10_000), 0) + 1;
  if (sequence > 9999) throw new Error("The yearly invoice-settlement reference limit has been reached.");
  return Number(`${year}${String(date.getMonth() + 1).padStart(2, "0")}${String(sequence).padStart(4, "0")}`);
}

function parseInput(input: SettlementInput) {
  const parsed = invoiceSettlementInputSchema.parse(input);
  return {
    serviceProviderId: parsed.serviceProviderId,
    serviceIds: parsed.serviceIds,
    receptionDate: parsed.receptionDate ?? null,
    paymentMode: parsed.paymentMode ?? null,
    paymentReference: parsed.paymentReference?.trim() || null,
    bank: parsed.bank?.trim() || null,
    settled: parsed.settled === true,
    settlementDate: parsed.settlementDate ?? null,
  };
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
