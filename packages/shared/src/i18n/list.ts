import type { Language } from "./digits";

/** Names or short phrases in one line, parted by the language's own comma: «الدمام، جدة» and "Dammam, Jeddah". */
export const joinList = (items: readonly string[], language: Language): string =>
  items.join(language === "ar" ? "، " : ", ");
