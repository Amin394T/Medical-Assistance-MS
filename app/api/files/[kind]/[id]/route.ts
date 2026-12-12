import { eq } from "drizzle-orm";

import { db } from "@/db";
import { medicalCertificates } from "@/db/schemas";
import { ensureInvoiceFilePath, ensureMedicalDocumentFilePath } from "@/db/library/generated-file-paths";
import { readStoredFile } from "@/db/library/fileStorage";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) return notFound();

  try {
    let filePath: string | null;
    if (kind === "invoices") {
      filePath = await ensureInvoiceFilePath(id);
    } else if (kind === "medical-documents") {
      filePath = await ensureMedicalDocumentFilePath(id);
    } else if (kind === "medical-certificates") {
      const [certificate] = await db.select({ filePath: medicalCertificates.filePath })
        .from(medicalCertificates).where(eq(medicalCertificates.id, id));
      filePath = certificate?.filePath ?? null;
    } else {
      return notFound();
    }

    if (!filePath) return notFound();
    const file = await readStoredFile(filePath);
    const extension = file.filename.split(".").at(-1)?.toLowerCase();
    const contentType = extension === "pdf" ? "application/pdf"
      : extension === "png" ? "image/png"
        : extension === "jpg" || extension === "jpeg" ? "image/jpeg"
          : "application/octet-stream";
    return new Response(new Uint8Array(file.contents), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return notFound();
    console.error("File download failed.", error);
    return Response.json({ error: "The requested file could not be downloaded." }, { status: 500 });
  }
}

function notFound() {
  return Response.json({ error: "File not found." }, { status: 404 });
}
