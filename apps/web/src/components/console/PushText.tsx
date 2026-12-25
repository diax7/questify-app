import { GROUP_PUSH_BODY_MAX, GROUP_PUSH_TITLE_MAX, type Language } from "@questify/shared";
import { InBoth } from "#src/components/console/InBoth.tsx";
import type { SavedPush } from "#src/lib/console-group-push.ts";
import { translatorFor } from "#src/lib/language.ts";

/** What a push says, in both languages. `problem` is what is wrong with one text (`title.ar`, `body.en`). */
export function PushText({
  language,
  value: { titleAr, titleEn, bodyAr, bodyEn },
  problem,
  busy,
  change,
}: Readonly<{
  language: Language;
  value: SavedPush;
  problem: (field: string) => string | undefined;
  busy: boolean;
  change: (part: Partial<SavedPush>) => void;
}>) {
  const t = translatorFor(language);
  return (
    <>
      <InBoth
        language={language}
        labels={{ ar: t("announcements.page.titleAr"), en: t("announcements.page.titleEn") }}
        value={{ ar: titleAr, en: titleEn }}
        errors={{ ar: problem("title.ar"), en: problem("title.en") }}
        limit={GROUP_PUSH_TITLE_MAX}
        busy={busy}
        change={({ ar, en }) => change({ titleAr: ar, titleEn: en })}
      />
      <InBoth
        language={language}
        labels={{ ar: t("announcements.page.bodyAr"), en: t("announcements.page.bodyEn") }}
        value={{ ar: bodyAr, en: bodyEn }}
        errors={{ ar: problem("body.ar"), en: problem("body.en") }}
        limit={GROUP_PUSH_BODY_MAX}
        lines={4}
        busy={busy}
        change={({ ar, en }) => change({ bodyAr: ar, bodyEn: en })}
      />
    </>
  );
}
