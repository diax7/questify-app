import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useReturn } from "#src/api/use-fresh.ts";
import { usePlayer } from "#src/auth/player.tsx";
import type { MyEvent } from "#src/event/launch.ts";
import { loadMyEvents } from "#src/home/home-reads.ts";
import type { Door } from "#src/join/door.ts";
import {
  AT_THE_DOOR,
  doorStep,
  tapOf,
  viewOf,
  waits,
  type DoorEvent,
  type DoorState,
  type DoorView,
} from "#src/join/door-view.ts";
import type { Consent, JoinOutcome } from "#src/join/join-api.ts";
import { waiting } from "#src/join/waiting.ts";

/**
 * The player's own events, which say whether they are in already: undefined while they are read for the first time, null
 * without them. After a sign-in here, and while they are read `again`, the card stays as it is until the new list has come.
 */
function useMine(guest: boolean) {
  const [mine, setMine] = useState<readonly MyEvent[] | null>();
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (guest) {
      setMine(null);
      return;
    }
    let current = true;
    // Without them the card asks to join, and the server says that the person is in.
    const know = (events: readonly MyEvent[] | undefined) => {
      if (current) setMine((before) => events ?? before ?? null);
    };
    void loadMyEvents(api.session, keyValueStore).then(
      (read) => know(read?.events),
      () => know(undefined),
    );
    return () => {
      current = false;
    };
  }, [guest, reads]);
  const again = useCallback(() => setReads((count) => count + 1), []);
  return { mine, again };
}

/** The join waits in memory for the sign-in that opens now, and comes back to its card with it (`waiting.ts`). */
function signInFor(door: Door, consent: Consent): void {
  const ticket = waiting.hold(door.place, consent);
  router.push({ pathname: "/sign-in", params: { ...door.back, ticket } });
}

export type AtTheDoor = Readonly<{
  view: DoorView;
  state: DoorState;
  dispatch: Dispatch<DoorEvent>;
  /** Reads the card again. */
  read: () => Promise<void>;
  /** The same by a tap where there is no card yet, and whether that is on its way. */
  readByTap: () => void;
  reading: boolean;
  /** The button: it joins, points at a field that is still empty, or asks the person to sign in first. */
  tap: () => void;
}>;

/** One way into an event: its card, and the join, which goes out once by a tap here or by the one made before a sign-in. */
export function useDoor(door: Door): AtTheDoor {
  const { state: player } = usePlayer();
  const focused = useIsFocused();
  const [state, dispatch] = useReducer(doorStep, AT_THE_DOOR);
  const guest = player.status === "signed_out";
  const { mine, again } = useMine(guest);
  // An invitation and a rehearsal are shown to a player only.
  const signInFirst = guest && door.kind !== "code";

  const read = useCallback(async () => {
    const answer = await door.read(api);
    dispatch({ type: "read", answer, now: Date.now() });
  }, [door]);
  useEffect(() => {
    if (!signInFirst) void read();
  }, [signInFirst, read]);
  useEffect(() => {
    if (signInFirst && focused) router.replace({ pathname: "/sign-in", params: door.back });
  }, [signInFirst, focused, door]);

  const looked = useRef(focused);
  useEffect(() => {
    looked.current = focused;
    return () => {
      looked.current = false;
    };
  }, [focused]);
  const send = useCallback(
    async (consent: Consent) => {
      dispatch({ type: "sent" });
      const outcome = await door.join(api.session, consent);
      // The next tap says yes to the changed card, so the button sleeps until that one was read, whole. Without it the join
      // has not got through, and the next tap asks again.
      const whole = outcome.kind === "stale" ? await door.read(api) : undefined;
      if (whole !== undefined) dispatch({ type: "read", answer: whole, now: Date.now() });
      const came: JoinOutcome = whole?.kind === "network" ? { kind: "network" } : outcome;
      dispatch({ type: "answered", outcome: came, now: Date.now() });
      // Whoever has left the card meanwhile has turned away from the join too: no sign-in opens for it, and nothing waits.
      if (outcome.kind === "signed_out" && looked.current) signInFor(door, consent);
    },
    [door],
  );
  useEffect(() => {
    if (!focused) return;
    const consent = waiting.take(door.place);
    if (consent !== undefined) void send(consent);
  }, [focused, door, send]);

  const tap = () => {
    const meant = tapOf(state);
    if (meant === undefined || state.busy) return;
    if ("missing" in meant) dispatch({ type: "missing", field: meant.missing });
    else if (guest) signInFor(door, meant.consent);
    else void send(meant.consent);
  };
  const [reading, setReading] = useState(false);
  const readByTap = () => {
    if (reading) return;
    setReading(true);
    void read().finally(() => setReading(false));
  };
  const view = viewOf(door, state, mine);
  // The organizer may have answered while the app was away.
  useReturn(() => (waits(view) ? again() : undefined));
  return { view, state, dispatch, read, readByTap, reading, tap };
}
