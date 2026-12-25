import type { AccountBack } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";

const STATES = new Set<unknown>(["open", "taken", "done"] satisfies AccountBack["state"][]);
const CHANNELS = new Set<unknown>(["phone", "email"] satisfies AccountBack["channel"][]);

/** What the link to an earlier contact says (`accountBackSchema`), read by hand: the page stays light. */
export const readAccountBack = (body: unknown): AccountBack | undefined =>
  isRecord(body) &&
  STATES.has(body["state"]) &&
  CHANNELS.has(body["channel"]) &&
  (body["contact"] === null || typeof body["contact"] === "string")
    ? (body as AccountBack)
    : undefined;
