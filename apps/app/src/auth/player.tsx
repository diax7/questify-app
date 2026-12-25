import type { ProfilePatch } from "@questify/shared";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, deviceId, keyValueStore } from "#src/api/app-session.ts";
import { reach } from "#src/api/reach.ts";
import { OWNER_KEY } from "#src/api/session.ts";
import { ADD_EMAIL_SHOWN_KEY } from "#src/account/add-email.ts";
import { PLACES_KEY, emptyShownPlaces } from "#src/climb/place-memory.ts";
import { emptyAround } from "#src/event/around.ts";
import { FINALES_KEY } from "#src/event/finale-memory.ts";
import { HOMES_KEY } from "#src/event/kept-homes.ts";
import { ROUNDS_KEY } from "#src/event/kept-rounds.ts";
import { RECENT_KEY } from "#src/event/launch.ts";
import { emptyRounds, finishedRounds } from "#src/event/my-rounds.ts";
import { emptyPlaces } from "#src/event/place.ts";
import { emptyPurses } from "#src/event/purse.ts";
import { emptyQuestLists } from "#src/event/quest-list.ts";
import { CARDS_KEY, emptyToldCards } from "#src/event/told-cards.ts";
import {
  createPlayerLoader,
  type Changed,
  type Me,
  type PlayerState,
  type PlayerThings,
} from "#src/auth/player-state.ts";
import { OPERATOR_EVENTS_KEY } from "#src/operator/kept-events.ts";
import { SHIFTS_KEY } from "#src/operator/kept-shift.ts";
import { AGENDAS_KEY, emptyAgendas } from "#src/places/agenda-memory.ts";
import { REGISTRATION_KEY, signInEnded, unregisterDevice } from "#src/push/push-flow.ts";
import { YOU_KEY, emptyYou } from "#src/questify/you-memory.ts";
import { TICKETS_KEY, emptyTickets } from "#src/souk/ticket-memory.ts";
import { TRAILS_KEY, emptyTrails } from "#src/trail/trail-memory.ts";
export type { Me, PlayerState } from "#src/auth/player-state.ts";

type PlayerValue = Readonly<{
  state: PlayerState;
  /** Reads the profile again (after accepting a new version, after a change); a read that fails keeps the last one. */
  reload: () => Promise<void>;
  /** The profile right now, for whoever has waited for an answer: `state` is the one of the moment they began to wait. */
  known: () => Me | undefined;
  /** Sends a change of the profile and shows what it holds then. A page saves with `useSaveProfile`, which tells of it too. */
  change: (patch: ProfilePatch) => Promise<Changed>;
  /** Reads the profile of a person who has just signed in; nothing of an account that was here before stays. */
  arrive: () => Promise<void>;
  /** False when it did not go through and the player is still signed in; `gone` after the account was deleted. */
  signOut: (gone?: boolean) => Promise<boolean>;
}>;

/** The per-player things a phone keeps outside the secure store; cleared at every sign-out, chosen or forced. */
export const PLAYER_KEYS = [
  OWNER_KEY,
  RECENT_KEY,
  HOMES_KEY,
  ADD_EMAIL_SHOWN_KEY,
  REGISTRATION_KEY,
  TRAILS_KEY,
  CARDS_KEY,
  ROUNDS_KEY,
  PLACES_KEY,
  AGENDAS_KEY,
  FINALES_KEY,
  OPERATOR_EVENTS_KEY,
  TICKETS_KEY,
  YOU_KEY,
  SHIFTS_KEY,
] as const;

const PlayerContext = createContext<PlayerValue | undefined>(undefined);

/** Sign-out stops this phone's pushes for the account first (best effort; the server stops them for a dead sign-in too). */
const releaseDevice = () => unregisterDevice({ session: api.session, store: keyValueStore });

async function clearPlayerKeys(): Promise<void> {
  // Whatever ended the sign-in, a push registration still on its way must not be recorded for the next one.
  signInEnded();
  emptyPurses();
  emptyPlaces();
  emptyAgendas();
  emptyQuestLists();
  emptyTrails();
  emptyShownPlaces();
  emptyToldCards();
  emptyRounds();
  emptyTickets();
  emptyAround();
  emptyYou();
  await Promise.all(PLAYER_KEYS.map((key) => keyValueStore.removeItem(key).catch(() => undefined)));
}

/** Marks what this phone keeps as this player's; a different player finds none of the last one's things. */
async function claimPlayerKeys(playerId: string): Promise<void> {
  const owner = await keyValueStore.getItem(OWNER_KEY).catch(() => null);
  if (owner !== playerId) {
    if (owner !== null) await clearPlayerKeys();
    await keyValueStore.setItem(OWNER_KEY, playerId).catch(() => undefined);
  }
  // From here on what is kept is this player's, also a game that was finished when the app was closed.
  void finishedRounds.recall();
}

const playerThings: PlayerThings = { clear: clearPlayerKeys, claim: claimPlayerKeys };

/**
 * The signed-in player for the whole app. At launch it first settles the install (a reinstall starts signed out), then
 * asks the secure store; a session that ends on its own shows sign-in with "your session ended".
 */
export function PlayerProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [state, setState] = useState<PlayerState>({ status: "loading" });

  const loader = useMemo(
    () => createPlayerLoader(api.session, setState, playerThings, releaseDevice),
    [],
  );

  useEffect(() => {
    const stops = [loader.watch(), reach.onReturn(loader.comeBack)];
    let current = true;
    void deviceId()
      .catch(() => undefined)
      .then(() => {
        if (current) void loader.reload();
      });
    return () => {
      current = false;
      for (const stop of stops) stop();
    };
  }, [loader]);

  const value = useMemo(
    () => ({
      state,
      reload: loader.reload,
      known: loader.known,
      change: loader.change,
      arrive: loader.arrive,
      signOut: loader.signOut,
    }),
    [state, loader],
  );
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerValue {
  const value = useContext(PlayerContext);
  if (value === undefined) {
    throw new Error("usePlayer needs the PlayerProvider around the app (app/_layout.tsx).");
  }
  return value;
}
