import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

import { medicalRecords } from "./medicalRecords";

export const medicalDocuments = sqliteTable("medical_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  medicalRecordId: integer("medical_record_id").notNull().references(() => medicalRecords.id),
  type: text("type", { enum: ["FILE", "COVE", "VERI", "CLOS", "OPEN"] }).notNull(),
  generationDate: integer("generation_date", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  uploaded: text("uploaded"),
  observation: text("observation"),
});

export type MedicalDocument = Omit<typeof medicalDocuments.$inferSelect, "medicalRecordId">;
