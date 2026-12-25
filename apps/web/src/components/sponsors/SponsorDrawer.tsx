"use client";

import {
  SPONSOR_LIMITS,
  SPONSOR_TIERS,
  sponsorTotalsSchema,
  tierKey,
  type Language,
  type SponsorTier,
  type TeamSponsor,
} from "@questify/shared";
import { useState } from "react";
import { useCountText } from "#src/components/analytics/use-count-words.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { ImageField } from "#src/components/ImageField.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { Presents } from "#src/components/sponsors/Presents.tsx";
import { SponsorMark } from "#src/components/sponsors/SponsorMark.tsx";
import { SponsorPhone } from "#src/components/sponsors/SponsorPhone.tsx";
import styles from "#src/components/sponsors/sponsors.module.css";
import { useSponsorForm, type SponsorForm } from "#src/components/sponsors/use-sponsor-form.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { FIGURES_EVERY_MS } from "#src/lib/analytics-reads.ts";
import { nameMissing } from "#src/lib/sponsor-form.ts";
import { sponsorName, type TagChoices } from "#src/lib/sponsors.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Facts } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

const readTotals = (body: unknown) => sponsorTotalsSchema.safeParse(body).data;

/** What the event has brought this sponsor by now, in one line that keeps its place while it is read. */
function Reach({ language, api, id }: Readonly<{ language: Language; api: string; id: string }>) {
  const t = useTranslator(language);
  const count = useCountText(language);
  const { state } = useConsoleRead(`${api}/analytics/sponsors/${id}`, readTotals, FIGURES_EVERY_MS);
  if (state.kind === "failed") {
    return null;
  }
  const totals = state.kind === "ready" ? state.value : undefined;
  return (
    <div className={styles.reach}>
      {totals === undefined ? null : (
        <Facts
          facts={[
            `${t("analytics.sponsor.visits")}: ${count(totals.visits)}`,
            `${t("analytics.sponsor.completions")}: ${count(totals.completions)}`,
            `${t("analytics.sponsor.redemptions")}: ${count(totals.redemptions)}`,
          ]}
        />
      )}
    </div>
  );
}

/** Who they are, what they present, where they stand and which tier they are in. */
function SponsorFields({
  language,
  form,
  choices,
  sponsors,
  busy,
}: Readonly<{
  language: Language;
  form: SponsorForm;
  choices: TagChoices;
  sponsors: readonly TeamSponsor[];
  busy: boolean;
}>) {
  const t = useTranslator(language);
  const { typed, set, problem, checked } = form;
  const name = language === "ar" ? typed.nameAr || typed.nameEn : typed.nameEn || typed.nameAr;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("sponsors.page.nameAr"), en: t("sponsors.page.nameEn") }}
        texts={{ ar: typed.nameAr, en: typed.nameEn }}
        error={problem("name", nameMissing(typed))}
        limit={SPONSOR_LIMITS.name}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
        leave={checked.leave("name")}
      />
      <ImageField
        language={language}
        purpose="logo"
        label={t("image.logo")}
        value={typed.logo}
        shown={<SponsorMark name={name} logo={typed.logo} size="large" />}
        error={problem("logo")}
        disabled={busy}
        onChange={(logo) => set({ logo })}
      />
      <Presents language={language} form={form} choices={choices} sponsors={sponsors} busy={busy} />
      <Segments
        legend={t("sponsors.page.tier")}
        options={SPONSOR_TIERS.map((tier) => ({ value: tier, label: t(tierKey(tier)) }))}
        value={typed.tier}
        error={problem("tier")}
        disabled={busy}
        change={(tier) => set({ tier })}
      />
      <Field label={t("sponsors.page.booth")} error={problem("booth")}>
        <Input
          dir="auto"
          autoComplete="off"
          maxLength={SPONSOR_LIMITS.booth}
          value={typed.booth}
          disabled={busy}
          onChange={({ target }) => set({ booth: target.value })}
        />
      </Field>
      <ImageField
        language={language}
        purpose="banner"
        label={t("image.banner")}
        value={typed.banner}
        error={problem("banner")}
        disabled={busy}
        onChange={(banner) => set({ banner })}
      />
    </>
  );
}

/**
 * One sponsor, new or saved (OD-37): one Save for everything about it, with the sponsor's own page in the app beside it on
 * the live phone, changing as it is typed.
 */
export function SponsorDrawer({
  sponsor,
  tier,
  sponsors,
  choices,
  menu,
  close,
  done,
  ...place
}: Place &
  Readonly<{
    /** Null for a new one. */
    sponsor: TeamSponsor | null;
    /** The tier a new one starts in. */
    tier: SponsorTier;
    sponsors: readonly TeamSponsor[];
    choices: TagChoices;
    menu: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const { stage } = useStage();
  const form = useSponsorForm(language, sponsor, tier);
  const { busy, taken, save } = useSteps(language, api, done, form.refuse);
  // The phone knows a new sponsor by an id of its own until the server gives it one.
  const [phoneId] = useState(() => sponsor?.id ?? crypto.randomUUID());
  const phone = usePhoneBeside(
    language,
    <SponsorPhone {...place} sponsorId={phoneId} typed={form.typed} />,
  );
  const steps = async (step: SendStep) =>
    (await form.send(step)) ? t("studio.toast.saved") : null;
  const send = async (sheet: HTMLFormElement) => {
    form.checked.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const action =
    stage === "live"
      ? "studio.save.forPlayers"
      : sponsor === null
        ? "studio.empty.sponsors.action"
        : "studio.save.save";
  return (
    <FormDrawer
      language={language}
      title={sponsor === null ? t("studio.empty.sponsors.action") : sponsorName(sponsor, language)}
      menu={menu}
      before={
        sponsor === null || stage === "before" ? undefined : (
          <Reach language={language} api={api} id={sponsor.id} />
        )
      }
      action={t(action)}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <SponsorFields
        language={language}
        form={form}
        choices={choices}
        sponsors={sponsors}
        busy={busy}
      />
      {phone.sheet}
    </FormDrawer>
  );
}
