"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { countedRewards, refusedReward, stockChange, stockFits } from "#src/lib/reward-form.ts";
import { standingOf } from "#src/lib/reward-shelf.ts";
import type { RewardView } from "#src/lib/rewards.ts";

/** How many numbers go to the server at the same time. */
const AT_ONCE = 4;

/** The rewards whose number is counted by hand, those that have none or run out before the others. */
const inOrder = (rewards: readonly RewardView[]): readonly RewardView[] => {
  const rank = { none: 0, out: 1, low: 2, fine: 3 };
  return countedRewards(rewards).toSorted(
    (one, other) => rank[standingOf(one)] - rank[standingOf(other)],
  );
};

type Numbers = Readonly<Record<string, number>>;

/**
 * The stock of every counted reward in one table, saved with one button: only the numbers that changed go to the server, a
 * few at a time. One that is refused keeps its text and says why under its row; the others are saved. The rows keep the
 * order the table was opened with.
 */
export function useStock(
  language: Language,
  api: string,
  rewards: readonly RewardView[],
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const refuse = useRefusal(language);
  const [order] = useState(() => inOrder(rewards).map(({ id }) => id));
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  /** The numbers saved here, until the shelf has been read again. */
  const [saved, setSaved] = useState<Numbers>({});
  /** How many of a reward were out when the server refused its number. */
  const [out, setOut] = useState<Numbers>({});
  const [checked, setChecked] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState(false);
  const tell = useRef(done);
  useEffect(() => {
    tell.current = done;
  });
  useEffect(() => {
    if (taken) {
      tell.current(t("studio.toast.saved"));
    }
  }, [taken, t]);
  const lines = order.flatMap((id) => {
    const found = rewards.find((reward) => reward.id === id);
    if (found === undefined) {
      return [];
    }
    const reward = {
      ...found,
      stock: saved[id] ?? found.stock,
      unitsOut: Math.max(found.unitsOut, out[id] ?? 0),
    };
    const line = { reward, typed: typed[id] };
    return [{ ...line, fits: stockFits(line), change: stockChange(line) }];
  });
  const keep = (id: string, stock: number, result: PostResult): boolean => {
    if (result.ok) {
      setSaved((now) => ({ ...now, [id]: stock }));
      return true;
    }
    const found = refusedReward(result.body);
    if (found?.unitsOut === undefined) {
      refuse(result);
    } else {
      const { unitsOut } = found;
      setOut((now) => ({ ...now, [id]: unitsOut }));
    }
    return false;
  };
  /** True once every number is saved. */
  const save = async (): Promise<boolean> => {
    setChecked(order);
    if (lines.some(({ fits }) => !fits)) {
      return false;
    }
    setBusy(true);
    const changes = lines.flatMap(({ reward: { id }, change }) =>
      change === undefined ? [] : [{ id, stock: change }],
    );
    let all = true;
    for (let at = 0; at < changes.length; at += AT_ONCE) {
      const kept = await Promise.all(
        changes
          .slice(at, at + AT_ONCE)
          .map(async ({ id, stock }) =>
            keep(id, stock, await requestJson("PATCH", `${api}/rewards/${id}`, { stock })),
          ),
      );
      all = all && !kept.includes(false);
    }
    setBusy(false);
    setTaken(all);
    return all;
  };
  return {
    lines: lines.map((line) => ({
      ...line,
      wrong: !line.fits && checked.includes(line.reward.id),
    })),
    busy: busy || taken,
    dirty: !taken && lines.some(({ change }) => change !== undefined),
    type: (id: string, text: string) => setTyped((now) => ({ ...now, [id]: text })),
    leave: (id: string) => setChecked((now) => (now.includes(id) ? now : [...now, id])),
    save,
  };
}

export type Stock = ReturnType<typeof useStock>;
