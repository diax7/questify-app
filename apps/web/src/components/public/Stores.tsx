import type { Language } from "@questify/shared";
import { webConfig } from "#src/lib/config.ts";
import { translatorFor } from "#src/lib/language.ts";
import { ButtonLink } from "#src/ui/Button.tsx";

/** The app in its stores, once it is there. */
export function Stores({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const { appStoreUrl, playStoreUrl } = webConfig();
  return (
    <>
      {appStoreUrl === undefined ? null : (
        <ButtonLink href={appStoreUrl}>{t("visit.appStore")}</ButtonLink>
      )}
      {playStoreUrl === undefined ? null : (
        <ButtonLink href={playStoreUrl}>{t("eventPage.play")}</ButtonLink>
      )}
    </>
  );
}
