import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { usePlayer } from "#src/auth/player.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { channelNames } from "#src/push/channels.ts";
import { explainerDue, snoozeExplainer, turnOn } from "#src/push/push-flow.ts";
import { pushDeps, whoOf } from "#src/push/use-push.ts";

export type JoinExplainer = Readonly<{
  visible: boolean;
  /** Nothing is left to ask: there was no question, or the person has answered it. */
  settled: boolean;
  turnOnNow: () => void;
  notNow: () => void;
}>;

/** A phone that takes longer to say whether it can be asked is not asked this time: nobody waits for a question. */
const SAYS_WITHIN_MS = 1500;

const inTime = (due: Promise<boolean>): Promise<boolean> =>
  Promise.race([
    due,
    new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(false), SAYS_WITHIN_MS);
    }),
  ]);

/**
 * The push explainer right after a successful join (FR-1105, ADR-349 (1)): never at launch, only when the system has
 * not been asked, and not again for 30 days after "Not now". "Turn on" is the only way to the system prompt. Nothing is
 * paid or opened for the answer (FR-1106).
 */
export function useJoinExplainer(joined: boolean): JoinExplainer {
  const { language, t } = useI18n();
  const { state } = usePlayer();
  const playerId = state.status === "signed_in" ? state.me?.id : undefined;
  const [asks, setAsks] = useState<"later" | "now" | "phone" | "never">("later");
  useEffect(() => {
    if (!joined) return;
    let current = true;
    const say = (due: boolean) => {
      if (current) setAsks(due ? "now" : "never");
    };
    // Nothing to explain when the phone cannot say; the join itself has already succeeded.
    void inTime(explainerDue(pushDeps())).then(say, () => say(false));
    return () => {
      current = false;
    };
  }, [joined]);
  return {
    visible: asks === "now",
    settled: asks === "never",
    turnOnNow: () => {
      // The phone's own question comes over this screen: the way on waits for its answer.
      setAsks("phone");
      const done = () => setAsks("never");
      void turnOn(pushDeps(), whoOf(language, playerId), channelNames(t), done).then(done, done);
    },
    notNow: () => {
      setAsks("never");
      void snoozeExplainer(pushDeps());
    },
  };
}

/**
 * The question before the phone's own one. On an iPhone its only button leads there, as Apple wants it (5.1.1 (iv));
 * elsewhere the shade, the back button and "Not now" all mean not now.
 */
export function PushExplainer({ explainer }: Readonly<{ explainer: JoinExplainer }>) {
  const { t } = useI18n();
  const iphone = Platform.OS === "ios";
  return (
    <Sheet
      visible={explainer.visible}
      title={t("push.explain.title")}
      onClose={explainer.notNow}
      only={iphone}
      closeLabel={iphone ? undefined : t("push.explain.later")}
      footer={
        <Button
          label={t(iphone ? "location.continue" : "push.explain.on")}
          onPress={explainer.turnOnNow}
        />
      }
    >
      <View style={s.ask}>
        <Art name={IDEA_ART.notice} size={92} />
        <AppText style={s.centre}>{t("push.explain.body")}</AppText>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  ask: { alignItems: "center", gap: 12 },
  centre: { textAlign: "center" },
});
