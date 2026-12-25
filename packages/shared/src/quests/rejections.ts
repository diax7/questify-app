import type { MessageKey } from "#src/i18n/messages";

/**
 * The four usual reasons a team refuses what a player sent. A review sends the key beside the words the reviewer read, so
 * every player reads the reason in their own language; a reason somebody wrote has no key and stays as it was written.
 */
export const REJECTION_REASONS = ["unclear", "wrong", "repeat", "rules"] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

/** The words of each, for the reviewer who picks it and the player who reads it. */
export const REJECTION_WORDS = {
  unclear: "crew.rejectUnclear",
  wrong: "crew.rejectWrong",
  repeat: "crew.rejectRepeat",
  rules: "crew.rejectRules",
} as const satisfies Readonly<Record<RejectionReason, MessageKey>>;
