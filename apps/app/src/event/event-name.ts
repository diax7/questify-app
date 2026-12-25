import type { Language } from "@questify/shared";
import type { MyEvent } from "#src/event/launch.ts";

/** An event's name in the language, else in the other one, else its code. */
export function eventName(event: Pick<MyEvent, "name" | "joinCode">, language: Language): string {
  return event.name[language] ?? event.name[language === "ar" ? "en" : "ar"] ?? event.joinCode;
}
