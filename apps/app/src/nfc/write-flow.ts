import type { MessageKey } from "@questify/shared";
import type { Bilingual } from "#src/i18n/text.ts";
import type { TagWrite } from "#src/nfc/native.ts";

/**
 * A tag written on the phone whose confirm did not reach the server: retried with the same key and the same body (the
 * quest, label and lock as written, whatever the form says now), never rewritten.
 */
export type Pending = Readonly<{
  questId: string;
  quest: Bilingual;
  url: string;
  ticket: string;
  uid: string;
  label: string;
  locked: boolean;
  /** The operator asked for a lock the tag did not take. */
  lockMissed: boolean;
  key: string;
}>;

/**
 * Where the writing of a tag stands: nothing runs; the server is asked, before the tag or after it; the phone waits for a
 * tag; the tag holds a link of ours, so the operator is asked first; or the tag is written and the server has not said so.
 */
export type Step =
  | Readonly<{ kind: "idle" | "asking" | "holding" | "taken" }>
  | Readonly<{ kind: "unconfirmed"; pending: Pending }>;

type Unwritten = Exclude<TagWrite["kind"], "written" | "cancelled" | "taken">;

/** Why the phone did not write a tag. One it holds a link of ours on is asked about instead (`Step`). */
export const UNWRITTEN: Readonly<Record<Unwritten, MessageKey>> = {
  locked: "operator.nfc.locked",
  failed: "operator.nfc.failed",
  unsupported: "operator.nfc.unsupported",
  off: "operator.nfc.off",
  unusable: "operator.nfc.unusable",
};
