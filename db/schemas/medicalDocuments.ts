import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

import { medicalRecords } from "./medicalRecords";
import { medicalDocumentTypeValues } from "../library/medicalDocumentTypes";

export const medicalDocuments = sqliteTable("medical_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  medicalRecordId: integer("medical_record_id").notNull().references(() => medicalRecords.id),
  type: text("type", { enum: medicalDocumentTypeValues }).notNull(),
  generationDate: integer("generation_date", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  observation: text("observation"),
  filePath: text("file_path"),
});

export type MedicalDocument = Omit<typeof medicalDocuments.$inferSelect, "medicalRecordId">;
