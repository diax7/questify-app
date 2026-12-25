import { featureUsagePageSchema, type FeatureUsagePage } from "@questify/shared";

/** The console's per-organizer feature usage (T-714, FR-1839): one page of organizers, read with a search and a cursor. */
export const FEATURE_USAGE_API = "/v1/admin/feature-usage";

/** The address of a page for a search and a cursor; empty parts are left out. */
export function featureUsagePath(query: Readonly<{ q: string; cursor: string | null }>): string {
  const params = new URLSearchParams();
  if (query.q.trim() !== "") {
    params.set("q", query.q.trim());
  }
  if (query.cursor !== null) {
    params.set("cursor", query.cursor);
  }
  const search = params.toString();
  return search === "" ? FEATURE_USAGE_API : `${FEATURE_USAGE_API}?${search}`;
}

/** Answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readFeatureUsagePage(body: unknown): FeatureUsagePage | undefined {
  const parsed = featureUsagePageSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}
