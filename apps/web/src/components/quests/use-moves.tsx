"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useRef, useState } from "react";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { refusedMove } from "#src/lib/quest-problems.ts";
import { carried, moveCalls, standOf, stepsOf } from "#src/lib/quest-trail.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Order = readonly string[];

type Input = Readonly<{
  language: Language;
  api: string;
  /** The order the event has now. */
  keys: Order;
  /** Reads the event's order again. */
  refresh: () => Promise<void>;
  /** People play already, so a new order asks before it goes out. */
  live: boolean;
  nameOf: (questId: string) => string;
}>;

/**
 * The order somebody makes by hand. It stands on screen from the first moment, is sent once the quest is let go, and goes
 * back to where it was when it is refused or not wanted after all. Until the event's own order has been read again, the new
 * one stays, so no row jumps there and back.
 */
export function useMoves({ language, api, keys, refresh, live, nameOf }: Input) {
  const t = useTranslator(language);
  const { saved } = useToast();
  const { busy, send } = useChange(language, api, (body) => {
    const says = refusedMove(body);
    return says && t(says);
  });
  const [made, setMade] = useState<Order | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [told, tell] = useState("");
  // The hand lets go before the last move has been drawn.
  const latest = useRef<Order | null>(null);
  const show = (order: Order | null) => {
    latest.current = order;
    setMade(order);
  };

  const run = async (questId: string, before: Order, after: Order): Promise<void> => {
    for (const { payload, ...call } of moveCalls(before, after, questId)) {
      const step = { ...call, payload: live ? { ...payload, confirm: true } : payload };
      // Each step stands on the one before it.
      // oxlint-disable-next-line no-await-in-loop
      if ((await send(step)) === null) {
        show(null);
        void refresh();
        return;
      }
    }
    // What was asked about has no way back beside it.
    saved(live ? undefined : () => void back(questId, after, before));
    await refresh();
    if (latest.current === after) {
      show(null);
    }
  };
  const back = (questId: string, before: Order, after: Order): Promise<void> => {
    show(after);
    return run(questId, before, after);
  };

  /** In the hand, or by a step; back where it stood, the order is the event's own again. */
  const move = (questId: string, place: number) => {
    const order = carried(latest.current ?? keys, questId, place);
    show(order.every((key, at) => key === keys[at]) ? null : order);
  };
  /** The quest was let go: its new place is saved, or asked about first. */
  const put = (questId: string) => {
    const after = latest.current;
    if (after === null || moveCalls(keys, after, questId).length === 0) {
      show(null);
      return;
    }
    const stand = standOf(after, questId);
    tell(
      t("design.position", {
        item: nameOf(questId),
        position: formatNumber(stand?.place ?? 0, language),
        total: formatNumber(stand?.of.length ?? 0, language),
      }),
    );
    if (live) {
      setAsked(questId);
    } else {
      void run(questId, keys, after);
    }
  };
  const sure = async (questId: string) => {
    await run(questId, keys, latest.current ?? keys);
    setAsked(null);
  };

  return {
    busy,
    /** The order to draw. */
    keys: made ?? keys,
    told,
    move,
    put,
    /** One place up or down, past the name of a stage into the one next to it. */
    step: (questId: string, by: -1 | 1) => {
      const order = latest.current ?? keys;
      move(questId, stepsOf(order, questId).at + by);
      put(questId);
    },
    dialog:
      asked === null ? null : (
        <ConfirmDialog
          language={language}
          title={t("quests.liveTitle")}
          body={t("quests.liveBody")}
          confirmLabel={t("studio.save.forPlayers")}
          noteLabel={null}
          busy={busy}
          cancel={() => {
            setAsked(null);
            show(null);
          }}
          confirm={() => void sure(asked)}
        />
      ),
  };
}

export type Moves = ReturnType<typeof useMoves>;
