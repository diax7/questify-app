import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { BannedNotice } from "#src/auth/BannedNotice.tsx";
import { CodeBoxes } from "#src/auth/CodeBoxes.tsx";
import { clockText } from "#src/auth/code-entry.ts";
import { ContactAnswer, ContactStep } from "#src/auth/ContactStep.tsx";
import { LastTry } from "#src/auth/LastTry.tsx";
import { PlayerAnswer, PlayerStep } from "#src/auth/PlayerStep.tsx";
import { STEP_GAP } from "#src/auth/Said.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import type { SignInState } from "#src/auth/sign-in-flow.ts";
import { useForgets, useGoOn } from "#src/auth/use-go-on.ts";
import {
  useCodeEntry,
  useContactEntry,
  usePlayerEntry,
  useSignIn,
  type CodeEntry,
  type SignIn,
} from "#src/auth/use-sign-in.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Arrival } from "#src/components/Arrival.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useSceneRoom } from "#src/components/arrival-room.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { GateScene } from "#src/join/GateScene.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Fold } from "#src/motion/Fold.tsx";
import { useAndroidBack } from "#src/platform/use-android-back.ts";
import { useTyping } from "#src/platform/use-typing.ts";

type Live = Exclude<SignInState, { step: "done" | "banned" }>;

/** Each step has a lantern, which is lit when a person comes to it. */
const LANTERNS: Readonly<Record<Live["step"], number>> = { contact: 1, code: 2, profile: 3 };
const ALL = 3;

/** Where the code went, and the way back for a number that was typed wrong (AS-07). */
function SentTo({ state, onChange }: Readonly<{ state: CodeState; onChange: () => void }>) {
  const { t } = useI18n();
  const phone = state.channel === "phone";
  return (
    <View style={s.sent}>
      <AppText variant="label" style={s.contact}>
        {isolatedLtr(state.contact)}
      </AppText>
      <Button
        kind="text"
        label={t("account.change")}
        accessibilityLabel={t(phone ? "account.changePhone" : "account.changeEmail")}
        onPress={onChange}
      />
    </View>
  );
}

type CodeState = Extract<SignInState, { step: "code" }>;

/** The second step: the code goes out by itself with its sixth digit. "Confirm" is there when its answer got lost. */
function CodeStep({
  entry,
  state,
  onChange,
  done,
}: Readonly<{ entry: CodeEntry; state: CodeState; onChange: () => void; done: boolean }>) {
  const { t } = useI18n();
  const checking = entry.busy || done;
  return (
    <>
      <SentTo state={state} onChange={onChange} />
      <CodeBoxes
        label={t("signIn.code")}
        digits={entry.digits}
        onType={entry.type}
        onSubmit={() => (entry.complete ? entry.confirm() : undefined)}
        tone={checking ? "checking" : entry.stands ? "wrong" : "typing"}
      />
      <LastTry count={state.attemptsLeft} problem={state.problem} over={entry.over} />
      <AppText muted style={s.centre}>
        {t("signIn.codeNeverShare")}
      </AppText>
    </>
  );
}

/** The button for another code, with the time until there is one: in seconds, or as a clock beyond a minute. */
function anotherIn(t: ReturnType<typeof useI18n>["t"], seconds: number): string {
  if (seconds > 60) return t("arrival.newCodeIn", { time: clockText(seconds) });
  return seconds > 0 ? t("signIn.resendIn", { seconds }) : t("signIn.resend");
}

function CodeAnswer({
  entry,
  onEmail,
  done,
}: Readonly<{ entry: CodeEntry; onEmail: () => void; done: boolean }>) {
  const { t } = useI18n();
  return (
    <>
      <View style={s.later}>
        <Fold open={entry.lost}>
          <View style={s.confirm}>
            <Button
              label={t("signIn.verify")}
              disabled={!entry.complete}
              busy={entry.busy || done}
              onPress={entry.confirm}
            />
          </View>
        </Fold>
      </View>
      <View style={s.others}>
        <Button
          kind="text"
          label={anotherIn(t, entry.resendIn)}
          disabled={entry.resendIn > 0 || done}
          busy={entry.resending}
          onPress={entry.resend}
        />
        {entry.emailOffered ? (
          <Button kind="text" label={t("signIn.emailOffer")} onPress={onEmail} />
        ) : null}
      </View>
    </>
  );
}

/** Out of the sign-in. Opened from a link at a cold start, there may be nothing behind it. */
function leave(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

type StepView = Readonly<{ title: string; body: ReactNode; answer: ReactNode }>;

/** What the step puts on the page. What a person typed lives above it, so it is still there after Back. */
function useStep(signIn: SignIn, shown: Live, done: boolean): StepView {
  const { t, language } = useI18n();
  const { dispatch, terms } = signIn;
  const contact = useContactEntry(signIn, language);
  const code = useCodeEntry(signIn, language);
  const player = usePlayerEntry(signIn);
  if (shown.step === "contact") {
    const title = t(contact.channel === "phone" ? "signIn.phone" : "signIn.email");
    return {
      title,
      body: <ContactStep entry={contact} state={shown} title={title} />,
      answer: <ContactAnswer entry={contact} terms={terms} />,
    };
  }
  if (shown.step === "code") {
    const change = (channel: CodeState["channel"]) => dispatch({ type: "channel_chosen", channel });
    return {
      title: t("signIn.codeTitle"),
      body: (
        <CodeStep entry={code} state={shown} onChange={() => change(shown.channel)} done={done} />
      ),
      answer: <CodeAnswer entry={code} onEmail={() => change("email")} done={done} />,
    };
  }
  return {
    title: t("signIn.profileTitle"),
    body: <PlayerStep entry={player} state={shown} />,
    answer: <PlayerAnswer entry={player} busy={done} />,
  };
}

/** The step on the page. After the last one it stays until the next screen is there, so nobody sees an empty page. */
function useShown(state: SignInState): Live {
  const last = useRef<SignInState>(state);
  if (state.step === "contact" || state.step === "code" || state.step === "profile")
    last.current = state;
  return last.current as Live;
}

/**
 * Sign-in (FR-106 to FR-110, FR-1705): a phone or an email with the terms, the code, and for a new player the
 * character. One lantern catches light with every step, before the gate that opens at the end. After it the card it was
 * opened from is there again.
 */
export default function SignInScreen() {
  const params = useLocalSearchParams();
  const signIn = useSignIn();
  const { state, dispatch } = signIn;
  const shown = useShown(state);
  const done = state.step === "done";
  const step = useStep(signIn, shown, done);
  const room = useSceneRoom("steps");
  const typing = useTyping();
  useGoOn(done, params);
  useForgets(params["ticket"]);

  const first = shown.step === "contact";
  // The round button and Android's Back are one way: also from a link at a cold start, where Back would leave the app.
  const goBack = useCallback(() => {
    if (first) leave();
    else dispatch({ type: "back" });
    return true;
  }, [first, dispatch]);
  useAndroidBack(goBack);

  if (state.step === "banned") return <BannedNotice notice={state.notice} onLeave={leave} />;
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: first }} />
      <Arrival
        title={step.title}
        back={() => void goBack()}
        scene={{
          room,
          picture: <GateScene room={room} />,
          folded: typing || shown.step === "profile",
          steps: { at: done ? ALL : LANTERNS[shown.step], of: ALL },
        }}
        footer={step.answer}
      >
        <Enter key={shown.step} style={s.body}>
          {step.body}
        </Enter>
      </Arrival>
    </>
  );
}

/** The gap in the answer of a step, and the room for the shadow of a button inside a part that folds. */
const [GAP, AIR] = [10, 12];

const s = StyleSheet.create({
  body: { gap: STEP_GAP },
  // A button that comes later brings its own gap, so nothing moves before it opens.
  later: { marginBottom: -GAP, marginHorizontal: -AIR },
  confirm: { paddingBottom: GAP, paddingHorizontal: AIR },
  // The room a thumb needs reaches into the gaps over and under the line, so the line stands as close as its words.
  sent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 6,
    marginVertical: -11,
  },
  // A long email takes a second line, so the way to change it stays on the page.
  contact: { fontSize: 17, lineHeight: 26, flexShrink: 1, minWidth: 0, textAlign: "center" },
  centre: { textAlign: "center" },
  others: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 12 },
});
