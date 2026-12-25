import {
  MESSAGES,
  REJECTION_REASONS,
  REJECTION_WORDS,
  type MessageKey,
  type RejectionReason,
} from "@questify/shared";

/** The four usual reasons an answer is not accepted. A photo and a text can fail for the same ones. */
export const REJECT_REASONS = REJECTION_REASONS.map((reason) => REJECTION_WORDS[reason]);

/** Which of the usual ones these words are, in whatever language; undefined for words of the operator's own. */
export const usualReason = (words: string): RejectionReason | undefined =>
  REJECTION_REASONS.find((reason) =>
    Object.values<string>(MESSAGES[REJECTION_WORDS[reason]]).includes(words),
  );

/**
 * A reason as the player reads it. The operator picks it in their own language and the server keeps the words: one of
 * the usual ones is said in the player's language, anything else stays as it was written.
 */
export function reasonIn(reason: string, t: (key: MessageKey) => string): string {
  const known = usualReason(reason);
  return known === undefined ? reason : t(REJECTION_WORDS[known]);
}
