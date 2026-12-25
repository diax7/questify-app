import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useRef, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { QuestOutcome } from "#src/event/QuestOutcome.tsx";
import type { Refusal } from "#src/event/use-refusal.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** After too many tries: until when, in the place of the button, which comes back by itself. */
function Wait({ span }: Readonly<{ span: string }>) {
  const { t } = useI18n();
  return (
    <View accessible accessibilityRole="alert" style={s.wait}>
      <Art name={IDEA_ART.time} size={26} />
      <AppText variant="label" style={s.words}>
        {t("moment.tryAgainIn", { span })}
      </AppText>
    </View>
  );
}

/**
 * The button that sends an answer, under why the last one paid nothing. What was answered stays as it is above them, and
 * the page moves just far enough to show all of it together.
 */
export function SendButton({
  refusal: { refused, wait },
  ...button
}: ComponentProps<typeof Button> & Readonly<{ refusal: Refusal }>) {
  const bring = useBring();
  const box = useRef<View>(null);
  const held = wait !== null;
  useEffect(() => {
    if (held || refused !== null) bring(box.current, "whole");
  }, [held, refused, bring]);
  return (
    <View ref={box} collapsable={false} style={s.box}>
      <QuestOutcome answer={refused} />
      {wait === null ? <Button {...button} /> : <Wait span={wait} />}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 14 },
  wait: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.disabled,
  },
  words: { flexShrink: 1, fontSize: 15, lineHeight: 22, color: c.shade },
});
