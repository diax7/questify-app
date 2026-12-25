import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import { Platform, Pressable, StyleSheet, Switch, View } from "react-native";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

type SwitchProps = Readonly<{
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}>;

/** The browser colours the knob of a switch that is on by itself, in a green that is not ours. */
const KNOB = { thumbColor: c.ivory, activeThumbColor: c.ivory };

/**
 * The switch at the end of a `Row`. `label` is the row's title: so it never rests on its colour alone. A finger has 48 by
 * 48 for it, a square behind the switch that only fingers know; the info button beside the title stays outside of it.
 */
export const RowSwitch = ({
  label,
  on,
  disabled = false,
  onChange,
}: SwitchProps & Readonly<{ label: string }>) => (
  <View style={[s.reach, Platform.OS === "web" && s.over]}>
    <Pressable
      accessible={false}
      tabIndex={-1}
      aria-hidden
      disabled={disabled}
      onPress={() => onChange(!on)}
      style={StyleSheet.absoluteFill}
    />
    <Switch
      accessibilityLabel={label}
      value={on}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ false: c.rule, true: c.pine }}
      {...KNOB}
    />
  </View>
);

type Props = SwitchProps &
  Readonly<{
    title: MessageKey;
    /** What it carries, behind an info button (ADR-370); a name that says it all has none. */
    about?: MessageKey;
  }>;

/** One setting with a switch, alone on its surface. Several that belong together are `Row`s in `Rows` with `RowSwitch`. */
export function SwitchRow({ title, about, ...turned }: Props) {
  const { t } = useI18n();
  return (
    <Rows>
      <Row
        title={t(title)}
        info={about === undefined ? undefined : t(about)}
        end={<RowSwitch label={t(title)} {...turned} />}
      />
    </Rows>
  );
}

const s = StyleSheet.create({
  reach: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  // The browser's switch is smaller: what the square has more goes over the edges and takes no room from the words.
  over: { marginHorizontal: -4, marginVertical: -2 },
});
