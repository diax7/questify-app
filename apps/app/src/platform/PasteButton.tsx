import { EXPEDITION as c } from "@questify/shared";
import { ClipboardPasteButton, isPasteButtonAvailable } from "expo-clipboard";
import { StyleSheet } from "react-native";

/**
 * The iPhone's own paste button (iOS 16 and later): the system draws it in the phone's language and asks no question,
 * and the app gets the text only by that tap. Nothing at all on a phone without it.
 */
export function PasteButton({ onText }: Readonly<{ onText: (text: string) => void }>) {
  if (!isPasteButtonAvailable) return null;
  return (
    <ClipboardPasteButton
      acceptedContentTypes={["plain-text"]}
      backgroundColor={c.leather}
      foregroundColor={c.cream}
      cornerStyle="large"
      onPress={(data) => (data.type === "text" ? onText(data.text) : undefined)}
      style={s.button}
    />
  );
}

const s = StyleSheet.create({ button: { width: "100%", height: 48 } });
