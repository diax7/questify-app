import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { View } from "react-native";
import { useSignal, type Signal } from "#src/api/signal.ts";
import { Strip } from "#src/components/Strip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Fold } from "#src/motion/Fold.tsx";

type Said = Readonly<{ said: boolean; say: (said: boolean) => void }>;

const SaidContext = createContext<Said>({ said: false, say: () => undefined });

/** Around a screen: lets the page below tell the strip above that it says "No connection" itself. */
export function SignalFrame({ children }: Readonly<{ children: ReactNode }>) {
  const [said, say] = useState(false);
  const value = useMemo(() => ({ said, say }), [said]);
  return <SaidContext.Provider value={value}>{children}</SaidContext.Provider>;
}

/** For a page that says "No connection" itself: the strip leaves it to the page, so it stands there once. */
export function useSaysLost(says: boolean): void {
  const { say } = useContext(SaidContext);
  useEffect(() => {
    if (!says) return;
    say(true);
    return () => say(false);
  }, [says, say]);
}

/**
 * "No connection" for as long as nothing gets through, then "Back online" for a moment. `Screen` and `EventScreen` put it
 * under their header; what a page has already read stays where it is. `below` is the air under it, where a picture follows.
 */
export function SignalStrip({ below = 0 }: Readonly<{ below?: number }>) {
  const { t } = useI18n();
  const signal = useSignal();
  const { said } = useContext(SaidContext);
  const shown = signal === "lost" && said ? undefined : signal;
  const last = useRef<Signal>(shown);
  if (shown !== undefined) last.current = shown;
  return (
    // The box is there before its words are, so a screen reader reads them out when they come.
    <View accessibilityLiveRegion="polite">
      <Fold open={shown !== undefined}>
        <View style={{ paddingTop: 8, paddingBottom: below }}>
          <Strip
            tone={last.current ?? "back"}
            label={t(last.current === "lost" ? "state.offline" : "me.online")}
          />
        </View>
      </Fold>
    </View>
  );
}
