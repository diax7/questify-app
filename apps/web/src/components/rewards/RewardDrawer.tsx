"use client";

import { formatNumber, type Language, type PreviewTeam } from "@questify/shared";
import { useEffect, useMemo } from "react";
import { HeldNotice } from "#src/components/HeldNotice.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import { RewardFields } from "#src/components/rewards/RewardFields.tsx";
import { useRewardForm, type RewardForm } from "#src/components/rewards/use-reward-form.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { codesAdded, codesOf, draftOf, madeRewardId } from "#src/lib/reward-form.ts";
import { withReward, type OnPhone } from "#src/lib/reward-phone.ts";
import {
  createRewardBody,
  editRewardBody,
  rewardNameIn,
  type RewardView,
} from "#src/lib/rewards.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** The players' shop on the live phone, with the reward as it is typed. The event is read when the phone is first shown. */
function ShopPhone({ about, ...place }: Place & Readonly<{ about: OnPhone }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event: PreviewTeam | undefined = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(
    () => (event === undefined ? undefined : withReward(event, about)),
    [event, about],
  );
  const phone = usePhone({ ...place, team });
  const { open, setStanding } = phone;
  useEffect(() => {
    // Halfway through the event a player has points to spend.
    setStanding("halfway");
    open({ screen: "rewards" });
  }, [open, setStanding]);
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}

/** The reward of the form as the phone shows it, the same object until something in it changes. */
function useOnPhone(language: Language, reward: RewardView | null, form: RewardForm): OnPhone {
  const t = useTranslator(language);
  const { typed, unitsOut, zone, made } = form;
  const nameless = t("office.newReward");
  const id = reward?.id ?? made?.id ?? null;
  const stockLeft = reward?.stockLeft ?? null;
  return useMemo(
    () => ({
      id,
      draft: draftOf(typed),
      unitsOut,
      stockLeft,
      name: { ar: nameless, en: nameless },
      zone,
    }),
    [id, typed, unitsOut, stockLeft, nameless, zone],
  );
}

/** The prize desk's place, when this form asks for it: the server refuses the first item without one. */
async function sendDesk(send: SendStep, { asksDesk, typed }: RewardForm): Promise<boolean> {
  if (!asksDesk) {
    return true;
  }
  const payload = { desk: { location: { ar: typed.deskAr, en: typed.deskEn } } };
  return (await send({ method: "PUT", path: "/shop", payload })) !== null;
}

/** A new reward, and its id. It is kept as made from here on, so Save never makes it twice. */
async function sendNew(send: SendStep, { typed, setMade }: RewardForm): Promise<string | null> {
  const payload = createRewardBody(draftOf(typed));
  const answer = await send({ method: "POST", path: "/rewards", payload });
  const id = answer === null ? null : madeRewardId(answer.body);
  if (id !== null) {
    setMade({ id, typed: { ...typed, codes: "" } });
  }
  return id;
}

/** What changed in a reward that is saved already; nothing is sent when nothing did. */
async function sendEdit(
  send: SendStep,
  { typed, before }: RewardForm,
  id: string,
): Promise<string | null> {
  const payload = editRewardBody(draftOf(typed), draftOf(before));
  if (Object.keys(payload).length === 0) {
    return id;
  }
  return (await send({ method: "PATCH", path: `/rewards/${id}`, payload })) === null ? null : id;
}

const codesIn = (typed: RewardForm["typed"]): readonly string[] => {
  const read = codesOf(typed);
  return "codes" in read ? read.codes : [];
};

/**
 * Saves the form in the order the server needs it: the desk's place, the reward, its codes. Answers with what to say, or
 * null after a refusal; what was saved before it stays saved.
 */
function useSaving(language: Language, reward: RewardView | null, form: RewardForm) {
  const t = useTranslator(language);
  const codesText = (body: unknown): string => {
    const { added, duplicates } = codesAdded(body);
    return t("rewards.codes.added", {
      added: formatNumber(added, language),
      duplicates: formatNumber(duplicates, language),
    });
  };
  const sendReward = (send: SendStep): Promise<string | null> => {
    const id = reward?.id ?? form.made?.id;
    return id === undefined ? sendNew(send, form) : sendEdit(send, form, id);
  };
  const sendCodes = async (send: SendStep, id: string): Promise<string | null> => {
    const codes = codesIn(form.typed);
    if (codes.length === 0) {
      return t(reward === null ? "office.rewardAdded" : "studio.toast.saved");
    }
    const path = `/rewards/${id}/codes`;
    const answer = await send({ method: "POST", path, payload: { codes } });
    return answer === null ? null : codesText(answer.body);
  };
  return async (send: SendStep): Promise<string | null> => {
    const id = (await sendDesk(send, form)) ? await sendReward(send) : null;
    return id === null ? null : sendCodes(send, id);
  };
}

/**
 * One reward, new or saved, with the players' shop beside it (FR-504): a picture, a name, a price and a number are
 * enough. The first item asks for the prize desk's place in the same form (FR-1716).
 */
export function RewardDrawer({
  reward,
  deskSet,
  menu = [],
  close,
  done,
  ...place
}: Place &
  Readonly<{
    /** Null for a new one. */
    reward: RewardView | null;
    /** The prize desk has a place already. */
    deskSet: boolean;
    menu?: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>) {
  const { language } = place;
  const t = useTranslator(language);
  const form = useRewardForm(language, reward, deskSet);
  const steps = useSaving(language, reward, form);
  const { busy, taken, save } = useSteps(language, eventApi(place), done, form.refuse);
  const phone = usePhoneBeside(
    language,
    <ShopPhone {...place} about={useOnPhone(language, reward, form)} />,
  );
  const send = async (sheet: HTMLFormElement) => {
    form.checked.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={reward === null ? t("office.newReward") : rewardNameIn(reward, language)}
      state={reward === null ? undefined : <Badge>{t(`office.kind.${reward.kind}`)}</Badge>}
      menu={menu}
      before={
        reward === null ? undefined : (
          <HeldNotice language={language} kind="reward" targetId={reward.id} />
        )
      }
      action={t(reward === null ? "rewards.add" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <RewardFields language={language} form={form} busy={busy} />
      {phone.sheet}
    </FormDrawer>
  );
}
