import type { MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { IDEA_ART } from "#src/art/meaning.ts";
import { CodeAnswer, CodeStep } from "#src/account/CodeStep.tsx";
import { OtherDevices } from "#src/account/OtherDevices.tsx";
import { useContact, type Contact } from "#src/account/use-contact.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { Button, Field, Problem } from "#src/components/Controls.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useAndroidBack } from "#src/platform/use-android-back.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

const ACCOUNT = "/settings/account";
const LTR = { writingDirection: "ltr", textAlign: "left" } as const;

const TITLES = {
  phone: { add: "account.addPhone", change: "account.changePhone" },
  email: { add: "account.addEmail", change: "account.changeEmail" },
} as const satisfies Record<Channel, Record<"add" | "change", MessageKey>>;

function NewValue({ channel, value, setValue, send }: Contact & Readonly<{ channel: Channel }>) {
  const { t } = useI18n();
  const phone = channel === "phone";
  return (
    <Field
      autoFocus
      label={t(phone ? "account.newPhone" : "account.newEmail")}
      value={value}
      onChangeText={setValue}
      onSubmitEditing={() => (value.trim() === "" ? undefined : send())}
      keyboardType={phone ? "phone-pad" : "email-address"}
      autoComplete={phone ? "tel" : "email"}
      autoCapitalize="none"
      autoCorrect={false}
      style={LTR}
    />
  );
}

function leave(): void {
  if (router.canGoBack()) router.back();
  else router.replace(ACCOUNT);
}

/**
 * From the code Back goes to the value, which may have been mistyped; from there it leaves. While the code is checked it
 * waits: that answer may be the change itself.
 */
function useBack({ state, back, code }: Contact) {
  const inCode = state.step === "code";
  const checks = code.busy;
  const toValue = useCallback(() => {
    if (!checks) back();
  }, [checks, back]);
  useAndroidBack(
    useCallback(() => {
      if (inCode) toValue();
      return inCode;
    }, [inCode, toValue]),
  );
  return inCode ? toValue : leave;
}

function Own({ me, channel }: Readonly<{ me: Me; channel: Channel }>) {
  const { t } = useI18n();
  const contact = useContact(channel);
  const { state, value, busy, code, send } = contact;
  // The page is named after the account as it was when it opened: after the change, "Change" would mislead.
  const [way] = useState<"add" | "change">(me.identifiers[channel] === null ? "add" : "change");
  const page = { title: t(TITLES[channel][way]), back: useBack(contact), scroll: true } as const;
  switch (state.step) {
    case "enter":
      return (
        <Screen
          {...page}
          footer={
            <>
              <Problem problem={state.problem} />
              <Button
                label={t("signIn.sendCode")}
                disabled={value.trim() === ""}
                busy={busy}
                onPress={send}
              />
            </>
          }
        >
          <NewValue {...contact} channel={channel} />
        </Screen>
      );
    case "code":
      return (
        <Screen key="code" {...page} footer={<CodeAnswer code={code} />}>
          <CodeStep
            code={code}
            sentTo={state.contact}
            attemptsLeft={state.attemptsLeft}
            problem={state.problem}
          />
        </Screen>
      );
    case "done":
      return (
        <Screen key="done" {...page}>
          <StateView
            alert
            size="section"
            art={IDEA_ART.done}
            title={t(way === "add" ? "account.added" : "account.changed")}
          />
          <OtherDevices />
        </Screen>
      );
  }
}

/**
 * A new phone or email for the account, or the one it lacks (FR-125, FR-139). The code goes to the new value, and the
 * account changes only when it is entered.
 */
export function ContactScreen({ channel }: Readonly<{ channel: Channel }>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me !== undefined) return <Own key={channel} me={me} channel={channel} />;
  return (
    <Screen title={t("account.title")} back={ACCOUNT} scroll>
      <ProfileGate />
    </Screen>
  );
}
