"use client";

import type { Language, SponsorTier, TeamSponsor } from "@questify/shared";
import { useMemo, useState } from "react";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import type { SendStep } from "#src/components/organizer/use-steps.ts";
import {
  madeSponsorId,
  newSponsor,
  refusedSponsor,
  sameSponsor,
  sponsorBody,
  sponsorProblems,
  sponsorTyped,
  tagCalls,
  withPicked,
  type Given,
  type SponsorTyped,
} from "#src/lib/sponsor-form.ts";

/** What the server has of the sponsor: null while it was never saved. */
type Kept = Readonly<{ id: string | null; typed: SponsorTyped }>;

/** The form of one sponsor as it is typed, and its one Save, which sends the sponsor first and then what it presents. */
export function useSponsorForm(language: Language, sponsor: TeamSponsor | null, tier: SponsorTier) {
  const [kept, setKept] = useState<Kept>(() => ({
    id: sponsor?.id ?? null,
    typed: sponsor === null ? newSponsor(tier) : sponsorTyped(sponsor),
  }));
  const [listed, setListed] = useState(kept.typed);
  /** What is chosen in the list of items, and not added yet. */
  const [picked, pick] = useState<Given | null>(null);
  const typed = useMemo(() => withPicked(listed, picked), [listed, picked]);
  const problems = useProblems(language, typed, sponsorProblems(typed), refusedSponsor);
  const add = () => {
    setListed(typed);
    pick(null);
  };

  /** The sponsor's own fields, when they changed; its id once it has one. */
  const sendSponsor = async (step: SendStep): Promise<string | null> => {
    if (kept.id !== null && sameSponsor(typed, kept.typed)) {
      return kept.id;
    }
    const payload = sponsorBody(typed);
    const answer = await step(
      kept.id === null
        ? { method: "POST", path: "/sponsors", payload }
        : { method: "PUT", path: `/sponsors/${kept.id}`, payload },
    );
    return answer === null ? null : (kept.id ?? madeSponsorId(answer.body));
  };
  /** Everything that changed, each call only after the one before it was taken; false when one was refused. */
  const send = async (step: SendStep): Promise<boolean> => {
    add();
    const id = await sendSponsor(step);
    if (id === null) {
      return false;
    }
    // What was taken is kept as saved, so another press never makes the sponsor twice.
    let saved: SponsorTyped = { ...typed, presents: kept.typed.presents };
    setKept({ id, typed: saved });
    for (const { given, call } of tagCalls(kept.typed, typed, id)) {
      // Each call stands on the one before it.
      // oxlint-disable-next-line no-await-in-loop
      if ((await step(call)) === null) {
        return false;
      }
      const without = saved.presents.filter((one) => one !== given);
      saved = {
        ...saved,
        presents: saved.presents.includes(given) ? without : [...without, given],
      };
      setKept({ id, typed: saved });
    }
    return true;
  };

  return {
    ...problems,
    /** All that is saved, with what is chosen and not added yet. */
    typed,
    /** What stands in the list of what it presents. */
    presents: listed.presents,
    picked,
    pick,
    /** Puts what is chosen into that list. */
    add,
    /** The sponsor's id once the server has it. */
    id: kept.id,
    dirty: JSON.stringify(typed) !== JSON.stringify(kept.typed),
    set: (patch: Partial<SponsorTyped>) => setListed((before) => ({ ...before, ...patch })),
    send,
  };
}

export type SponsorForm = ReturnType<typeof useSponsorForm>;
