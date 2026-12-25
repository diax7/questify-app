import type { ExportKind, Language } from "@questify/shared";
import { downloadBlob } from "#src/lib/download-text.ts";
import { EXPORT_REQUEST_TIMEOUT_MS } from "#src/lib/post-json.ts";
import { noticeEnded, saysEnded } from "#src/lib/session-ended.ts";

/**
 * Asks the API for one file and hands it to the browser. The API audits the export and writes the file in pieces; the
 * answer is read as a blob so the byte-order mark Excel needs for Arabic reaches the file. Resolves to whether it worked,
 * and for one that did not to what the API answered; undefined when there was no answer.
 */
export async function saveExport(
  eventApi: string,
  kind: ExportKind,
  language: Language,
  sponsorId: string,
): Promise<"saved" | "signed_out" | Readonly<{ refused: unknown }>> {
  try {
    const response = await fetch(`${eventApi}/exports/${kind}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sponsorId === "" ? { language } : { language, sponsorId }),
      signal: AbortSignal.timeout(EXPORT_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => undefined);
      noticeEnded(response.status, body);
      return saysEnded(response.status, body) ? "signed_out" : { refused: body };
    }
    downloadBlob(`${kind}.csv`, await response.blob());
    return "saved";
  } catch {
    return { refused: undefined };
  }
}
