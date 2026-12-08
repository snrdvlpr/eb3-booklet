import { DesignDocument, designDocumentSchema } from "@/lib/validation/schema";

export function downloadDesignJson(doc: DesignDocument, filename = "cover-design.json") {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(bytes: Uint8Array, filename: string, mime: string) {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export class DesignJsonError extends Error {}

/** Strict validation on import — an imported file is just as untrusted as
 * raw AI output, so it goes through the same strict schema (not the loose
 * AI schema, since a hand-authored/exported file is expected to already be
 * a complete, valid DesignDocument). */
export function parseDesignJson(text: string): DesignDocument {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DesignJsonError("File is not valid JSON.");
  }
  const result = designDocumentSchema.safeParse(json);
  if (!result.success) {
    throw new DesignJsonError(`File does not match the design schema: ${result.error.issues[0]?.message ?? "unknown error"}`);
  }
  return result.data;
}
