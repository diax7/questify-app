"use client";

import {
  PLAYER_INTRO_CARDS,
  samePlayerIntro,
  type IntroCardKey,
  type Language,
  type PlayerIntro,
} from "@questify/shared";
import { useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { Order } from "#src/components/console/Order.tsx";
import { useDocument } from "#src/components/console/use-document.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import {
  PLAYER_INTRO_API,
  lastShown,
  readPlayerIntroRow,
  type PlayerIntroRow,
} from "#src/lib/console-intro.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { Stack } from "#src/ui/Section.tsx";

type Speaks = Readonly<{ language: Language }>;

/** What stands on the road of each card in the app (`apps/app/src/onboarding/StoryScene.tsx`). */
const CARD_ART: Readonly<Record<IntroCardKey, WebArtName>> = {
  join: "gate-closed",
  quests: "quest-scan",
  points: "podium",
  prizes: "treasure-closed",
};

function IntroEditor({
  language,
  row: { intro, revertible },
  reload,
}: Speaks & Readonly<{ row: PlayerIntroRow; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { busy, save, back } = useDocument(language, PLAYER_INTRO_API, reload);
  /** The cards being arranged, and the saved ones they began from: once those are others, these are over. */
  const [draft, setDraft] = useState<Readonly<{ from: PlayerIntro; to: PlayerIntro }> | null>(null);
  const list = draft !== null && samePlayerIntro(draft.from, intro) ? draft.to : intro;
  const unsaved = !samePlayerIntro(list, intro);
  const send = async () => {
    // What was saved is no draft any more, so "Undo" shows the earlier one and not this one again.
    if (await save({ order: list.order, hidden: list.hidden })) {
      setDraft(null);
    }
  };
  const title = t("console.intro.title");
  return (
    <>
      <PageHeader
        title={title}
        info={infoTip(t, "console.intro.intro")}
        menu={
          <RowMenu
            language={language}
            title={title}
            items={[
              revertible &&
                !unsaved && { label: t("hq.goBack"), icon: "undo", select: () => void back() },
            ]}
          />
        }
      />
      <Order
        language={language}
        label={t("console.intro.cards")}
        items={PLAYER_INTRO_CARDS.map((entry) => ({
          key: entry.card,
          title: t(entry.title),
          locked: entry.card === lastShown(list),
          art: CARD_ART[entry.card],
        }))}
        list={list}
        saving={busy}
        change={(to) => setDraft({ from: intro, to })}
      />
      <SaveBar
        language={language}
        unsaved={unsaved}
        saving={busy}
        discard={() => setDraft(null)}
        save={() => void send()}
      />
    </>
  );
}

/**
 * The cards a new player sees when the app opens (T-802b, FR-1803): their order and which are shown, one at least. Their
 * words are edited with the app's other texts. A save reaches the apps within moments.
 */
export function IntroPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(PLAYER_INTRO_API, readPlayerIntroRow);
  return (
    <Stack>
      {read.state.kind === "ready" ? null : (
        <PageHeader title={t("console.intro.title")} info={infoTip(t, "console.intro.intro")} />
      )}
      <Answer language={language} read={read}>
        {(row) => <IntroEditor language={language} row={row} reload={read.reload} />}
      </Answer>
    </Stack>
  );
}
