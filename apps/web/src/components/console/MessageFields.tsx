import type { Language } from "@questify/shared";
import { InBoth } from "#src/components/console/InBoth.tsx";
import { MESSAGE_MAX, takeMessage, type MessageDraft } from "#src/lib/console-switches.ts";
import { translatorFor } from "#src/lib/language.ts";

/** What players read in place of something that is off. What is wrong with it is said once somebody `tried` to send it. */
export function MessageFields({
  language,
  value,
  needed,
  tried,
  busy,
  change,
}: Readonly<{
  language: Language;
  value: MessageDraft;
  /** A pause always says why; a feature that is off may go without a word. */
  needed: boolean;
  tried: boolean;
  busy: boolean;
  change: (value: MessageDraft) => void;
}>) {
  const t = translatorFor(language);
  const taken = takeMessage(value, needed);
  const faults = !tried || taken.ok ? {} : taken.faults;
  const free = needed ? "" : "Free";
  return (
    <InBoth
      language={language}
      labels={{
        ar: t(`hq.settings.message.ar${free}`),
        en: t(`hq.settings.message.en${free}`),
      }}
      value={value}
      errors={{
        ar: faults.ar === undefined ? undefined : t(faults.ar),
        en: faults.en === undefined ? undefined : t(faults.en),
      }}
      limit={MESSAGE_MAX}
      lines={3}
      busy={busy}
      change={change}
    />
  );
}
