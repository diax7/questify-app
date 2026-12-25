/**
 * The places a legal text leaves open for a value: "{{CR_NUMBER}}". The drafts in `docs/legal/` name what is still
 * missing this way; a text with an open place is never published and never shown (console spec (f) 5).
 *
 * Both patterns are bounded, so a text of 100,000 characters is read once from start to end.
 */
const WHOLE = /\{\{\s{0,8}(\w{1,64})\s{0,8}\}\}/g;
const ANY = /\{\{(?:\s{0,8}(\w{1,64})\s{0,8}\}\}|(?=([^\n]{0,30})))/g;

/** Puts each given value in its places; a place without a value stays as it is. */
export function fillLegalPlaces(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(WHOLE, (place, name: string) =>
    Object.hasOwn(values, name) ? (values[name] ?? place) : place,
  );
}

/**
 * The places still open in a text, by name, each once and sorted. A broken one ("{{CR_NUMBER}") has no name, so it is
 * given as it stands, with the start of what follows it.
 */
export function openLegalPlaces(text: string): string[] {
  const found = new Set<string>();
  for (const [, name, rest = ""] of text.matchAll(ANY)) {
    found.add(name ?? `{{${rest.trimEnd()}`);
  }
  return [...found].sort();
}
