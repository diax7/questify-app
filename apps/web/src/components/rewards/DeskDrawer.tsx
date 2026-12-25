"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { Fold } from "#src/components/event/Fold.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/rewards/rewards.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readMapPlace } from "#src/lib/map-place.ts";
import { eventWindows } from "#src/lib/reward-shelf.ts";
import {
  DESK_PLACE_LIMIT,
  DESK_WINDOWS,
  HANDOVER_CONFIRM,
  deskDraftOf,
  deskEndsBeforeClose,
  deskProblem,
  deskRequest,
  nextWindow,
  type DeskDraft,
  type HandoverConfirm,
  type ShopSettings,
  type WindowDraft,
} from "#src/lib/rewards.ts";
import { Button } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Checkbox, Field, FieldGroup, Input, Radio } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { infoTip } from "#src/ui/info.tsx";

const CONFIRMS = {
  collect_first: { word: "office.deskAppFirst", info: "rewards.desk.confirm.collectFirst" },
  desk_offer: { word: "office.deskDeskFirst", info: "rewards.desk.confirm.deskOffer" },
} as const satisfies Record<HandoverConfirm, unknown>;

/** The hours a desk without any starts from: the event's own, or one empty time while the event is not read yet. */
function useFirstWindows(): () => readonly WindowDraft[] {
  const zone = useEventZone();
  const facts = useEventInfo()?.facts ?? null;
  return () => (facts === null ? [nextWindow([])] : eventWindows(facts, zone));
}

/** The desk as it is typed, and what is wrong with it. */
function useDeskForm(shop: ShopSettings) {
  const zone = useEventZone();
  const firstWindows = useFirstWindows();
  const [start] = useState(() => deskDraftOf(shop, zone));
  const [draft, setDraft] = useState(start);
  const [link, setLink] = useState("");
  const [left, setLeft] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (change: Partial<DeskDraft>) => setDraft((now) => ({ ...now, ...change }));
  const lost = link.trim() !== "" && readMapPlace(link) === null;
  const wrong = deskProblem(draft);
  return {
    draft,
    link,
    set,
    dirty: link !== "" || JSON.stringify(draft) !== JSON.stringify(start),
    right: wrong === undefined && !lost,
    lost: lost && (left || sent),
    problem: sent ? wrong : undefined,
    send: () => setSent(true),
    leaveLink: () => setLeft(true),
    typeLink: (text: string) => {
      setLink(text);
      set(readMapPlace(text) ?? {});
    },
    setHours: (hoursOn: boolean) =>
      set({
        hoursOn,
        windows: hoursOn && draft.windows.length === 0 ? firstWindows() : draft.windows,
      }),
    setWindow: (index: number, change: Partial<WindowDraft>) =>
      set({
        windows: draft.windows.map((one, at) => (at === index ? { ...one, ...change } : one)),
      }),
  };
}

type Part = Readonly<{
  language: Language;
  form: ReturnType<typeof useDeskForm>;
  busy: boolean;
}>;

/** One time the desk is open, from when until when. */
function OpenTime({ language, form, busy, at }: Part & Readonly<{ at: number }>) {
  const t = useTranslator(language);
  const window = form.draft.windows[at];
  if (window === undefined) {
    return null;
  }
  const wrong = form.problem === "deskHours";
  return (
    <fieldset className={styles.window} aria-label={t("office.window", { n: String(at + 1) })}>
      <FieldGroup layout="columns">
        <Field label={t("rewards.desk.opens")}>
          <DateTimeInput
            language={language}
            value={window.opensAt}
            disabled={busy}
            {...(wrong ? { "aria-invalid": true } : {})}
            onChange={({ target }) => form.setWindow(at, { opensAt: target.value })}
          />
        </Field>
        <Field label={t("rewards.desk.closes")}>
          <DateTimeInput
            language={language}
            value={window.closesAt}
            disabled={busy}
            {...(wrong ? { "aria-invalid": true } : {})}
            onChange={({ target }) => form.setWindow(at, { closesAt: target.value })}
          />
        </Field>
      </FieldGroup>
      <IconButton
        icon="trash"
        label={t("rewards.desk.removeWindow")}
        disabled={busy}
        onClick={() => form.set({ windows: form.draft.windows.filter((_, index) => index !== at) })}
      />
    </fieldset>
  );
}

/** Whether the desk keeps hours, and which. */
function Hours(part: Part) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const { hoursOn, windows } = form.draft;
  return (
    <FieldGroup>
      <Checkbox
        label={t("rewards.desk.hoursOn")}
        info={infoTip(t, "rewards.desk.hoursHint")}
        checked={hoursOn}
        disabled={busy}
        onChange={({ target }) => form.setHours(target.checked)}
      />
      {hoursOn ? windows.map((_, at) => <OpenTime key={at} {...part} at={at} />) : null}
      {hoursOn && form.problem === "deskHours" ? (
        <Notice tone="danger" role="alert">
          {t("rewards.invalid.deskHours")}
        </Notice>
      ) : null}
      {hoursOn && windows.length < DESK_WINDOWS ? (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => form.set({ windows: [...windows, nextWindow(windows)] })}
        >
          <Icon name="plus" />
          {t("rewards.desk.addWindow")}
        </Button>
      ) : null}
    </FieldGroup>
  );
}

/** The desk on the map: a link to it, or its two numbers. */
function Pin({ language, form, busy }: Part) {
  const t = useTranslator(language);
  const { draft, link, lost, problem, set, typeLink, leaveLink } = form;
  return (
    <>
      <Field
        label={t("studio.details.mapLink")}
        error={lost ? t("studio.details.noPlace") : undefined}
      >
        <Input
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
          placeholder="24.7136, 46.6753"
          value={link}
          disabled={busy}
          onBlur={(blur) => {
            if (movedOn(blur)) {
              leaveLink();
            }
          }}
          onChange={({ target }) => typeLink(target.value)}
        />
      </Field>
      <FieldGroup layout="columns">
        {(["lat", "lng"] as const).map((axis) => (
          <Field
            key={axis}
            label={t(`events.venuePin.${axis}`)}
            error={
              problem === "deskPin" && axis === "lat" ? t("rewards.invalid.deskPin") : undefined
            }
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              dir="ltr"
              value={draft[axis]}
              disabled={busy}
              onChange={({ target }) => set({ [axis]: target.value })}
            />
          </Field>
        ))}
      </FieldGroup>
    </>
  );
}

/** Who begins a hand-over: the player in the app, or the person at the desk (ADR-137). */
function Confirms({ language, form: { draft, set }, busy }: Part) {
  const t = useTranslator(language);
  return (
    <FieldGroup legend={t("rewards.desk.confirm")} layout="choices" disabled={busy}>
      {HANDOVER_CONFIRM.map((confirm) => (
        <Radio
          key={confirm}
          name="handover-confirm"
          label={t(CONFIRMS[confirm].word)}
          info={infoTip(t, CONFIRMS[confirm].info)}
          checked={draft.confirm === confirm}
          onChange={() => set({ confirm })}
        />
      ))}
    </FieldGroup>
  );
}

/** The event's one prize desk (FR-1716, ADR-150): its place, its hours and how a hand-over begins. */
export function DeskDrawer({
  language,
  api,
  shop,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  shop: ShopSettings;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useDeskForm(shop);
  const { busy, taken, decide } = useDecision(language, api, done);
  const { draft, set } = form;
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    const asked = { method: "PUT", path: "/shop", payload: deskRequest(draft) } as const;
    if (!form.right || !(await decide(asked, t("studio.toast.saved")))) {
      focusFirst(sheet);
    }
  };
  const part = { language, form, busy };
  return (
    <FormDrawer
      language={language}
      title={t("rewards.desk.title")}
      before={
        deskEndsBeforeClose(shop) ? (
          <Notice tone="warning">{t("rewards.deskEndsEarly")}</Notice>
        ) : undefined
      }
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <TwoLanguages
        language={language}
        labels={{ ar: t("rewards.desk.locationAr"), en: t("rewards.desk.locationEn") }}
        texts={{ ar: draft.locationAr, en: draft.locationEn }}
        limit={DESK_PLACE_LIMIT}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { locationAr: text } : { locationEn: text })}
      />
      <Hours {...part} />
      <Confirms {...part} />
      <Fold title={t("quests.place.title")} open={shop.desk.pin !== null}>
        <Pin {...part} />
      </Fold>
    </FormDrawer>
  );
}
