/**
 * A private link's token leaves the address as soon as its page has read it, and lives in this page's memory only. Whoever
 * comes back to that page, with the Back button or by changing the language, is shown the same link again from here: it
 * never stands in an address again, in a request or in anything a browser keeps.
 */
let held: Readonly<{ page: string; fragment: string }> | null = null;

/** What this page took out of its address. `page` is the address without its language. */
export function holdFragment(page: string, fragment: string): void {
  held = { page, fragment };
}

/** What the same page took out of its address before, or nothing. */
export function heldFragment(page: string): string {
  return held?.page === page ? held.fragment : "";
}

let ending: Readonly<{ token: string; state: unknown }> | null = null;

/** How the link ended on its page: the page shown once more would only find it used up. `undefined` forgets. */
export function keepEnding(token: string, state: unknown): void {
  ending = state === undefined ? null : { token, state };
}

/** How this link ended when its page was open before, or undefined when it has not. */
export function endingOf<State>(token: string | undefined): State | undefined {
  return ending !== null && ending.token === token ? (ending.state as State) : undefined;
}
