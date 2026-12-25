import type { Language, MessageKey } from "@questify/shared";
import type { WebArtName } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/**
 * What a phone's own camera or reader opens for a code that only the app can use (T-104, T-308, T-309): what the code
 * is, and the way in that works here. The page reads nothing and calls nothing, and its button never carries the code.
 */
export function OutsideApp({
  language,
  path,
  art,
  title,
  fact,
}: Readonly<{
  language: Language;
  path: string;
  art: WebArtName;
  title: MessageKey;
  fact?: MessageKey;
}>) {
  const t = translatorFor(language);
  return (
    <AppShell area="public" language={language} path={path} narrow>
      <StateView
        size="page"
        art={art}
        title={t(title)}
        fact={fact === undefined ? null : t(fact)}
        action={
          <ButtonLink variant="primary" href={`/${language}`}>
            {t("visit.enterCode")}
          </ButtonLink>
        }
      />
    </AppShell>
  );
}
