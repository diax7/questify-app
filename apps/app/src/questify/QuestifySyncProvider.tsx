import type { Language, QuestifySync } from "@questify/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, StyleSheet, View } from "react-native";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Translate } from "#src/i18n/words.ts";
import { onCompletion } from "#src/questify/completion-signal.ts";
import { medalsBefore } from "#src/questify/achievement-steps.ts";
import type { LevelUp } from "#src/questify/level.ts";
import { LevelUpSheet } from "#src/questify/LevelUp.tsx";
import { NoticeToast } from "#src/questify/NoticeToast.tsx";
import { fetchAchievements, postSync } from "#src/questify/questify-api.ts";
import { syncNotices, wroteSomething } from "#src/questify/sync-notices.ts";
import {
  createSyncScheduler,
  type RunOutcome,
  type SyncScheduler,
} from "#src/questify/sync-scheduler.ts";
import { useLevelUp } from "#src/questify/use-level-up.ts";
import { useNotices, type Notice } from "#src/questify/use-notices.ts";
import { noteFirstMedals } from "#src/questify/you-memory.ts";

type SyncValue = Readonly<{
  /** Profile or Questify quests gained focus: ask the server to credit what the player earned. */
  syncNow: () => void;
  /** Counts the syncs that wrote something, so a screen reads its data again after one. */
  version: number;
  /** A page has shown its own result, and with it a new level: the celebration may come right there. */
  celebrate: (levelUp: LevelUp) => void;
  /** One line of the app's news, for what a page that has just closed can no longer say itself. */
  tell: (notice: Notice) => void;
}>;

const SyncContext = createContext<SyncValue>({
  syncNow: () => undefined,
  version: 0,
  celebrate: () => undefined,
  tell: () => undefined,
});

export const useQuestifySync = (): SyncValue => useContext(SyncContext);

type Words = Readonly<{ t: Translate; language: Language }>;

/** XP, the level and the daily streak on the profile come from the profile read. */
const changesProfile = (sync: QuestifySync): boolean =>
  sync.quests.length > 0 ||
  sync.levelUp !== null ||
  sync.achievements.some((earned) => earned.xp > 0) ||
  (sync.dailyStreak?.rewards.length ?? 0) > 0;

/** What a sync wrote: its news, and that the screens and the profile read their data again. */
function usePresent(add: (news: readonly Notice[]) => void, reload: () => Promise<void>) {
  const { t, language } = useI18n();
  const [version, setVersion] = useState(0);
  const words = useRef<Words>({ t, language });
  words.current = { t, language };
  const present = useCallback(
    async (sync: QuestifySync) => {
      const catalog = sync.achievements.length === 0 ? null : await fetchAchievements(api.session);
      if (catalog !== null)
        void noteFirstMedals(keyValueStore, medalsBefore(catalog, sync.achievements));
      add(syncNotices(sync, catalog, words.current.t, words.current.language));
      setVersion((current) => current + 1);
      if (changesProfile(sync)) void reload();
    },
    [reload, add],
  );
  return { version, present };
}

type Present = (sync: QuestifySync) => Promise<void>;

/** Asks the server to credit what was earned: at launch, on every return to the app, after a quest and when asked. */
function useSync(signedIn: boolean, present: Present, reload: () => Promise<void>): () => void {
  const scheduler = useRef<SyncScheduler | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const run = async (): Promise<RunOutcome> => {
      const outcome = await postSync(api.session);
      if (outcome.kind === "limited") {
        return { kind: "limited", retryAfterSeconds: outcome.retryAfterSeconds };
      }
      if (outcome.kind === "ok" && wroteSomething(outcome.sync)) await present(outcome.sync);
      return { kind: "done" };
    };
    const made = createSyncScheduler({
      run,
      now: Date.now,
      setTimer: (work, ms) => setTimeout(work, ms),
      clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
    });
    scheduler.current = made;
    const stopCompletions = onCompletion(() => {
      made.completion();
      // The quest itself paid XP, which the sync does not say again: the profile knows the level it led to.
      void reload();
    });
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active") made.foreground();
    });
    // Launch and sign-in count as a return to the foreground.
    made.foreground();
    return () => {
      stopCompletions();
      appState.remove();
      made.stop();
      scheduler.current = null;
    };
  }, [signedIn, present, reload]);
  return useCallback(() => scheduler.current?.focus(), []);
}

/**
 * Keeps achievements, Questify quests and levels credited (T-403): the scheduler decides when to call the server, this
 * shows what came of it, a new level as its own small party, everything else as one line at a time, and tells the
 * screens to read their data again.
 */
export function QuestifySyncProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { state, reload } = usePlayer();
  const signedIn = state.status === "signed_in";
  const { reached, soon, celebrate, close } = useLevelUp(
    state.status === "signed_in" ? state.me : undefined,
  );
  const { shown, add, dismiss } = useNotices(signedIn, soon);
  const { version, present } = usePresent(add, reload);
  const syncNow = useSync(signedIn, present, reload);
  const value = useMemo<SyncValue>(
    () => ({ syncNow, version, celebrate, tell: (notice) => add([notice]) }),
    [syncNow, version, celebrate, add],
  );
  return (
    <SyncContext.Provider value={value}>
      <View style={s.fill}>
        {children}
        <NoticeToast notice={shown} onDismiss={dismiss} />
      </View>
      <LevelUpSheet reached={reached} onClose={close} />
    </SyncContext.Provider>
  );
}

const s = StyleSheet.create({ fill: { flex: 1 } });
