import type { FontName } from "#src/theme/font-faces.ts";

/** Each static face contains the Latin and Arabic outlines, including shapes for mixed-language controls. */
export const FONT_FILES = {
  JournalHeading: require("#assets/journal/JournalHeading.ttf"),
  JournalBody: require("#assets/journal/JournalBody.ttf"),
  JournalLabel: require("#assets/journal/JournalLabel.ttf"),
} satisfies Record<FontName, unknown>;
