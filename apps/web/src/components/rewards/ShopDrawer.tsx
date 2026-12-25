"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { dateTime } from "#src/lib/clock.ts";
import { countHeldPrizes } from "#src/lib/held-prizes.ts";
import { numberTyped } from "#src/lib/reward-form.ts";
import { closingAt, pickupChoices, pickupText } from "#src/lib/reward-shelf.ts";
import {
  daysFieldInvalid,
  daysRule,
  shopDraftProblem,
  shopRequest,
  turnsReservationOff,
  type DaysRule,
  type ShopSettings,
} from "#src/lib/rewards.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Checkbox, Field, FieldGroup, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { infoTip } from "#src/ui/info.tsx";

/** Why the ranking choice cannot change here (FR-1847): the owner's alone, and only before the event is live. */
type RankLock = "locked" | "ownerOnly" | undefined;

function useRankLock(): RankLock {
  const info = useEventInfo();
  const status = info?.facts?.statusNow;
  if (info?.owner !== true) {
    return "ownerOnly";
  }
  return status === "draft" || status === "scheduled" ? undefined : "locked";
}

const isOver = (status: string | undefined): boolean => status === "ended" || status === "archived";

/**
 * What was typed over the settings as they are now, and what is wrong with it. A field nobody touched follows what is
 * saved, so a co-editor's change is shown, and never undone by this form (ADR-336).
 */
function useShopForm(shop: ShopSettings) {
  const over = isOver(useEventInfo()?.facts?.statusNow);
  const [changes, setChanges] = useState<Partial<ShopSettings>>({});
  // Each language is a field of its own: the one nobody writes here is sent as it was last read, not as it was opened.
  const [rules, setRules] = useState<Partial<ShopSettings["rules"]>>({});
  const [daysTyped, setDays] = useState<string | null>(null);
  const checked = useChecked<"days">();
  const rule = daysRule(shop, over);
  // Once the shop has closed, the days it had stand here, not those somebody was still typing.
  const days = rule === "frozen" || daysTyped === null ? String(shop.daysAfter) : daysTyped;
  const typed = {
    ...shop,
    ...changes,
    rules: { ...shop.rules, ...rules },
    daysAfter: numberTyped(days),
  };
  const problem = shopDraftProblem(typed, shop, rule);
  const payload = shopRequest(typed, shop);
  return {
    typed,
    days,
    setDays,
    rule,
    checked,
    payload,
    dirty: Object.keys(payload).length > 0,
    problem: daysFieldInvalid(problem) && checked.says("days", days === "") ? problem : undefined,
    right: problem === undefined,
    set: (change: Partial<ShopSettings>) => setChanges((now) => ({ ...now, ...change })),
    write: (lang: Language, text: string) => setRules((now) => ({ ...now, [lang]: text })),
  };
}

type Part = Readonly<{
  language: Language;
  form: ReturnType<typeof useShopForm>;
  busy: boolean;
}>;

const DAYS_INFO = {
  onlyLonger: "rewards.daysAfter.afterEnd",
  frozen: "rewards.daysAfter.closed",
} as const satisfies Partial<Record<DaysRule, string>>;

/** When the shop closes with this many days: the server's own moment while the days are the saved ones. */
function useClosingDay(shop: ShopSettings, daysAfter: number): Date | null {
  const endsAt = useEventInfo()?.facts?.endsAt;
  if (daysAfter === shop.daysAfter && shop.closesAt !== null) {
    return new Date(shop.closesAt);
  }
  return endsAt === undefined ? null : closingAt(endsAt, daysAfter);
}

/** How long the shop stays open after the event, with the moment that makes it close. */
function Closing({ language, form, busy, shop }: Part & Readonly<{ shop: ShopSettings }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const { rule, days, setDays, checked, problem, typed } = form;
  const at = useClosingDay(shop, typed.daysAfter);
  const word = shop.state === "closed" ? "office.shopClosed" : "office.shopCloses";
  return (
    <Field
      label={t("office.openAfter")}
      info={rule === "free" ? undefined : infoTip(t, DAYS_INFO[rule])}
      help={at === null ? undefined : t(word, { date: dateTime(at, zone, language) })}
      error={problem === undefined ? undefined : t(`rewards.invalid.${problem}`)}
    >
      <Input
        inputMode="numeric"
        autoComplete="off"
        value={days}
        disabled={busy || rule === "frozen"}
        onBlur={checked.leave("days")}
        onChange={({ target }) => setDays(target.value)}
      />
    </Field>
  );
}

/** How long a reserved reward waits, and how long the shop outlives the event. */
function Times({ shop, ...part }: Part & Readonly<{ shop: ShopSettings }>) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  return (
    <FieldGroup layout="columns">
      <Field label={t("office.pickupTime")} info={infoTip(t, "office.pickupInfo")}>
        <Select
          value={form.typed.pickupMinutes}
          disabled={busy}
          onChange={({ target }) => form.set({ pickupMinutes: Number(target.value) })}
        >
          {pickupChoices(shop.pickupMinutes).map((minutes) => (
            <option key={minutes} value={minutes}>
              {pickupText(minutes, language)}
            </option>
          ))}
        </Select>
      </Field>
      <Closing {...part} shop={shop} />
    </FieldGroup>
  );
}

/** Whether rewards are reserved in the app, and whether what is spent lowers the ranking: the owner's, before the start. */
function Ways({ language, form: { typed, set }, busy }: Part) {
  const t = useTranslator(language);
  const lock = useRankLock();
  return (
    <FieldGroup>
      <Checkbox
        label={t("rewards.reservation")}
        info={infoTip(t, "rewards.reservation.hint")}
        checked={typed.reservation}
        disabled={busy}
        onChange={({ target }) => set({ reservation: target.checked })}
      />
      <Checkbox
        label={
          <>
            {t("rewards.spendLowersRank")}
            {lock === "ownerOnly" ? <Badge>{t("studio.state.ownerOnly")}</Badge> : null}
          </>
        }
        info={
          <InfoTip label={t("common.info")}>
            {t("rewards.spendLowersRank.hint")}
            {lock === "locked" ? ` ${t("rewards.spendLowersRank.locked")}` : null}
          </InfoTip>
        }
        checked={typed.spendLowersRank}
        disabled={busy || lock !== undefined}
        onChange={({ target }) => set({ spendLowersRank: target.checked })}
      />
    </FieldGroup>
  );
}

/**
 * Turning the reservation of prizes off (FR-1834) asks first and names the prizes players still hold: those reservations
 * stand. Everything else is saved straight away.
 */
function useReservationGate(language: Language, place: Place) {
  const t = useTranslator(language);
  const { ask, dialog } = useConfirmation(language);
  const pass = async (off: boolean, go: () => Promise<unknown>): Promise<void> => {
    if (!off) {
      await go();
      return;
    }
    const held = await countHeldPrizes(place.organizerId, place.eventId);
    ask({
      title: t("rewards.reservation.offTitle"),
      body:
        held === null || held === 0
          ? t("rewards.reservation.offBody")
          : t("rewards.reservation.offBodyHeld", { count: formatNumber(held, language) }),
      confirmLabel: t("rewards.reservation.offConfirm"),
      run: go,
    });
  };
  return { pass, dialog };
}

type Place = Readonly<{ organizerId: string; eventId: string }>;

/**
 * The shop itself (ADR-048, ADR-049, FR-515): how long a reserved reward waits, how long the shop outlives the event, its
 * rules, and the two ways of paying. After the end the days only grow, and once it has closed they are frozen (ADR-336).
 */
export function ShopDrawer({
  language,
  api,
  place,
  shop,
  reread,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  place: Place;
  shop: ShopSettings;
  /** Somebody else changed the closing day, or it has passed: the settings are read again. */
  reread: () => void;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useShopForm(shop);
  const { pass, dialog } = useReservationGate(language, place);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) => {
    if (errorCodeOf(body) === "shop_window_locked") {
      reread();
    }
    return undefined;
  });
  const { typed, payload, write } = form;
  const send = (sheet: HTMLFormElement) => {
    form.checked.send();
    if (!form.right) {
      focusFirst(sheet);
      return;
    }
    const asked = { method: "PUT", path: "/shop", payload } as const;
    void pass(turnsReservationOff(typed, shop), () => decide(asked, t("studio.toast.saved")));
  };
  const part = { language, form, busy };
  return (
    <FormDrawer
      language={language}
      title={t("rewards.shop")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={send}
    >
      <Times {...part} shop={shop} />
      <Ways {...part} />
      <TwoLanguages
        language={language}
        labels={{ ar: t("rewards.rulesAr"), en: t("rewards.rulesEn") }}
        texts={{ ar: typed.rules.ar ?? "", en: typed.rules.en ?? "" }}
        limit={2000}
        rows={5}
        disabled={busy}
        change={write}
      />
      {dialog}
    </FormDrawer>
  );
}
