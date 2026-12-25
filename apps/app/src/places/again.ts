import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/** How often a page about the event asks again while it is looked at. */
const AGAIN_MS = 30_000;

/** A number that goes up every half minute while somebody looks: one more reason for `useRead` to read. */
export function useAgain(): number {
  const [turn, setTurn] = useState(0);
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => setTurn((last) => last + 1), AGAIN_MS);
      return () => clearInterval(timer);
    }, []),
  );
  return turn;
}

/** The sign-in has ended: Home knows what to show then. */
export const toHome = (): null => {
  router.replace("/home");
  return null;
};
