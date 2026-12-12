import "server-only";

import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";

export type MedicalRecordFileContext = {
  medicalRecordReference: number;
  accidentType: string;
  accidentDate: Date;
  clientCompany: string;
  policyNumber: string;
  insuranceCompany: string;
  victimName: string;
};

type InvoicePdfData = MedicalRecordFileContext & {
  invoiceReference: number;
  issueDate: Date;
  totalAmount: number;
  services: { type: string; provider: string; date: Date; billingAmount: number; taxRate: number }[];
};

type MedicalDocumentPdfData = MedicalRecordFileContext & {
  type: string;
  generationDate: Date;
  observation: string | null;
};

const styles = StyleSheet.create({
  page: { padding: 44, fontFamily: "Helvetica", fontSize: 10, color: "#1e293b" },
  brand: { fontSize: 10, color: "#0f766e", fontWeight: 700, marginBottom: 8 },
  title: { fontSize: 22, color: "#134e4a", marginBottom: 6 },
  subtitle: { fontSize: 10, color: "#64748b", marginBottom: 24 },
  section: { marginTop: 16, marginBottom: 6, fontSize: 12, color: "#134e4a", fontWeight: 700 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e2e8f0", paddingVertical: 7 },
  label: { width: "34%", color: "#64748b" },
  value: { flex: 1 },
  tableHeader: { flexDirection: "row", backgroundColor: "#f1f5f9", padding: 7, fontWeight: 700 },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e2e8f0", padding: 7 },
  service: { width: "39%" },
  provider: { width: "28%" },
  date: { width: "16%" },
  amount: { width: "17%", textAlign: "right" },
  total: { marginTop: 14, textAlign: "right", fontSize: 14, fontWeight: 700, color: "#134e4a" },
  note: { marginTop: 16, padding: 12, backgroundColor: "#f8fafc", lineHeight: 1.5 },
  footer: { position: "absolute", bottom: 28, left: 44, right: 44, fontSize: 8, color: "#94a3b8", textAlign: "center" },
});

export async function renderInvoicePdf(data: InvoicePdfData) {
  return renderToBuffer(
    <Document title={`FACT-${data.invoiceReference}`} author="Medical Assistance">
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>MEDICAL ASSISTANCE</Text>
        <Text style={styles.title}>Invoice FACT-{data.invoiceReference}</Text>
        <Text style={styles.subtitle}>Placeholder invoice template - final design to be supplied.</Text>
        <View style={styles.row}><Text style={styles.label}>Record</Text><Text style={styles.value}>{formatRecordReference(data.accidentType, data.medicalRecordReference)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Policy</Text><Text style={styles.value}>{data.policyNumber}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Client company</Text><Text style={styles.value}>{data.clientCompany}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Insurance company</Text><Text style={styles.value}>{data.insuranceCompany}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Victim</Text><Text style={styles.value}>{data.victimName || "—"}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Issue date</Text><Text style={styles.value}>{formatDate(data.issueDate)}</Text></View>
        <Text style={styles.section}>Medical services</Text>
        <View style={styles.tableHeader}>
          <Text style={styles.service}>Service</Text><Text style={styles.provider}>Provider</Text><Text style={styles.date}>Date</Text><Text style={styles.amount}>Amount</Text>
        </View>
        {data.services.map((service, index) => <View key={`${service.type}-${index}`} style={styles.tableRow}>
          <Text style={styles.service}>{service.type}</Text><Text style={styles.provider}>{service.provider}</Text><Text style={styles.date}>{formatDate(service.date)}</Text><Text style={styles.amount}>{service.billingAmount.toFixed(2)}</Text>
        </View>)}
        <Text style={styles.total}>Total: {data.totalAmount.toFixed(2)}</Text>
        <Text style={styles.footer}>Generated placeholder. Replace with the approved invoice template before production use.</Text>
      </Page>
    </Document>,
  );
}

export async function renderMedicalDocumentPdf(data: MedicalDocumentPdfData) {
  return renderToBuffer(
    <Document title={`${data.type}-${data.medicalRecordReference}`} author="Medical Assistance">
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>MEDICAL ASSISTANCE</Text>
        <Text style={styles.title}>{documentTitle(data.type)}</Text>
        <Text style={styles.subtitle}>Placeholder document template - final design to be supplied.</Text>
        <View style={styles.row}><Text style={styles.label}>Document type</Text><Text style={styles.value}>{data.type}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Medical record</Text><Text style={styles.value}>{formatRecordReference(data.accidentType, data.medicalRecordReference)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Accident date</Text><Text style={styles.value}>{formatDate(data.accidentDate)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Client company</Text><Text style={styles.value}>{data.clientCompany}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Policy</Text><Text style={styles.value}>{data.policyNumber}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Insurance company</Text><Text style={styles.value}>{data.insuranceCompany}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Victim</Text><Text style={styles.value}>{data.victimName || "—"}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Generated</Text><Text style={styles.value}>{formatDate(data.generationDate)}</Text></View>
        {data.observation ? <Text style={styles.note}>{data.observation}</Text> : null}
        <Text style={styles.footer}>Generated placeholder. Replace with the approved document template before production use.</Text>
      </Page>
    </Document>,
  );
}

function documentTitle(type: string) {
  switch (type) {
    case "DECL":
    case "FILE": return "Medical record file";
    case "PEC":
    case "COVE": return "Medical coverage";
    case "VERI": return "Policy verification";
    case "CLOT":
    case "CLOS": return "Record closing letter";
    case "OUVE":
    case "OPEN": return "Record opening letter";
    default: return "Medical document";
  }
}

function formatRecordReference(type: string, reference: number) {
  const raw = String(reference).padStart(8, "0");
  return `${type}-${raw.slice(0, 6)}-${raw.slice(6)}`;
}

function formatDate(value: Date) {
  return `${String(value.getDate()).padStart(2, "0")}-${String(value.getMonth() + 1).padStart(2, "0")}-${value.getFullYear()}`;
}
