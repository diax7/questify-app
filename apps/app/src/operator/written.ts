import { isolatedName } from "#src/event/full-name.ts";

/** What a person wrote: every line runs the way its own words do, also on a page in the other language. */
export const written = (text: string): string => text.split("\n").map(isolatedName).join("\n");
