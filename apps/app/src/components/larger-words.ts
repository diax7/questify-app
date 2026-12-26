import { StyleSheet, type StyleProp, type TextStyle } from "react-native";

type Limit = number | null | undefined;

/** How many times its own size a text is drawn: what the phone's setting asks for, up to the limit of the text. */
export const timesOwnSize = (fontScale: number, most: Limit): number =>
  most === null || most === undefined || most < 1 ? fontScale : Math.min(fontScale, most);

/**
 * A text for larger letters, drawn by the app. From Android 14 the phone lets small letters grow more than large ones, and
 * counts the height of a line as a large letter: at 1.3 a line of 15 on 22 becomes 19.5 on 25, and the feet of ح and ج are
 * cut off. Here letters and line grow together, as on an iPhone and in a browser.
 */
export function largerWords(style: StyleProp<TextStyle>, times: number): TextStyle {
  const flat = StyleSheet.flatten(style);
  const { fontSize, lineHeight, letterSpacing } = flat;
  return {
    ...flat,
    ...(fontSize === undefined ? null : { fontSize: fontSize * times }),
    ...(lineHeight === undefined ? null : { lineHeight: lineHeight * times }),
    ...(letterSpacing === undefined ? null : { letterSpacing: letterSpacing * times }),
  };
}

/** The style of a text at the phone's own letter size, and who draws larger letters: the app, or nobody at the usual size. */
export const wordsAt = (fontScale: number, most: Limit, style: StyleProp<TextStyle>) =>
  fontScale > 1
    ? { allowFontScaling: false, style: largerWords(style, timesOwnSize(fontScale, most)) }
    : { style };
