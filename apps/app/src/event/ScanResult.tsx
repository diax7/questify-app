import { formatNumber } from "@questify/shared";
import { useRef, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Pose } from "#src/art/Guide.tsx";
import { questArt } from "#src/art/meaning.ts";
import { Button } from "#src/components/Controls.tsx";
import { Moment } from "#src/components/Moment.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { toldOf, type Refused } from "#src/event/outcome-text.ts";
import type { Stamped } from "#src/event/passport.ts";
import { useBalance } from "#src/event/purse.ts";
import type { Revealed } from "#src/event/reveal.ts";
import type { Scanner } from "#src/event/use-scanner.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { BigBeat } from "#src/seal/BigBeat.tsx";
import { SealBar } from "#src/seal/SealBar.tsx";
import type { WaysOut } from "#src/seal/SealFoot.tsx";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";
import { WAY_HEIGHT, WayOn } from "#src/seal/WayOn.tsx";

type Way = Readonly<{ again: () => void; back: () => void }>;
type WayPress = Readonly<{ label: string; onPress: () => void }>;

/** How the fennec takes a refusal: some come right with time, some doors stay shut, and some codes nobody can read. */
const POSES: Partial<Record<Refused["kind"], Pose>> = {
  wait: "wait",
  paused: "wait",
  not_open: "guard",
  limit: "guard",
};

/** The two ways on, where a seal has them, so nothing jumps from the check to what came of it. */
function Ways({ main, other }: Readonly<{ main: WayPress; other: WayPress }>) {
  return (
    <>
      <View style={s.main}>
        <WayOn {...main} />
      </View>
      <Button kind="text" {...other} />
    </>
  );
}

/** What a scan came to when it was no win of its own: a picture, one line, and on to another code or to the trail. */
function Came({
  again,
  back,
  ...state
}: Way & Pick<ComponentProps<typeof StateView>, "pose" | "art" | "title" | "alert">) {
  const { t } = useI18n();
  const balance = useBalance(useEvent().eventId);
  const purse = useRef<View>(null);
  return (
    <Moment
      tone="paper"
      onBack={back}
      bar={<SealBar balance={balance} purse={purse} jumps={false} />}
      footer={
        <Ways
          main={{ label: t("scanner.again"), onPress: again }}
          other={{ label: t("moment.backToTrail"), onPress: back }}
        />
      }
    >
      <StateView {...state} />
    </Moment>
  );
}

/** A code that did not count, in the server's words where it has some. */
function Not({ answer, ...way }: Way & Readonly<{ answer: Refused }>) {
  const { t, language } = useI18n();
  // On its own page the quest would simply be gone from the list; here the code is still in the player's hand.
  const text = toldOf(answer, t, language)?.text ?? t("scanner.unavailable");
  return <Came {...way} alert pose={POSES[answer.kind] ?? "search"} title={text} />;
}

/** One step of a passport: how far it is. */
function Progress({ step, ...way }: Way & Readonly<{ step: Stamped }>) {
  const { t, language } = useI18n();
  const title = t(step.fresh ? "scanner.stamped" : "scanner.stampedBefore", {
    done: formatNumber(step.done, language),
    needed: formatNumber(step.needed, language),
  });
  return <Came {...way} alert art={questArt("passport").icon} title={title} />;
}

/** A hidden stage, found by its secret code. */
function Found({ step, again, back }: Way & Readonly<{ step: Revealed }>) {
  const { t, language } = useI18n();
  const name = textIn(step.name, language);
  if (!step.fresh) {
    const title = t("scanner.revealedBefore", { name });
    return <Came again={again} back={back} alert art="flag-down" title={title} />;
  }
  return (
    <BigBeat
      scene="found"
      title={t("scanner.revealed", { name })}
      onBack={back}
      footer={
        <Ways
          main={{ label: t("moment.backToTrail"), onPress: back }}
          other={{ label: t("scanner.again"), onPress: again }}
        />
      }
    />
  );
}

/**
 * What takes the camera's place once a code was read (FR-406): the outline of its seal with the coin turning in it, and
 * then the seal itself; or what else it came to, until the player goes on.
 */
export function ScanResult({
  scanner: { step, type, taken, picture, retry, again },
  eventId,
  out,
}: Readonly<{ scanner: Scanner; eventId: string; out: WaysOut }>): ReactNode {
  const { t } = useI18n();
  const way = { again, back: out.back };
  switch (step.kind) {
    case "aiming":
      return null;
    case "checking":
    case "won":
      return (
        <>
          <SealPicture {...picture} />
          <SealStage eventId={eventId} taken={taken} type={type} out={out} />
        </>
      );
    case "stamped":
      return <Progress {...way} step={step} />;
    case "revealed":
      return <Found {...way} step={step} />;
    case "refused":
      return <Not {...way} answer={step.answer} />;
    case "lost":
      return (
        <Moment tone="paper" onBack={way.back}>
          <Failed onRetry={retry} second={{ label: t("scanner.again"), onPress: again }} />
        </Moment>
      );
  }
}

const s = StyleSheet.create({ main: { minHeight: WAY_HEIGHT + 3 } });
