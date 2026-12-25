import { LEGAL_DOCUMENT_IDS, legalInForceSchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { readLegalInForce } from "#src/lib/legal-in-force.ts";

const documents = LEGAL_DOCUMENT_IDS.map((document) => ({
  document,
  version: "1.0",
  publishedAt: "2026-11-05T09:00:00.000Z",
}));

describe("the documents in force", () => {
  it("are read as the API writes them", () => {
    expect(legalInForceSchema.safeParse({ documents }).success).toBe(true);
    expect(readLegalInForce({ documents })).toEqual(documents);
    expect(readLegalInForce({ documents: [] })).toEqual([]);
  });

  it.each([
    undefined,
    {},
    { documents: "none" },
    { documents: [{ ...documents[0], document: "a_song" }] },
    { documents: [{ ...documents[0], version: "first" }] },
    { documents: [{ ...documents[0], publishedAt: null }] },
  ])("are not taken from %j", (body) => {
    expect(legalInForceSchema.safeParse(body).success).toBe(false);
    expect(readLegalInForce(body)).toBeUndefined();
  });
});
