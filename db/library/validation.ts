import { z } from "zod";
import { medicalDocumentTypeValues } from "./medicalDocumentTypes";

const numericValueSchema = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number)
  .pipe(z.number().finite());

export const positiveIdSchema = numericValueSchema.pipe(z.number().int().positive());
export const nonNegativeAmountSchema = numericValueSchema.pipe(z.number().nonnegative());
export const finiteAmountSchema = numericValueSchema;
export const textInputSchema = z.string();

export const gridListOptionsSchema = z.object({
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
  search: z.string().optional(),
  filters: z.record(z.string(), z.string()).optional(),
  sort: z.string().optional(),
  sortDesc: z.boolean().optional(),
}).strict();

export const medicalRecordListOptionsSchema = z.object({
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
  sort: z.enum([
    "reference",
    "policy",
    "clientCompany",
    "insuranceCompany",
    "victimName",
    "victimNationalId",
    "accidentDate",
    "status",
    "manager",
  ]).optional(),
  sortDesc: z.boolean().optional(),
  filters: z.object({
    policyNumber: z.string(),
    clientCompany: z.string(),
    referenceNumber: z.string(),
    victimName: z.string(),
    victimNationalId: z.string(),
    recordStatus: z.enum(["", "In Progress", "Disputed", "Rejected", "Closed", "Abandoned"]),
    manager: z.string(),
    accidentFrom: z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/),
    accidentTo: z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/),
  }).strict().optional(),
}).strict();

const requiredTextSchema = z.string().trim().min(1);
const nullableTextSchema = z.string().nullable();
const optionalNullableTextSchema = nullableTextSchema.optional();
const dateSchema = z.union([z.date(), z.string().trim().min(1)])
  .transform((value) => value instanceof Date ? value : new Date(value))
  .pipe(z.date());
const nullableDateSchema = z.preprocess(
  (value) => value === "" || value === undefined ? null : value,
  dateSchema.nullable(),
);
const optionalAmountSchema = z.preprocess(
  (value) => value === "" || value === null || value === undefined ? undefined : value,
  nonNegativeAmountSchema.optional(),
);

export const medicalRecordCreateSchema = z.object({
  policyId: positiveIdSchema.nullable(),
  reportingDate: dateSchema,
  reporterName: nullableTextSchema,
  reporterPhone: nullableTextSchema,
  accidentDate: dateSchema,
  accidentType: z.enum(["AT", "MD", "VP", "SS", "MP"]),
  accidentPlace: z.enum(["WKS", "RUT", "OFC", "CST"]).nullable(),
  accidentCause: nullableTextSchema,
  accidentEvolution: z.enum(["INT", "RLP", "DTH", "CMP"]),
  victimFirstName: nullableTextSchema,
  victimLastName: nullableTextSchema,
  victimPhone: nullableTextSchema,
  victimNationalId: nullableTextSchema,
  victimJob: nullableTextSchema,
}).strict();

export const medicalRecordUpdateSchema = medicalRecordCreateSchema
  .extend({
    status: z.enum(["PRG", "RJC", "DSP", "CLS", "ABN"]),
    statusReason: z.enum(["SPD", "TRM", "LMT", "MSN"]).nullable(),
    regulatoryDoctor: nullableTextSchema,
    observation: nullableTextSchema,
  })
  .strict();

export const serviceInputSchema = z.object({
  serviceTypeId: positiveIdSchema,
  serviceProviderId: positiveIdSchema,
  date: dateSchema.optional(),
  place: optionalNullableTextSchema,
  observation: optionalNullableTextSchema,
  paymentAmount: optionalAmountSchema,
  billingAmount: optionalAmountSchema,
  taxRate: optionalAmountSchema,
}).strict();

export const serviceUpdateSchema = z.object({
  serviceTypeId: positiveIdSchema,
  serviceProviderId: positiveIdSchema,
  date: dateSchema,
  place: nullableTextSchema,
  observation: nullableTextSchema,
  paymentAmount: nonNegativeAmountSchema,
  billingAmount: nonNegativeAmountSchema,
  taxRate: nonNegativeAmountSchema,
}).strict();

const certificateFields = {
  type: z.enum(["INIT", "PROL", "AGGR", "ABLA", "RECO", "WORK", "RELA"]),
  compensationRate: nonNegativeAmountSchema.nullable().optional(),
  dayCount: numericValueSchema.pipe(z.number().int().nonnegative()),
  startDate: dateSchema,
  observation: optionalNullableTextSchema,
};

export const medicalCertificateInputSchema = z.object(certificateFields)
  .extend({ id: positiveIdSchema.optional() })
  .transform(({ startDate, dayCount, ...values }) => {
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + dayCount);
    return { ...values, startDate, dayCount, endDate };
  });

export const medicalDocumentInputSchema = z.object({
  id: positiveIdSchema.optional(),
  type: z.enum(medicalDocumentTypeValues),
  observation: optionalNullableTextSchema,
}).strict();

export const insuranceProviderInputSchema = z.object({
  id: positiveIdSchema.optional(),
  label: requiredTextSchema,
  phone: optionalNullableTextSchema,
  email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
}).strip();

export const serviceProviderInputSchema = z.object({
  id: positiveIdSchema.optional(),
  label: requiredTextSchema,
  profile: requiredTextSchema,
  contactName: optionalNullableTextSchema,
  phone: requiredTextSchema,
  email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
}).strip();

export const serviceTypeInputSchema = z.object({
  id: positiveIdSchema.optional(),
  label: requiredTextSchema,
  paymentAmount: nonNegativeAmountSchema,
  billingAmount: nonNegativeAmountSchema,
  taxRate: nonNegativeAmountSchema,
  targetProfile: requiredTextSchema,
}).strip();

export const insurancePolicyInputSchema = z.object({
  id: positiveIdSchema.optional(),
  policyNumber: requiredTextSchema,
  clientCompany: requiredTextSchema,
  clientActivity: optionalNullableTextSchema,
  clientAddress: optionalNullableTextSchema,
  clientCity: optionalNullableTextSchema,
  type: z.enum(["GLB", "NMT"]),
  status: z.enum(["VLD", "SPD", "TRM"]),
  statusDate: dateSchema,
  uploadDate: dateSchema.optional(),
  insuranceProviderId: positiveIdSchema,
}).strip();

export const invoiceCollectionInputSchema = z.object({
  insuranceProviderId: positiveIdSchema,
  invoiceIds: z.array(positiveIdSchema).min(1).refine(
    (ids) => new Set(ids).size === ids.length,
    "An invoice can only be selected once.",
  ),
  paymentMode: z.enum(["CHQ", "VRM", "CSH"]).nullable().optional(),
  paymentReference: optionalNullableTextSchema,
  bank: optionalNullableTextSchema,
  collected: z.boolean().optional(),
  collectionDate: nullableDateSchema.optional(),
});

export const billingCashingInputSchema = invoiceCollectionInputSchema
  .omit({ collected: true, collectionDate: true })
  .extend({
    cashed: z.boolean().nullable().optional(),
    cashingDate: nullableDateSchema.optional(),
  });

export const invoiceSettlementInputSchema = z.object({
  serviceProviderId: positiveIdSchema,
  serviceIds: z.array(positiveIdSchema).min(1).refine(
    (ids) => new Set(ids).size === ids.length,
    "A service can only be selected once.",
  ),
  receptionDate: nullableDateSchema.optional(),
  paymentMode: z.enum(["CHQ", "VRM", "CSH"]).nullable().optional(),
  paymentReference: optionalNullableTextSchema,
  bank: optionalNullableTextSchema,
  settled: z.boolean().optional(),
  settlementDate: nullableDateSchema.optional(),
});

export const invoiceServiceInputSchema = z.object({
  id: positiveIdSchema,
  paymentAmount: nonNegativeAmountSchema,
  billingAmount: nonNegativeAmountSchema,
  taxRate: nonNegativeAmountSchema,
}).strict();

export const invoiceServiceIdsSchema = z.array(positiveIdSchema).min(1).refine(
  (ids) => new Set(ids).size === ids.length,
  "A service can only be selected once.",
);

export const invoiceCreateInputSchema = z.object({
  medicalRecordId: positiveIdSchema,
  services: z.array(invoiceServiceInputSchema).min(1).refine(
    (services) => new Set(services.map(({ id }) => id)).size === services.length,
    "A service can only be selected once.",
  ),
}).strict();

export const insuranceCommissionInputSchema = z.array(z.string().regex(/^[^|]+\|[^|]+$/)).length(5);
export const insuranceCommissionValueSchema = z.object({
  recordType: z.enum(["AT", "MD", "VP", "SS", "MP"]),
  commission: finiteAmountSchema,
});

export const policyDeltaRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  policyNumber: requiredTextSchema,
  clientCompany: requiredTextSchema,
  clientActivity: nullableTextSchema,
  clientAddress: nullableTextSchema,
  clientCity: nullableTextSchema,
  insurer: nullableTextSchema,
  type: z.enum(["GLB", "NMT"]).nullable(),
  statusDate: z.date(),
  status: z.enum(["VLD", "SPD", "TRM"]),
}).strict();

export const employeeDeltaRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  policyNumber: requiredTextSchema,
  employee: requiredTextSchema,
}).strict();

export const policyDeltaUploadInputSchema = z.object({
  insuranceProviderId: positiveIdSchema,
  policyFile: z.custom<File>((value) => typeof File !== "undefined" && value instanceof File),
  employeeFile: z.custom<File>((value) => typeof File !== "undefined" && value instanceof File).nullable(),
});
