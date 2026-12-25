import { MESSAGES, parseJoinLink } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Button, Field, Problem } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { rehearsalIn } from "#src/join/rehearsal-link.ts";
import { PasteButton } from "#src/platform/PasteButton.tsx";
import { browser } from "#src/platform/browser.ts";

/** The code in what was typed or pasted: a join code, a join link, or the code of a rehearsal or its address. */
const codeIn = (text: string): string | null =>
  parseJoinLink(text, Platform.OS === "web" ? browser().location?.origin : undefined) ??
  rehearsalIn(text);

/**
 * The way in without a camera: a code or a link, typed, or pasted with the iPhone's own button (C-07). What is pasted
 * opens at once. `instead` puts the event in the place of this page, for one that nobody should come back to. `tried` is
 * a code that nobody has: it stands there marked, so a slip is seen and typed over, and it does not go out again as it is.
 */
export function CodeForm({
  instead = false,
  tried,
}: Readonly<{ instead?: boolean; tried?: string | undefined }>) {
  const { t } = useI18n();
  const [typed, setTyped] = useState(tried ?? "");
  const [wrong, setWrong] = useState(false);
  const ready = !["", tried].includes(typed.trim());
  const open = (text: string) => {
    const code = codeIn(text);
    setWrong(code === null);
    if (code === null) return;
    const card = {
      pathname: "/join/[code]",
      params: { code, via: text.includes("/") ? "link" : "code" },
    } as const;
    if (instead) router.replace(card);
    else router.push(card);
  };
  return (
    <View style={s.form}>
      <Field
        label={t("home.codeLabel")}
        value={typed}
        onChangeText={(text) => {
          setWrong(false);
          setTyped(text);
        }}
        onSubmitEditing={ready ? () => open(typed) : undefined}
        returnKeyType="go"
        autoFocus={tried !== undefined}
        selectTextOnFocus
        autoCapitalize="characters"
        autoCorrect={false}
        style={s.code}
      />
      <PasteButton
        onText={(text) => {
          setTyped(text.trim());
          open(text);
        }}
      />
      <Problem problem={wrong ? MESSAGES["home.notACode"] : null} />
      <Button label={t("home.open")} disabled={!ready} onPress={() => open(typed)} />
    </View>
  );
}

const s = StyleSheet.create({
  form: { alignSelf: "stretch", gap: 10 },
  code: { minHeight: 52, writingDirection: "ltr", textAlign: "left" },
});
