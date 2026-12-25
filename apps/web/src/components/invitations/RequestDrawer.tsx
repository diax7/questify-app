"use client";

import {
  formatNumber,
  INVITATION_HISTORIES,
  INVITATION_MAX_INTERESTS,
  INVITATION_MAX_SIZE,
  INVITATION_MIN_SIZE,
  type City,
  type Interest,
  type InvitationHistory,
  type Language,
} from "@questify/shared";
import { Chips } from "#src/components/event/Choices.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { cityName } from "#src/lib/cities.ts";
import { interestName, toggleInterest } from "#src/lib/interests.ts";
import {
  CAMPAIGNS,
  NEW_REQUEST,
  requestBody,
  requestProblems,
  requestRefusalText,
  type RequestField,
  type RequestTyped,
} from "#src/lib/invitations.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";

export type Known = Readonly<{ cities: readonly City[]; interests: readonly Interest[] }>;

type Form = ReturnType<typeof useTyped<RequestTyped, RequestField>>;

/** Whom to invite: everything may stay open, and what is chosen applies together. */
function Whom({
  language,
  known,
  form: { typed, set },
  busy,
}: Readonly<{ language: Language; known: Known; form: Form; busy: boolean }>) {
  const t = useTranslator(language);
  return (
    <>
      <Field label={t("invCampaign.field.city")}>
        <Select
          value={typed.cityId}
          disabled={busy}
          onChange={({ target }) => set({ cityId: target.value })}
        >
          <option value="">{t("invCampaign.city.any")}</option>
          {known.cities.map((city) => (
            <option key={city.id} value={city.id}>
              {cityName(city, language)}
            </option>
          ))}
        </Select>
      </Field>
      <Chips
        legend={t("invCampaign.field.interests")}
        options={known.interests.map((one) => ({
          value: one.id,
          label: interestName(one, language),
        }))}
        chosen={typed.interests}
        most={INVITATION_MAX_INTERESTS}
        disabled={busy}
        change={(id) => set({ interests: toggleInterest(typed.interests, id) })}
      />
      <Field label={t("invCampaign.field.history")}>
        <Select
          value={typed.history}
          disabled={busy}
          onChange={({ target }) => set({ history: target.value as InvitationHistory })}
        >
          {INVITATION_HISTORIES.map((history) => (
            <option key={history} value={history}>
              {t(`invCampaign.history.${history}`)}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}

/**
 * The owner asks for invitations (FR-738): whom, how many, and not before when, in Riyadh time. What it costs is agreed
 * with a person at Questify before anything goes out.
 */
export function RequestDrawer({
  language,
  api,
  known,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  known: Known;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useTyped<RequestTyped, RequestField>(() => NEW_REQUEST, requestProblems);
  const { typed, set, shows, leave } = form;
  const { busy, taken, save } = useSteps(language, api, done, (body) =>
    requestRefusalText(body, t),
  );
  const steps = async (send: SendStep) => {
    const answer = await send({ method: "POST", path: CAMPAIGNS, payload: requestBody(typed) });
    return answer === null ? null : t("invCampaign.requested");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const between = {
    min: formatNumber(INVITATION_MIN_SIZE, language),
    max: formatNumber(INVITATION_MAX_SIZE, language),
  };
  return (
    <FormDrawer
      language={language}
      title={t("studio.empty.invitations.action")}
      action={t("invCampaign.submit")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field
        label={t("invCampaign.field.size")}
        error={shows("size", Number.isNaN(typed.size)) ? t("office.between", between) : undefined}
      >
        <NumberBox
          value={typed.size}
          disabled={busy}
          onBlur={leave("size")}
          change={(size) => set({ size })}
        />
      </Field>
      <Whom language={language} known={known} form={form} busy={busy} />
      <Field
        label={t("invCampaign.field.sendAfter")}
        info={infoTip(t, "invCampaign.sendAfter.hint")}
        error={shows("sendAfter") ? t("invCampaign.invalid.sendAfter") : undefined}
      >
        <DateTimeInput
          language={language}
          value={typed.sendAfter}
          disabled={busy}
          onBlur={leave("sendAfter")}
          onChange={({ target }) => set({ sendAfter: target.value })}
        />
      </Field>
      <Fixed label={t("office.price")}>{t("office.priceFirst")}</Fixed>
    </FormDrawer>
  );
}
