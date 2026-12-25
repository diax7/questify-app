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
import { useDocument, type Document } from "#src/components/console/use-document.ts";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { FaultScope, type FieldFault } from "#src/components/FieldFault.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  HOME_LAYOUT_API,
  bannerFault,
  readHomeLayout,
  sameOrder,
  slidesOver,
  type HomeLayoutRow,
} from "#src/lib/console-home.ts";
import { emptySlide } from "#src/lib/home-content-editor.ts";
import { translatorFor } from "#src/lib/language.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import type { PostResult } from "#src/lib/post-json.ts";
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

const HOME = {
  path: HOME_LAYOUT_API,
  api: HOME_LAYOUT_API,
  read: readHomeLayout,
  saved: readHomeLayout,
  holds: (row: HomeLayoutRow) => row,
} as const;

/** The banner's slides. They are saved from here, so an order that is not saved yet stays as it is on the page. */
function BannerDrawer({
  language,
  source,
  close,
  done,
}: Speaks &
  Readonly<{
    source: Source<HomeLayoutRow>;
    close: () => void;
    done: (last: PostResult | null) => void;
  }>) {
  const t = translatorFor(language);
  const { layout } = source.known;
  // With no slide yet the first one is what somebody came to write.
  const [first] = useState(emptySlide);
  const kept = layout.banner.length === 0 ? [first] : layout.banner;
  const { draft: banner, put: setBanner } = useDraft(layout, () => kept, slidesOver);
  const [fault, setFault] = useState<FieldFault | null>(null);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const send = async (form: HTMLFormElement) => {
    const next = { ...layout, banner };
    const checked = checkQuestifyHome(next);
    const wrong = bannerFault(next);
    if (!checked.ok || wrong !== null) {
      setFault(wrong === null ? null : { ...wrong, text: t(wrong.says.key, { n: wrong.says.n }) });
      focusFirst(form);
      return;
    }
    const { banner: slides } = checked.value;
    await save(async () => {
      const now = await unchanged(source, (row) => row.layout.banner);
      // The order of the blocks is the page's own: as it is saved by now.
      const payload = now === null ? null : { ...now.layout, banner: slides };
      return payload === null ? null : [{ method: "PUT", path: HOME_LAYOUT_API, payload }];
    });
  };
  return (
    <FormDrawer
      language={language}
      title={t("hq.home.slide")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && !sameValue(banner, kept)}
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

/** What the page arranges: which blocks there are in what order, and which are hidden. */
const arranged = ({ order, hidden }: QuestifyHome): Pick<QuestifyHome, "order" | "hidden"> => ({
  order,
  hidden,
});

function HomeEditor({
  language,
  document,
  reload,
}: Speaks & Readonly<{ document: Document<HomeLayoutRow>; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { editing, edit, editHref, close } = useDrawerAddress();
  const { layout, revertible } = document.known;
  const { busy, save, taken, back } = useDocument(language, document, reload);
  const { draft: list, put, drop } = useDraft(layout, arranged);
  const unsaved = !sameOrder(list, layout);
  const send = async () => {
    // What was saved is no draft any more, so "Undo" shows the earlier one and not this one again.
    if (
      await save(
        (row) => arranged(row.layout),
        (now) => ({ ...now.layout, ...list }),
      )
    ) {
      drop();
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
        change={put}
      />
      <SaveBar
        language={language}
        unsaved={unsaved}
        saving={busy}
        discard={drop}
        save={() => void send()}
      />
      {editing === "banner" ? (
        <BannerDrawer
          language={language}
          source={document}
          close={close}
          done={(last) => {
            close();
            taken(last);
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
        {(row) => (
          <HomeEditor
            language={language}
            document={{ ...HOME, known: row, renew: read.refresh }}
            reload={read.reload}
          />
        )}
      </Answer>
    </Stack>
  );
}
