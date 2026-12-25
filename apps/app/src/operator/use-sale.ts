import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import {
  OFFER_POLL_MS,
  saleOutcome,
  type SaleList,
  type SaleOutcome,
  type SaleReward,
} from "#src/operator/desk.ts";
import {
  fetchSaleRewards,
  offerSaleAtDesk,
  pollSale,
  withdrawSaleAtDesk,
} from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useTell, useTrouble, type Say } from "#src/operator/use-answer.tsx";
import { useEvery, useHere } from "#src/operator/use-every.ts";

/** The offer on the player's phone, and where it stands after the desk's last question. */
export type Sale = Readonly<{
  saleId: string;
  reward: SaleReward;
  justBought: boolean;
  outcome: SaleOutcome;
  reason: string | null;
}>;

/**
 * The shop at the desk (T-612, FR-1834): the rewards this player can buy, one offer at a time, the wait for their Pay,
 * and Withdraw. The desk never sees the player's balance, only whether they can buy (Q-364 g). Without a `code` nothing
 * is for sale here, and nothing is asked.
 */
export function useSale(code: string | null, say: Say, paid: (reward: SaleReward) => void) {
  const { eventId, keys } = useOperator();
  const trouble = useTrouble();
  const fail = useTell(say);
  const here = useHere();
  const [list, setList] = useState<SaleList | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sale, setSale] = useState<Sale | null>(null);
  /** The offer whose end the desk has been told: two questions may bring the same news. */
  const told = useRef<string | null>(null);

  const reload = useCallback(async () => {
    if (code === null) return;
    const answer = await fetchSaleRewards(api.session, eventId, code);
    if (!here.current) return;
    setFailed(answer.kind !== "list");
    if (answer.kind === "list") setList(answer.list);
    if (answer.kind === "removed" || answer.kind === "signed_out") trouble(answer);
    // `trouble` only leads away here, and does so once.
  }, [code, eventId, here]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const offer = async (reward: SaleReward) => {
    if (code === null) return;
    setBusy(reward.id);
    const what = `sale:${reward.id}:${code}`;
    const request = { eventId, code, rewardId: reward.id };
    const answer = await offerSaleAtDesk(api.session, request, keys.of(what));
    keys.answered(what, answer);
    if (!here.current) return;
    setBusy(null);
    if (answer.kind === "list") return setList(answer.list);
    if (answer.kind !== "offered") return fail(answer);
    const { saleId, justBought } = answer;
    setSale({ saleId, reward, justBought, outcome: "waiting", reason: null });
  };

  const end = ({ saleId, reward }: Sale, outcome: SaleOutcome, reason: string | null) => {
    if (outcome === "waiting" || told.current === saleId) return;
    told.current = saleId;
    setSale((now) => (now === null ? now : { ...now, outcome, reason }));
    void reload();
    if (outcome === "paid") paid(reward);
  };

  /** Where the offer stands now, or null without an answer: then it is asked again in two seconds. */
  const ask = async (offered: Sale): Promise<SaleOutcome | null> => {
    const poll = await pollSale(api.session, offered.saleId);
    if (!here.current) return null;
    if (poll.kind === "removed" || poll.kind === "signed_out") trouble(poll);
    if (poll.kind !== "poll") return null;
    const outcome = saleOutcome(poll);
    end(offered, outcome, poll.reason);
    return outcome;
  };

  /** Takes the offer back and gives how it ended, or null while nobody knows. */
  const withdraw = async (offered: Sale): Promise<SaleOutcome | null> => {
    setBusy(offered.reward.id);
    const answer = await withdrawSaleAtDesk(api.session, offered.saleId);
    if (!here.current) return null;
    // It was over before the desk took it back. The player may have paid in that moment, and then the prize is theirs.
    const outcome = answer.kind === "ended" ? await ask(offered) : null;
    if (answer.kind === "withdrawn") end(offered, "withdrawn", null);
    else if (answer.kind !== "ended") fail(answer);
    if (here.current) setBusy(null);
    return answer.kind === "withdrawn" ? "withdrawn" : outcome;
  };

  const waiting = sale?.outcome === "waiting" ? sale : null;
  useEvery(waiting === null ? null : OFFER_POLL_MS, async () => {
    if (waiting !== null) await ask(waiting);
  });
  /**
   * Whether the desk is free for the next player. An offer that still waits is taken back first: this player would pay
   * with nobody there to hand it over. When they paid in that very moment, or nobody knows, the desk is not free yet.
   */
  const clear = async (): Promise<boolean> => {
    if (waiting === null) return true;
    const outcome = await withdraw(waiting);
    return outcome !== null && outcome !== "paid" && outcome !== "waiting";
  };
  return { list, failed, reload, busy, sale, offer, withdraw, waits: waiting !== null, clear };
}
