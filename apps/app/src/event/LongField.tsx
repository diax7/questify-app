import { formatNumber } from "@questify/shared";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Field } from "#src/components/Controls.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** What keeps a field in view while it grows with its text: on the field itself, and `box` around it. */
function useGrowing() {
  const bring = useBring();
  const box = useRef<View>(null);
  const typed = useRef(false);
  const enter = (here: boolean) => () => {
    typed.current = here;
  };
  const follow = () => {
    if (typed.current && box.current !== null) bring(box.current, "whole");
  };
  return { box, on: { onFocus: enter(true), onBlur: enter(false), onContentSizeChange: follow } };
}

/** A text of several lines, with how much of its room is used. */
export function LongField({
  label,
  info,
  value,
  max,
  disabled,
  low = false,
  onChange,
}: Readonly<{
  label: string;
  /** Behind an info button beside the label. */
  info?: string;
  value: string;
  max: number;
  disabled: boolean;
  /** For words that go with something else, such as a photo's caption. */
  low?: boolean;
  onChange: (text: string) => void;
}>) {
  const { t, language } = useI18n();
  const { box, on } = useGrowing();
  return (
    <View ref={box} collapsable={false} style={s.field}>
      <Field
        {...on}
        label={label}
        {...(info === undefined ? {} : { info })}
        value={value}
        editable={!disabled}
        multiline
        maxLength={max}
        // What was typed before a limit became lower, as a photo's caption has, is cut as well.
        onChangeText={(text) => onChange(text.slice(0, max))}
        style={[s.box, low && s.low]}
      />
      <AppText muted style={s.counter}>
        {t("submission.counter", {
          count: formatNumber(value.trim().length, language),
          max: formatNumber(max, language),
        })}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  field: { gap: 4 },
  box: { minHeight: 104, paddingTop: 12, textAlignVertical: "top" },
  low: { minHeight: 68 },
  counter: { alignSelf: "flex-end", fontSize: 13, lineHeight: 20 },
});
