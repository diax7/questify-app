"use client";

import type { AnnouncementView, Language } from "@questify/shared";
import { HeldNotice } from "#src/components/HeldNotice.tsx";
import { AnnouncementChips, useAnnouncementFacts } from "#src/components/run/AnnouncementRow.tsx";
import { BothLanguages } from "#src/components/run/BothLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLanguage } from "#src/lib/announcements.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Facts } from "#src/ui/ListRow.tsx";

/** One announcement in full: its title and text in both languages, when it went out and how many it has reached. */
export function AnnouncementDrawer({
  language,
  one,
  busy,
  cancel,
  close,
}: Readonly<{
  language: Language;
  one: AnnouncementView;
  busy: boolean;
  /** Left out where it cannot be cancelled any more. */
  cancel?: (() => void) | undefined;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const facts = useAnnouncementFacts(language, true);
  return (
    <Drawer
      language={language}
      title={<bdi>{inLanguage(one, language).title}</bdi>}
      state={<AnnouncementChips language={language} one={one} />}
      close={close}
      busy={busy}
      foot={
        cancel === undefined ? undefined : (
          <Button changes variant="danger" disabled={busy} aria-busy={busy} onClick={cancel}>
            {t("announcements.page.cancel")}
          </Button>
        )
      }
    >
      <Facts facts={facts(one)} />
      <HeldNotice language={language} kind="announcement" targetId={one.id} />
      <BothLanguages language={language} message={one} />
    </Drawer>
  );
}
