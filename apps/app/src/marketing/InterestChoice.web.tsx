import { EXPEDITION as c } from "@questify/shared";
import { CHIP, type InterestChoiceProps } from "#src/marketing/interest-choice.ts";
import { useTheme } from "#src/theme/theme.tsx";

/** Keep native form semantics, including the Space key and the visible browser focus ring. */
export function Choice({ label, chosen, disabled, onPress }: InterestChoiceProps) {
  const { text } = useTheme();
  return (
    <label
      style={{
        fontFamily: text.label.fontFamily,
        fontSize: 15,
        lineHeight: "24px",
        minHeight: CHIP.height,
        flexGrow: 1,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: CHIP.gap,
        padding: `4px ${CHIP.sides}px`,
        border: `${CHIP.line}px solid ${chosen ? c.pine : c.rule}`,
        backgroundColor: chosen ? CHIP.chosen : c.ivory,
        color: c.ink,
        borderRadius: CHIP.radius,
        opacity: disabled && !chosen ? CHIP.resting : 1,
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={chosen}
        disabled={disabled}
        onChange={onPress}
        style={{ width: 18, height: 18, flexShrink: 0, margin: 0, accentColor: c.pine }}
      />
      {label}
    </label>
  );
}
