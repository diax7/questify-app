import type { SignupAcceptance } from "@questify/shared";

export type TermsState = Readonly<{
  /** The versions in force: what a person accepts. */
  versions: SignupAcceptance | undefined;
  /** The last read brought none. */
  failed: boolean;
}>;

export const NO_TERMS: TermsState = { versions: undefined, failed: false };

/**
 * The versions of the terms and the privacy policy that a person accepts (FR-1705). They are read when the screen opens
 * and again for as long as that fails; whoever needs them waits for the read that is on its way, and never goes on
 * without them.
 */
export function createTerms(
  load: () => Promise<SignupAcceptance | undefined>,
  show: (state: TermsState) => void,
) {
  let versions: SignupAcceptance | undefined;
  let reading: Promise<SignupAcceptance | undefined> | undefined;
  let round = 0;

  const start = async (): Promise<SignupAcceptance | undefined> => {
    const mine = ++round;
    const found = await load().catch(() => undefined);
    // Newer versions came meanwhile, from the server's own refusal: this answer is the old one.
    if (mine !== round) return versions;
    reading = undefined;
    versions = found;
    show({ versions, failed: versions === undefined });
    return versions;
  };
  const read = () => (reading ??= start());

  return {
    read,
    /** At once when they are known, else as soon as the read has ended. */
    ready: async () => versions ?? (await read()),
    /** The versions the server named when it refused the old ones; when it named none, they are read again. */
    renew(next: SignupAcceptance | undefined): void {
      round += 1;
      reading = undefined;
      versions = next;
      show({ versions, failed: false });
      if (next === undefined) void read();
    },
  };
}
