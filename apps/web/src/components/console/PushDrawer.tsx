"use client";

import {
  GROUP_PUSH_INTERESTS_MAX,
  GROUP_PUSH_REACH_CAP,
  formatNumber,
  type City,
  type GroupPushPreview,
  type Interest,
  type Language,
} from "@questify/shared";
import { useRef, useState } from "react";
import { Answer, type Read } from "#src/components/console/Answer.tsx";
import { PushText } from "#src/components/console/PushText.tsx";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import styles from "#src/components/console/console.module.css";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { cityChoices, cityName } from "#src/lib/cities.ts";
import { nameIn } from "#src/lib/console.ts";
import {
  BLANK_PUSH,
  GROUP_PUSH_API,
  GROUP_PUSH_PREVIEW_API,
  checkPush,
  isBlankPush,
  readPreview,
  whereText,
  type Places,
  type PushDraft,
  type SavedPush,
} from "#src/lib/console-group-push.ts";
import { interestChoices, interestName } from "#src/lib/interests.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Lists = Readonly<{ cities: Read<readonly City[]>; interests: Read<readonly Interest[]> }>;

/** What the API says about the people chosen, not about the words. */
const AUDIENCE_REFUSED = ["not_found", "group_push_event_closed", "group_push_nobody"];

/** Whom it goes to, `where` for the players opted in to offers, and how many they are, asked once before it is sent. */
function reachText(preview: GroupPushPreview, where: string, language: Language): string {
  const t = translatorFor(language);
  const count = preview.capped
    ? t("hq.push.overCap", { count: formatNumber(GROUP_PUSH_REACH_CAP, language) })
    : formatNumber(preview.reach, language);
  return preview.event === null
    ? t("hq.push.send.promo", { where, count })
    : t("hq.push.send.event", { name: isolate(nameIn(preview.event.name, language)), count });
}

/** What is written of a push, what is wrong with it once somebody tried to send it, and the sending. */
function usePush(language: Language, places: Places, done: () => void) {
  const t = translatorFor(language);
  const [draft, setDraft] = useState<PushDraft>(BLANK_PUSH);
  const [tried, setTried] = useState(false);
  const { ask, dialog } = useConfirmation(language);
  // The people are counted before it asks, and the button lets go of the focus then: it has it back after the question.
  const pressed = useFocusBack(dialog !== null);
  const { refused, own, forget } = useRefused(language, AUDIENCE_REFUSED, {
    not_found: t("hq.push.noEvent"),
    group_push_nobody: t("hq.push.nobody"),
  });
  const look = useChange(language, "", own);
  const { failed } = useToast();
  const { busy, taken, save } = useSaving(language, done, own);
  const checked = checkPush(draft);
  const wrong = tried && !checked.ok ? checked.problems : new Map<string, never>();
  const send = async (form: HTMLFormElement) => {
    setTried(true);
    if (!checked.ok) {
      focusFirst(form);
      return;
    }
    const payload = checked.body;
    pressed();
    const answer = await look.send({ method: "POST", path: GROUP_PUSH_PREVIEW_API, payload });
    if (answer === null) {
      focusFirst(form);
      return;
    }
    const preview = readPreview(answer.body);
    if (preview === undefined) {
      failed();
      return;
    }
    if (preview.reach === 0) {
      own({ code: "group_push_nobody" });
      focusFirst(form);
      return;
    }
    ask({
      title: t("console.push.confirm.title"),
      body: reachText(preview, whereText(draft, language, places), language),
      confirmLabel: t("console.push.send"),
      run: () => save([{ method: "POST", path: GROUP_PUSH_API, payload }]),
    });
  };
  return {
    draft,
    problem: (field: string): string | undefined =>
      wrong
        .get(field)
        ?.map((key) => t(key))
        .join(" "),
    refused: refused ?? undefined,
    busy: busy || look.busy,
    unsaved: !taken && !isBlankPush(draft),
    dialog,
    change: (part: Partial<PushDraft>) => {
      setDraft({ ...draft, ...part });
      forget();
    },
    send,
  };
}

type Push = ReturnType<typeof usePush>;

/** Everyone in one event, by its join code, or the players who said yes to offers, in a city and by what they like. */
function Audience({
  language,
  push: { draft, problem, refused, busy, change },
  lists,
}: Speaks & Readonly<{ push: Push; lists: Lists }>) {
  const t = translatorFor(language);
  const { kind, joinCode, cityId, interests } = draft;
  return (
    <>
      <Segments
        legend={t("console.push.audience")}
        options={[
          { value: "event", label: t("hq.push.everyone") },
          { value: "promo", label: t("hq.push.optedIn") },
        ]}
        value={kind}
        disabled={busy}
        change={(chosen) => change({ kind: chosen })}
      />
      {kind === "event" ? (
        <Field
          label={t("console.push.joinCode")}
          info={infoTip(t, "console.push.audience.event.info")}
          error={problem("joinCode") ?? refused}
        >
          <Input
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={12}
            value={joinCode}
            readOnly={busy}
            onChange={(typed) => change({ joinCode: typed.target.value })}
          />
        </Field>
      ) : (
        <>
          <Answer language={language} read={lists.cities} shape="form">
            {(cities) => (
              <Field
                label={t("console.push.city")}
                info={infoTip(t, "console.push.audience.promo.info")}
                error={refused}
              >
                <Select
                  value={cityId}
                  disabled={busy}
                  onChange={(chosen) => change({ cityId: chosen.target.value })}
                >
                  <option value="">{t("console.push.city.any")}</option>
                  {cityChoices(cities, cityId === "" ? null : cityId).map((city) => (
                    <option key={city.id} value={city.id}>
                      {cityName(city, language)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </Answer>
          <Answer language={language} read={lists.interests} shape="form">
            {(known) => (
              <Chips
                legend={t("console.push.interests")}
                options={interestChoices(known, interests).map((interest) => ({
                  value: interest.id,
                  label: interestName(interest, language),
                }))}
                chosen={interests}
                most={GROUP_PUSH_INTERESTS_MAX}
                disabled={busy}
                change={(id, on) =>
                  change({
                    interests: on ? [...interests, id] : interests.filter((one) => one !== id),
                  })
                }
              />
            )}
          </Answer>
        </>
      )}
    </>
  );
}

/** What it says, in both languages; the saved text is one press away while nothing is written yet. */
function Words({
  language,
  push: { draft, problem, busy, change },
  saved,
}: Speaks & Readonly<{ push: Push; saved: SavedPush | undefined }>) {
  const box = useRef<HTMLDivElement>(null);
  const { titleAr, titleEn, bodyAr, bodyEn } = draft;
  const blank = [titleAr, titleEn, bodyAr, bodyEn].every((text) => text.trim() === "");
  return (
    <div ref={box} className={styles.fields}>
      {saved === undefined || !blank ? null : (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => {
            change(saved);
            // The button is gone now: the first text it wrote takes the focus.
            box.current?.querySelector("input")?.focus();
          }}
        >
          {translatorFor(language)("hq.push.useSaved")}
        </Button>
      )}
      <PushText language={language} value={draft} problem={problem} busy={busy} change={change} />
    </div>
  );
}

/**
 * A push to a group (T-706b, FR-1777): to whom and which words. Pressing Send counts the people first and asks once, with
 * their number, because a push cannot be called back. An offer cannot be sent while the cities or the interests are not
 * there to choose from: it would go to every city.
 */
export function PushDrawer({
  language,
  lists,
  places,
  saved,
  close,
  done,
}: Speaks &
  Readonly<{
    lists: Lists;
    places: Places;
    saved: SavedPush | undefined;
    close: () => void;
    done: () => void;
  }>) {
  const t = translatorFor(language);
  const push = usePush(language, places, done);
  const ready = [lists.cities, lists.interests].every(({ state }) => state.kind === "ready");
  const held = push.draft.kind === "promo" && !ready;
  return (
    <>
      <FormDrawer
        language={language}
        title={t("hq.push.new")}
        action={held ? undefined : t("console.push.send")}
        busy={push.busy}
        unsaved={push.unsaved}
        close={close}
        send={(form) => void (held ? undefined : push.send(form))}
      >
        <Audience language={language} push={push} lists={lists} />
        <Words language={language} push={push} saved={saved} />
      </FormDrawer>
      {push.dialog}
    </>
  );
}
