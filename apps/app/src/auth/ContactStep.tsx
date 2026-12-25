import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { Said } from "#src/auth/Said.tsx";
import { TermsAgain, TermsLinks } from "#src/auth/TermsLinks.tsx";
import { clockText } from "#src/auth/code-entry.ts";
import type { SignInState } from "#src/auth/sign-in-flow.ts";
import type { ContactEntry } from "#src/auth/use-sign-in.ts";
import type { Terms } from "#src/auth/use-terms.ts";
import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useTheme } from "#src/theme/theme.tsx";

type Contact = Extract<SignInState, { step: "contact" }>;

/**
 * The one field of the first step, large, with an example of what belongs in it. The step's title is its label. The
 * keyboard's own key only puts the keyboard away: the terms are accepted by the button that says so, and by nothing else.
 */
function ContactField({ entry, label }: Readonly<{ entry: ContactEntry; label: string }>) {
  const { theme, text } = useTheme();
  const { t } = useI18n();
  const [here, setHere] = useState(false);
  const phone = entry.channel === "phone";
  return (
    <TextInput
      key={entry.channel}
      accessibilityLabel={label}
      autoFocus
      onFocus={() => setHere(true)}
      onBlur={() => setHere(false)}
      value={entry.value}
      onChangeText={entry.type}
      returnKeyType="done"
      placeholder={t(phone ? "arrival.phoneExample" : "arrival.emailExample")}
      placeholderTextColor={theme.colors.textMuted}
      maxFontSizeMultiplier={1.5}
      keyboardType={phone ? "phone-pad" : "email-address"}
      textContentType={phone ? "telephoneNumber" : "emailAddress"}
      autoComplete={phone ? "tel" : "email"}
      autoCapitalize="none"
      autoCorrect={false}
      style={[s.field, phone && s.number, here && s.here, { fontFamily: text.label.fontFamily }]}
    />
  );
}

export function ContactStep({
  entry,
  state,
  title,
}: Readonly<{ entry: ContactEntry; state: Contact; title: string }>) {
  const { t, language } = useI18n();
  const phone = entry.channel === "phone";
  return (
    <>
      <ContactField entry={entry} label={title} />
      <Said words={state.problem?.[language]} />
      <Button
        kind={state.offerEmail ? "quiet" : "text"}
        label={t(phone ? "signIn.useEmail" : "signIn.usePhone")}
        disabled={entry.busy}
        onPress={entry.change}
      />
    </>
  );
}

/** One tap accepts the terms and asks for the code (R12). Without the terms there is nothing to accept: they load again. */
export function ContactAnswer({ entry, terms }: Readonly<{ entry: ContactEntry; terms: Terms }>) {
  const { t } = useI18n();
  if (terms.failed) return <TermsAgain read={terms.read} />;
  return (
    <>
      <TermsLinks />
      <Button
        label={
          entry.waits > 0
            ? t("arrival.sendIn", { time: clockText(entry.waits) })
            : t("arrival.acceptAndSend")
        }
        disabled={!entry.complete || entry.waits > 0}
        busy={entry.busy}
        onPress={entry.send}
      />
    </>
  );
}

const s = StyleSheet.create({
  field: {
    minHeight: 60,
    fontSize: 20,
    borderWidth: 1.5,
    borderColor: c.edge,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: c.ink,
    backgroundColor: c.ivory,
    textAlign: "center",
    writingDirection: "ltr",
  },
  number: { fontSize: 24, letterSpacing: 1 },
  here: { borderColor: c.pine, borderWidth: 2 },
});
