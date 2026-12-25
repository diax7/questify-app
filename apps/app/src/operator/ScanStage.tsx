import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { useKeepAwake } from "expo-keep-awake";
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Pressable, StyleSheet, type TextStyle } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { AppText } from "#src/components/AppText.tsx";
import { CameraPage } from "#src/components/CameraPage.tsx";
import type { Back, Pick as TitlePick } from "#src/components/PageHeader.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { feel, operatorSounds } from "#src/operator/feel.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { ResultCover, type Result } from "#src/operator/ResultCover.tsx";
import { createScanner, type ScannerDeps, type Scene } from "#src/operator/scanner.ts";

/** The operator's sound, beside the light: a hall has moments for silence. The phone buzzes either way (R15). */
export function SoundButton() {
  const { t } = useI18n();
  const on = useSyncExternalStore(
    operatorSounds.subscribe,
    operatorSounds.enabled,
    operatorSounds.enabled,
  );
  return (
    <RoundButton
      large
      icon={on ? "volume-high" : "volume-mute-outline"}
      label={t("crew.sound")}
      selected={on}
      onPress={() => operatorSounds.change(keyValueStore, !on)}
    />
  );
}

/**
 * What the page shows now, and the how manieth answer that is: the same one twice is drawn, and seen, twice, and one that
 * goes on standing is not drawn anew.
 */
type Turn = Readonly<{ scene: Scene<Result>; turn: number }>;
const nextTurn = ({ scene: before, turn }: Turn, scene: Scene<Result>): Turn => ({
  scene,
  turn: scene.shown === before.shown ? turn : turn + 1,
});
/** In a browser without a wake lock there is nothing to let go of. */
const AWAKE = { suppressDeactivateWarnings: true };

/** The scanner's run, tied to the page that shows it. */
function useScanner(
  given: Pick<ScannerDeps<Result>, "send" | "stray" | "lost">,
  first: Result | undefined,
) {
  const { scans } = useOperator();
  const [{ scene, turn }, publish] = useReducer(nextTurn, {
    scene: { checking: false, shown: first ?? null },
    turn: 0,
  });
  const deps: ScannerDeps<Result> = {
    ...given,
    memory: scans,
    publish,
    feel,
    now: Date.now,
    fresh: randomUuid,
  };
  const latest = useRef(deps);
  latest.current = deps;
  const [scanner] = useState(() =>
    createScanner<Result>(() => latest.current, first !== undefined),
  );
  useEffect(() => scanner.enter(), [scanner]);
  return { ...scene, turn, scanner };
}

/** The other stations, or sessions, that could be scanned for. */
type Choice = Readonly<{ label: string; list: (close: () => void) => ReactNode }>;

/**
 * They open in a sheet from the title. Scanning goes on behind it, and a code that is read there closes it, so nobody
 * misses the answer.
 */
function useChoice(choice: Choice | undefined, answering: boolean) {
  const [open, setOpen] = useState(false);
  if (open && answering) setOpen(false);
  if (choice === undefined) return { pick: undefined, sheet: null };
  const { label, list } = choice;
  const close = () => setOpen(false);
  const sheet = (
    <Sheet visible={open} title={label} onClose={close}>
      {list(close)}
    </Sheet>
  );
  return { pick: { label, open: () => setOpen(true) }, sheet };
}

/** Which one it is, under a title that says what is done there. With others to choose from, it opens them. */
function About({ name, pick }: Readonly<{ name: string; pick: TitlePick | undefined }>) {
  const words = (style?: TextStyle) => (
    <AppText variant="label" numberOfLines={2} maxFontSizeMultiplier={1.4} style={[s.name, style]}>
      {name}
    </AppText>
  );
  if (pick === undefined) return words(s.under);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint={pick.label}
      onPress={pick.open}
      style={({ pressed }) => [s.others, s.under, pressed && s.pressed]}
    >
      {words()}
      <Ionicons name="chevron-down" size={20} color={c.gold} aria-hidden />
    </Pressable>
  );
}

/** The top of the page: with `about` the others open from that line, and no more from the title. */
const topOf = (about: string | undefined, pick: TitlePick | undefined, strip: ReactNode) =>
  about === undefined
    ? { pick, strip }
    : {
        strip: (
          <>
            <About name={about} pick={pick} />
            {strip}
          </>
        ),
      };

type Props = Readonly<{
  /** What is scanned for: the station or the desk; or what is done here, with `about` under it. */
  title: string;
  /** Which door it is. */
  about?: string;
  /** Where Back leads when the page was opened directly; Home, unless the page says otherwise. */
  back?: Back;
  /** For a title that is one of several: a tap on it opens the others. */
  choice?: Choice | undefined;
  strip?: ReactNode;
  /** Tells the same code here from the same code elsewhere. */
  place: string;
  send: ScannerDeps<Result>["send"];
  /** The word for something that is no player's code. */
  unknown: string;
  /** The word when there was no answer, or none that counts. */
  unanswered?: string;
  /** An answer to open with, such as the prize that was just handed over: the next code takes its place. */
  first?: Result | undefined;
  /** Under the thumb: what this page counts and its other way to do it. */
  children?: ReactNode;
}>;

/** What the scanner says when a code came to nothing, and why. Without a connection, that is the reason. */
function useWords({ unanswered, unknown }: Pick<Props, "unanswered" | "unknown">) {
  const { t } = useI18n();
  return {
    stray: (): Result => ({ look: "red", word: unknown }),
    lost: (why?: string): Result => ({
      look: "lost",
      word: unanswered ?? t("crew.notCounted"),
      lines: why === undefined ? [] : [why],
    }),
    offline: (shown: Result): Result =>
      shown.look === "lost" ? { ...shown, lines: [t("state.offline")] } : shown,
  };
}

/**
 * Every scanner of operator mode (FR-923, FR-924): the picture as large as the screen, the light and the sound one tap
 * away, and an answer that fills the screen until the next code or a tap. Without a connection it does not pretend: the
 * camera rests and the page says so, until the phone is back.
 */
export function ScanStage({ title, about, back, choice, place, send, first, ...page }: Props) {
  const { t } = useI18n();
  const { eventId, practice, refreshWaiting } = useOperator();
  const lost = useSignal() === "lost";
  const { offline, ...words } = useWords(page);
  const { checking, shown, turn, scanner } = useScanner({ send, ...words }, first);
  // Also while the camera rests: the phone is not to fall asleep in someone's hand.
  useKeepAwake("shift", AWAKE);
  const { pick, sheet } = useChoice(choice, checking || shown !== null);
  return (
    <CameraPage
      title={title}
      back={back ?? `/operator/${eventId}`}
      {...topOf(about, pick, page.strip)}
      action={<SoundButton />}
      on={!lost}
      onRead={(code) => void scanner.read(code, place, practice)}
      read={checking}
      notice={checking && shown === null ? { text: t("crew.checking"), look: "busy" } : null}
      instead={lost ? <Failed onRetry={refreshWaiting} /> : undefined}
      cover={
        shown === null ? null : (
          <ResultCover
            key={turn}
            result={lost ? offline(shown) : shown}
            checking={checking}
            onClear={scanner.clear}
          />
        )
      }
    >
      {page.children}
      {sheet}
    </CameraPage>
  );
}

/** Under the title's first letter: Back is 44 wide, and 12 from it. */
const UNDER_TITLE = 56;

const s = StyleSheet.create({
  name: { flexShrink: 1, fontSize: 18, lineHeight: 26 },
  under: { marginStart: UNDER_TITLE, marginTop: -12 },
  others: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    minHeight: 44,
  },
  pressed: { opacity: 0.7 },
});
