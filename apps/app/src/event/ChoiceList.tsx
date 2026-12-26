import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useEventIdOrNull } from "#src/event/EventContext.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import type { PlayChoice } from "#src/event/plays.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { sounds } from "#src/platform/sound.ts";

/** How a choice stands: not taken, taken, or shown right or wrong once the answer is known (FR-209). */
type Look = "open" | "chosen" | "right" | "wrong";

type Marks = Readonly<{ right: string; wrong: string | null }>;

const lookOf = (id: string, chosen: boolean, marks: Marks | undefined): Look => {
  if (marks?.right === id) return "right";
  if (marks?.wrong === id) return "wrong";
  return chosen ? "chosen" : "open";
};

const SIGN: Readonly<Record<Exclude<Look, "open">, LineIcon>> = {
  chosen: "checkmark-circle",
  right: "checkmark-circle",
  wrong: "close-circle",
};

/** The ring a choice is ticked in, round for one of them and square for several. */
function Sign({ look, square }: Readonly<{ look: Look; square: boolean }>) {
  if (look === "open") return <View style={[s.ring, square && s.square]} />;
  return (
    <Ionicons
      name={square && look === "chosen" ? "checkbox" : SIGN[look]}
      size={24}
      color={look === "wrong" ? c.error : c.pine}
      aria-hidden
    />
  );
}

function Choice({
  choice,
  look,
  several,
  locked,
  faded,
  onPress,
}: Readonly<{
  choice: PlayChoice;
  look: Look;
  several: boolean;
  locked: boolean;
  /** The answer is known, and it is none of its business. */
  faded: boolean;
  onPress: () => void;
}>) {
  const { language } = useI18n();
  const eventId = useEventIdOrNull();
  const label = textIn(choice.text, language);
  return (
    <Pressable
      accessibilityRole={several ? "checkbox" : "radio"}
      aria-checked={look !== "open"}
      disabled={locked}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.choice, s[look], faded && s.faded, pressed && s.pressed]}
    >
      {choice.image === undefined ? null : (
        <OrganizerImage
          eventId={eventId}
          imageId={choice.image}
          label={label}
          size="small"
          style={s.image}
          resizeMode="contain"
        />
      )}
      <AppText variant="label" style={s.text}>
        {label}
      </AppText>
      <Sign look={look} square={several} />
    </Pressable>
  );
}

/**
 * A vote's options, or the choices of a question, one under the other. `chosen` holds what is taken: one, or several with
 * `several` (a live poll, FR-240). `marks` shows which was right and which was not; nothing can be pressed then.
 */
export function ChoiceList({
  label,
  choices,
  chosen,
  several = false,
  disabled = false,
  marks,
  onChoose = () => undefined,
}: Readonly<{
  /** The question, where several stand on one page. */
  label?: string;
  choices: readonly PlayChoice[];
  chosen: readonly string[];
  several?: boolean;
  disabled?: boolean;
  marks?: Marks;
  onChoose?: (id: string) => void;
}>) {
  return (
    <View
      accessibilityRole={several ? "list" : "radiogroup"}
      accessibilityLabel={label}
      style={s.list}
    >
      {choices.map((choice) => {
        const look = lookOf(choice.id, chosen.includes(choice.id), marks);
        return (
          <Choice
            key={choice.id}
            choice={choice}
            look={look}
            several={several}
            locked={disabled || marks !== undefined}
            faded={marks !== undefined && look === "open"}
            onPress={() => onChoose(choice.id)}
          />
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  list: { gap: 10 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 2,
    backgroundColor: c.ivory,
  },
  open: { borderColor: c.rule },
  chosen: { borderColor: c.pine, backgroundColor: "#EDF0DE" },
  right: { borderColor: c.pine, backgroundColor: "#E1EDD9" },
  wrong: { borderColor: c.error, backgroundColor: "#F9E4DA" },
  faded: { opacity: 0.55 },
  pressed: { transform: [{ scale: 0.985 }] },
  image: { width: 44, height: 44, borderRadius: 10 },
  text: { flex: 1, fontSize: 16, lineHeight: 24 },
  ring: { width: 22, height: 22, margin: 1, borderRadius: 11, borderWidth: 2, borderColor: c.rule },
  square: { borderRadius: 6 },
});
