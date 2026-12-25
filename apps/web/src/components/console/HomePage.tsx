"use client";

import {
  QUESTIFY_HOME_BLOCKS,
  checkQuestifyHome,
  formatNumber,
  type Language,
  type QuestifyHome,
} from "@questify/shared";
import { useState } from "react";
import { BannerSlidesEditor } from "#src/components/BannerSlidesEditor.tsx";
import { Answer } from "#src/components/console/Answer.tsx";
import { Order, type Placed } from "#src/components/console/Order.tsx";
import { useDocument } from "#src/components/console/use-document.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { FaultScope, type FieldFault } from "#src/components/FieldFault.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  HOME_LAYOUT_API,
  bannerFault,
  readHomeLayout,
  sameOrder,
  type HomeLayoutRow,
} from "#src/lib/console-home.ts";
import { emptySlide } from "#src/lib/home-content-editor.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;

/** A slide on Questify home opens nothing or a web link; the other taps belong to an event's screens. */
const HOME_TAPS = ["none", "link"] as const;

/** The banner's slides. They are saved from here, so an order that is not saved yet stays as it is on the page. */
function BannerDrawer({
  language,
  layout,
  close,
  done,
}: Speaks & Readonly<{ layout: QuestifyHome; close: () => void; done: () => void }>) {
  const t = translatorFor(language);
  // With no slide yet the first one is what somebody came to write.
  const [kept] = useState(() => (layout.banner.length === 0 ? [emptySlide()] : layout.banner));
  const [banner, setBanner] = useState(kept);
  const [fault, setFault] = useState<FieldFault | null>(null);
  const { busy, taken, save } = useSaving(language, done);
  const send = async (form: HTMLFormElement) => {
    const next = { ...layout, banner };
    const checked = checkQuestifyHome(next);
    const wrong = bannerFault(next);
    if (!checked.ok || wrong !== null) {
      setFault(wrong === null ? null : { ...wrong, text: t(wrong.says.key, { n: wrong.says.n }) });
      focusFirst(form);
      return;
    }
    await save([{ method: "PUT", path: HOME_LAYOUT_API, payload: checked.value }]);
  };
  return (
    <FormDrawer
      language={language}
      title={t("hq.home.slide")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && JSON.stringify(banner) !== JSON.stringify(kept)}
      close={close}
      send={(form) => void send(form)}
    >
      {banner.length === 0 ? (
        <StateView
          art="guide-photo"
          title={t("console.home.noSlides")}
          action={
            <Button variant="primary" onClick={() => setBanner([emptySlide()])}>
              {t("layout.slide.add")}
            </Button>
          }
        />
      ) : (
        <FaultScope fault={fault}>
          <BannerSlidesEditor
            language={language}
            slides={banner}
            quests={[]}
            kinds={HOME_TAPS}
            onChange={(slides) => {
              setBanner(slides);
              setFault(null);
            }}
          />
        </FaultScope>
      )}
    </FormDrawer>
  );
}

function HomeEditor({
  language,
  row: { layout, revertible },
  reload,
}: Speaks & Readonly<{ row: HomeLayoutRow; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { editing, edit, editHref, close } = useDrawerAddress();
  const { busy, save, taken, back } = useDocument(language, HOME_LAYOUT_API, reload);
  /** The order being made, and the saved one it began from: once that is another one, this one is over. */
  const [draft, setDraft] = useState<Readonly<{ from: QuestifyHome; to: QuestifyHome }> | null>(
    null,
  );
  const list = draft !== null && sameOrder(draft.from, layout) ? draft.to : layout;
  const unsaved = !sameOrder(list, layout);
  const send = async () => {
    // What was saved is no draft any more, so "Undo" shows the earlier one and not this one again.
    if (await save({ ...layout, order: list.order, hidden: list.hidden })) {
      setDraft(null);
    }
  };
  const title = t("console.home.title");
  const count = layout.banner.length;
  const items = QUESTIFY_HOME_BLOCKS.map((entry): Placed<(typeof entry)["block"]> => ({
    key: entry.block,
    title: t(entry.title),
    locked: entry.protected,
    ...(entry.block === "banner"
      ? {
          href: editHref("banner"),
          facts: [
            count === 0
              ? t("hq.home.noSlides")
              : t("hq.home.slides", { count: formatNumber(count, language) }),
          ],
          fill:
            count === 0 ? (
              <Button size="sm" onClick={() => edit("banner")}>
                {t("layout.slide.add")}
              </Button>
            ) : undefined,
        }
      : {}),
  }));
  return (
    <>
      <PageHeader
        title={title}
        info={infoTip(t, "console.home.intro")}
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
        label={t("console.home.blocks")}
        items={items}
        list={list}
        saving={busy}
        change={({ order, hidden }) => setDraft({ from: layout, to: { ...layout, order, hidden } })}
      />
      <SaveBar
        language={language}
        unsaved={unsaved}
        saving={busy}
        discard={() => setDraft(null)}
        save={() => void send()}
      />
      {editing === "banner" ? (
        <BannerDrawer
          language={language}
          layout={layout}
          close={close}
          done={() => {
            close();
            taken();
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Questify home (T-713, FR-1838): what the app shows outside an event, in the order players see it. Blocks that are
 * always there can move but carry a lock; the banner's slides open from its row. A save reaches the apps within moments.
 */
export function HomePage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(HOME_LAYOUT_API, readHomeLayout);
  return (
    <Stack>
      {read.state.kind === "ready" ? null : (
        <PageHeader title={t("console.home.title")} info={infoTip(t, "console.home.intro")} />
      )}
      <Answer language={language} read={read}>
        {(row) => <HomeEditor language={language} row={row} reload={read.reload} />}
      </Answer>
    </Stack>
  );
}
