import type { LocalizedText, MessageKey } from "@questify/shared";
import { Said } from "#src/auth/Said.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** A number of tries as each language says it (the server gives a code three). */
const triesLeft = (count: number): MessageKey =>
  count === 1
    ? "arrival.wrongCodeOne"
    : count === 2
      ? "arrival.wrongCodeTwo"
      : "arrival.wrongCodeFew";

/** What came of the last try with a code: how many are left after a wrong one, or what else went wrong. */
export function LastTry({
  count,
  problem,
}: Readonly<{ count: number | null; problem: LocalizedText | null }>) {
  const { t, language } = useI18n();
  if (count === null) return <Said words={problem?.[language]} />;
  return <Said line words={t(triesLeft(count), { count })} />;
}
