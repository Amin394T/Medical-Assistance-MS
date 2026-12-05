import { sqliteTable, integer, real } from "drizzle-orm/sqlite-core";

import { medicalRecords } from "./medicalRecords";
import { invoiceCollections } from "./invoiceCollections";

export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  medicalRecordId: integer("medical_record_id").notNull().references(() => medicalRecords.id),
  reference: integer("reference").notNull().unique(),
  issueDate: integer("issue_date", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  totalAmount: real("total_amount").notNull(),
  collectionId: integer("collection_id").references(() => invoiceCollections.id),
});

export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;
