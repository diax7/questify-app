"use client";

import type { Language, NoticesView } from "@questify/shared";
import { useState } from "react";
import { MessageFields } from "#src/components/console/MessageFields.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import {
  BANNER_PATH,
  NOTICES_API,
  bannerBodyOf,
  bannerDraftOf,
  bannerFaults,
  bannerState,
  readNotices,
  type Banner,
  type BannerTime,
} from "#src/lib/console-notices.ts";
import { saudiStamp } from "#src/lib/console-questify.ts";
import { takeMessage } from "#src/lib/console-switches.ts";
import { translatorFor } from "#src/lib/language.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

const bannerOf = ({ banner }: NoticesView) => banner;

/** The banner's words, and from when to when it stands on Questify Home, in Saudi time. */
function BannerDrawer({
  language,
  source,
  close,
  done,
}: Speaks & Readonly<{ source: Source<NoticesView>; close: () => void; done: () => void }>) {
  const t = translatorFor(language);
  const { banner } = source.known;
  const { draft, put } = useDraft(banner, bannerDraftOf);
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const faults = tried ? bannerFaults(draft) : {};
  const time = (name: BannerTime) => {
    const fault = faults[name];
    return (
      <Field
        label={t(`hq.settings.banner.${name}`)}
        error={fault === undefined ? undefined : t(fault)}
      >
        <DateTimeInput
          language={language}
          value={draft[name]}
          readOnly={busy}
          onChange={(chose) => put({ ...draft, [name]: chose.target.value })}
        />
      </Field>
    );
  };
  return (
    <FormDrawer
      language={language}
      title={t(banner === null ? "hq.settings.banner.new" : "console.notices.banner")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && !sameValue(draft, bannerDraftOf(banner))}
      close={close}
      send={(form) => {
        setTried(true);
        const words = takeMessage(draft.message, true);
        const payload =
          words.ok && words.message !== null ? bannerBodyOf(draft, words.message) : undefined;
        if (payload === undefined) {
          focusFirst(form);
        } else {
          void save(async () =>
            (await unchanged(source, bannerOf)) === null
              ? null
              : [{ method: "PUT", path: BANNER_PATH, payload }],
          );
        }
      }}
    >
      <MessageFields
        language={language}
        value={draft.message}
        needed
        tried={tried}
        busy={busy}
        change={(message) => put({ ...draft, message })}
      />
      <FieldGroup layout="columns">
        {time("startsAt")}
        {time("endsAt")}
      </FieldGroup>
    </FormDrawer>
  );
}

const TONES = { on: "success", soon: "info", over: "neutral" } as const;

/** The one banner there is, and whether players see it now. */
function BannerRow({
  language,
  banner,
  href,
  remove,
}: Speaks & Readonly<{ banner: Banner; href: string; remove: () => void }>) {
  const t = translatorFor(language);
  const now = useNow();
  const state = now === null ? null : bannerState(banner, now);
  return (
    <ListRow
      language={language}
      art="horn"
      title={banner.message[language]}
      href={href}
      state={
        state === null ? undefined : (
          <Badge tone={TONES[state]}>{t(`hq.settings.banner.${state}`)}</Badge>
        )
      }
      facts={[
        `${saudiStamp(banner.startsAt, language)} – ${saudiStamp(banner.endsAt, language)}`,
        t("hq.clock"),
      ]}
      menu={[
        {
          label: t("console.notices.banner.remove"),
          icon: "trash",
          danger: true,
          select: remove,
        },
      ]}
    />
  );
}

/** The banner on Questify Home (FR-1772). Taking it away can be undone, so nothing is asked first. */
export function BannerPart({
  language,
  notices,
  reload,
}: Speaks & Readonly<{ notices: NoticesView; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { banner } = notices;
  const source = { path: NOTICES_API, read: readNotices, renew: reload } as const;
  const drawer = useDrawerAddress();
  const { saved } = useToast();
  const { change } = useChange(language, "");
  const unchanged = useUnchanged(language);
  /** Takes the banner away, or puts it back, while it still stands as `known`. */
  const run = async (known: Banner | null, payload: Banner | null, undo?: () => void) => {
    if ((await unchanged({ ...source, known: { ...notices, banner: known } }, bannerOf)) === null) {
      return;
    }
    const method = payload === null ? "DELETE" : "PUT";
    await change(
      { method, path: BANNER_PATH, ...(payload === null ? {} : { payload }) },
      undefined,
      undo,
    );
    await reload();
  };
  return (
    <Part title={t("console.notices.banner")}>
      {banner === null ? (
        <StateView
          size="section"
          art="horn"
          title={t("hq.settings.banner.none")}
          action={<Button onClick={drawer.add}>{t("hq.settings.banner.new")}</Button>}
        />
      ) : (
        <List label={t("console.notices.banner")}>
          <BannerRow
            language={language}
            banner={banner}
            href={drawer.editHref("banner")}
            remove={() => void run(banner, null, () => void run(null, banner))}
          />
        </List>
      )}
      {drawer.adding || (drawer.editing === "banner" && banner !== null) ? (
        <BannerDrawer
          language={language}
          source={{ ...source, known: notices }}
          close={drawer.close}
          done={() => {
            drawer.close();
            saved();
            void reload();
          }}
        />
      ) : null}
    </Part>
  );
}
