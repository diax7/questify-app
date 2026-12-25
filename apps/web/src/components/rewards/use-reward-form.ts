"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  STOCK_MOST,
  asksDesk,
  codesOf,
  isBlank,
  refusedReward,
  typedOf,
  typedProblems,
  type RewardFormField,
  type RewardRefused,
  type RewardTyped,
} from "#src/lib/reward-form.ts";
import type { RewardView } from "#src/lib/rewards.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";
import { describeProblem } from "#src/lib/sign-in-errors.ts";

/** A new reward that is saved already while its codes were not: its id, and the form as it was then. */
export type Made = Readonly<{ id: string; typed: RewardTyped }>;

/** What the server refused, about which text, and in its own words. */
type Refused = RewardRefused & Readonly<{ typed: RewardTyped; says: string }>;

const WORDS = {
  name: "rewards.invalid.name",
  price: "office.between",
  stock: "office.between",
  perPlayerLimit: "office.between",
  opensAt: "office.notATime",
  closesAt: "rewards.invalid.closesAt",
  desk: "office.deskPlaceMissing",
} as const satisfies Partial<Record<RewardFormField, MessageKey>>;

/** The least and the most a field takes. */
const range = (field: RewardFormField, unitsOut: number): readonly [number, number] =>
  field === "price"
    ? [1, 1_000_000]
    : field === "stock"
      ? [Math.max(0, unitsOut), STOCK_MOST]
      : [1, 100];

/** A form that was never changed: every field as it was. */
const same = (one: RewardTyped, other: RewardTyped): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

/** The words under a field. What the server refused about its text is said in the server's words when there are none. */
function useWords(language: Language) {
  const t = useTranslator(language);
  return (field: RewardFormField, typed: RewardTyped, unitsOut: number, says: string): string => {
    if (field === "codes") {
      const read = codesOf(typed);
      return "problem" in read ? t(`rewards.codes.invalid.${read.problem}`) : says;
    }
    if (field === "image") {
      return says;
    }
    const [min, max] = range(field, unitsOut);
    return t(WORDS[field], { min: formatNumber(min, language), max: formatNumber(max, language) });
  };
}

/** What the server refused last, until the form changes again; how many it said are reserved stays known. */
function useRefusals(language: Language, typed: RewardTyped) {
  const t = useTranslator(language);
  const [refused, setRefused] = useState<Refused | null>(null);
  const standing = refused !== null && same(refused.typed, typed) ? refused : null;
  return {
    fields: standing === null ? [] : [standing.field],
    says: standing === null ? "" : standing.says,
    unitsOut: refused?.unitsOut ?? 0,
    /** Whether the refusal is about a field of the form. */
    take: (body: unknown): boolean => {
      const found = refusedReward(body);
      if (found === undefined) {
        return false;
      }
      setRefused({ ...found, typed, says: describeProblem(body, language, t).text });
      return true;
    },
  };
}

/** What is wrong with the form now, and which of it is said already. */
function useProblems(
  language: Language,
  typed: RewardTyped,
  about: Readonly<{ unitsOut: number; saved: boolean; deskSet: boolean }>,
) {
  const words = useWords(language);
  const refusals = useRefusals(language, typed);
  const { failed } = useToast();
  const checked = useChecked<RewardFormField>();
  const unitsOut = Math.max(about.unitsOut, refusals.unitsOut);
  const wrong: readonly RewardFormField[] = [
    ...typedProblems(typed, { ...about, unitsOut }),
    ...refusals.fields,
  ];
  const latest = useRef<() => string | undefined>(() => undefined);
  useEffect(() => {
    latest.current = () => {
      const [first] = wrong;
      return first === undefined ? undefined : words(first, typed, unitsOut, refusals.says);
    };
  });
  return {
    checked,
    /** As in `organizer/use-problems.ts`: what the form does not show just now is said in the page's one message. */
    show: (form: ParentNode): void =>
      focusFirst(form, () => {
        const says = latest.current();
        if (says !== undefined) {
          failed(says);
        }
      }),
    unitsOut,
    right: wrong.length === 0,
    problem: (field: RewardFormField): string | undefined =>
      wrong.includes(field) && checked.says(field, isBlank(typed, field))
        ? words(field, typed, unitsOut, refusals.says)
        : undefined,
    /** The server refused it: null when that is said under a field, undefined when the page has to say it. */
    refuse: (body: unknown): null | undefined => {
      if (!refusals.take(body)) {
        return undefined;
      }
      checked.send();
      return null;
    },
  };
}

/**
 * The form of one reward as it is typed, what is wrong with it, and what the server refused about it. `reward` is null for
 * a new one. The drawer opens with the reward as it was read then: the shelf is read again meanwhile, the form is not.
 */
export function useRewardForm(language: Language, reward: RewardView | null, deskSet: boolean) {
  const zone = useEventZone();
  const [start] = useState(() => typedOf(reward, zone));
  const [typed, setTyped] = useState(start);
  const [made, setMade] = useState<Made | null>(null);
  const saved = reward !== null || made !== null;
  const problems = useProblems(language, typed, {
    unitsOut: reward?.unitsOut ?? 0,
    saved,
    deskSet,
  });
  const before = made === null ? start : made.typed;
  return {
    ...problems,
    typed,
    zone,
    made,
    setMade,
    /** A new reward chooses its kind; one that is saved keeps it. */
    choosesKind: !saved,
    asksDesk: asksDesk(typed, { unitsOut: problems.unitsOut, saved, deskSet }),
    before,
    dirty: !same(typed, before),
    set: (change: Partial<RewardTyped>) => setTyped((now) => ({ ...now, ...change })),
  };
}

export type RewardForm = ReturnType<typeof useRewardForm>;
