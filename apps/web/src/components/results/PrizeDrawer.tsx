"use client";

import { formatNumber, type Language } from "@questify/shared";
import { Segments } from "#src/components/event/Choices.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { Ranks } from "#src/components/results/Ranks.tsx";
import { ThingTexts } from "#src/components/results/ThingTexts.tsx";
import { DeskPlace, sendDeskPlace, type Desk } from "#src/components/results/WithDesk.tsx";
import { useRankName } from "#src/components/results/use-rank-name.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  LAST_RANK,
  asksPrizeDesk,
  isEmptyThing,
  prizeBody,
  prizeProblems,
  prizeTyped,
  ranksProblem,
  refusedPrize,
  type PrizeField,
  type PrizeTyped,
} from "#src/lib/prize-form.ts";
import { named, type Prize } from "#src/lib/prizes.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

const KINDS = ["item", "experience"] as const;

/** The form of a prize as it is typed, and what is wrong with it in words. */
function usePrizeForm(
  language: Language,
  about: Readonly<{
    prize: Prize | null;
    others: readonly Prize[];
    locked: boolean;
    desk: Desk | undefined;
  }>,
) {
  const t = useTranslator(language);
  const { prize, others, locked, desk } = about;
  const asksDesk = (typed: PrizeTyped) => asksPrizeDesk(typed, prize !== null, desk?.set ?? true);
  const form = useTyped<PrizeTyped, PrizeField>(
    () => prizeTyped(prize, others),
    (typed) => prizeProblems(typed, { others, locked, asksDesk: asksDesk(typed) }),
  );
  const { typed, shows, refusal } = form;
  const words = (field: PrizeField): string => {
    switch (field) {
      case "ranks":
        return ranksProblem(typed, others) === "taken"
          ? t("office.ranksTaken")
          : t("office.ranksWrong", { max: formatNumber(LAST_RANK, language) });
      case "name":
        return t("rewards.invalid.name");
      case "desk":
        return t("office.deskPlaceMissing");
    }
  };
  return {
    ...form,
    asksDesk: asksDesk(typed),
    problem: (field: PrizeField): string | undefined =>
      refusal(field) ?? (shows(field, isEmptyThing(typed, field)) ? words(field) : undefined),
  };
}

/**
 * A prize for one or several places of the ranking (FR-519). Its kind is chosen once; once the event has started only its
 * words can still change. The first item asks for the prize desk's place in the same form.
 */
export function PrizeDrawer({
  language,
  api,
  prize,
  prizes,
  locked,
  desk,
  menu,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** Null for a new one. */
  prize: Prize | null;
  prizes: readonly Prize[];
  /** The event has started. */
  locked: boolean;
  /** For a new one: what the form has to know about the prize desk. */
  desk?: Desk;
  menu: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const rankName = useRankName(language);
  const others = prizes.filter(({ id }) => id !== prize?.id);
  const form = usePrizeForm(language, { prize, others, locked, desk });
  const { typed, set, problem, leave, asksDesk } = form;
  const { busy, taken, save } = useSteps(language, api, done, (body) => {
    const field = refusedPrize(body);
    if (field === null) {
      return undefined;
    }
    form.refuse(field, describeProblem(body, language, t).text);
    return null;
  });
  const steps = async (send: SendStep): Promise<string | null> => {
    if (!(await sendDeskPlace(send, asksDesk, typed))) {
      return null;
    }
    const payload = prizeBody(typed, { saved: prize !== null, locked });
    const answer = await send(
      prize === null
        ? { method: "POST", path: "/rank-prizes", payload }
        : { method: "PATCH", path: `/rank-prizes/${prize.id}`, payload },
    );
    return answer === null ? null : t(prize === null ? "office.prizeAdded" : "studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const part = { language, typed, busy, set };
  return (
    <FormDrawer
      language={language}
      title={prize === null ? t("office.newPrize") : named(prize.name, language)}
      state={prize === null ? undefined : <Badge>{rankName(prize)}</Badge>}
      menu={menu}
      {...(desk === undefined ? {} : { needs: desk.needs })}
      action={t(prize === null ? "studio.empty.rankPrizes.action" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      {locked ? null : <Ranks {...part} error={problem("ranks")} leave={leave("ranks")} />}
      {prize === null ? (
        <Segments
          legend={t("prizes.kind")}
          options={KINDS.map((value) => ({ value, label: t(`office.kind.${value}`) }))}
          value={typed.kind}
          disabled={busy}
          change={(kind) => set({ kind })}
        />
      ) : null}
      <ThingTexts {...part} error={problem("name")} leave={leave("name")} />
      <DeskPlace {...part} asked={asksDesk} error={problem("desk")} leave={leave("desk")} />
    </FormDrawer>
  );
}
