import { router, useNavigation } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { cardAfter } from "#src/auth/after-sign-in.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { waiting } from "#src/join/waiting.ts";

type Params = Readonly<Record<string, string | string[] | undefined>>;

/**
 * Once, when the code or the new account went through: the join the person tapped before may go out now, and the card it
 * was tapped on opens at once and sends it. The profile comes while they look at it.
 */
export function useGoOn(done: boolean, params: Params): void {
  const { state: player, arrive } = usePlayer();
  const [settled, setSettled] = useState(false);
  const begun = useRef(false);
  const gone = useRef(false);
  useEffect(() => {
    if (!done || begun.current) return;
    begun.current = true;
    waiting.release(params["ticket"]);
    const over = () => setSettled(true);
    void arrive().then(over, over);
  }, [done, params, arrive]);

  const here = done && (settled || player.status === "signed_in");
  useEffect(() => {
    if (!here || gone.current) return;
    gone.current = true;
    const card = cardAfter(params);
    if (card === null) router.replace("/");
    else router.dismissTo(card);
  }, [here, params]);
}

/** A sign-in that is left joins nothing (ADR-089), whichever way out a person takes: the button, Android's Back, a swipe. */
export function useForgets(ticket: Params[string]): void {
  const navigation = useNavigation();
  useEffect(
    () => navigation.addListener("beforeRemove", () => waiting.forget(ticket)),
    [navigation, ticket],
  );
}
