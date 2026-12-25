import { describe, expect, it } from "vitest";
import { returnPath, signInPath } from "#src/lib/return-path.ts";

const ID = "7c57b3fb-db03-4ecd-9d13-0e18c56ed62c";

describe("the page to come back to after signing in", () => {
  it.each([
    "/en/console",
    "/en/console/health",
    `/en/console/reports/chat_message/${ID}`,
    "/en/console/activation?view=addons",
    `/en/organizers/${ID}/events/${ID}/quests?show=paused&q=%D9%85%D9%87%D9%85%D8%A9`,
    // What a search box writes: a space becomes `+`, and `*` stays as it is.
    `/en/organizers/${ID}/events?${new URLSearchParams({ q: "lantern walk 5*" }).toString()}`,
    `/en/organizers/${ID}/events/${ID}/quests?${new URLSearchParams({ q: "مهمة الفانوس الأول عند بوابة السوق القديم" }).toString()}`,
    "/en/organizers/new",
    "/en/account",
    "/en/account?tab=",
  ])("takes %s", (page) => {
    expect(returnPath(page, "en")).toBe(page);
  });

  it("opens the page in the language the person signed in with", () => {
    expect(returnPath("/ar/console/players", "en")).toBe("/en/console/players");
    expect(returnPath("/en/console?view=addons", "ar")).toBe("/ar/console?view=addons");
  });

  it.each([
    ["is too long", `/en/console/words?q=${"a".repeat(1000)}`, "/en/console/words"],
    ["holds an address", "/en/console?to=https://example.com", "/en/console"],
    ["holds a line of its own", "/en/console?q=1\n//example.com", "/en/console"],
    ["has no names", "/en/account?//example.com", "/en/account"],
    ["is empty", "/en/account?", "/en/account"],
  ])("opens the page without its query when that %s", (_what, page, path) => {
    expect(returnPath(page, "en")).toBe(path);
  });

  it.each([
    ["another site", "https://example.com/en/console"],
    ["another site without its scheme", "//example.com/en/console"],
    ["another site behind a backslash", "/\\example.com/en/console"],
    ["another site inside a page's path", "/en/console//example.com"],
    ["another site after a user name", "/en/console@example.com"],
    ["a script", "javascript:alert(1)"],
    ["a step out of the console", "/en/console/../play"],
    ["a hidden step out of the console", "/en/console/%2e%2e/play"],
    ["a hidden second address", "/en/console?x=1#//example.com"],
    ["a new line", "/en/console\n/evil"],
    ["a new line at the end", "/en/console\n"],
    ["a tab", "/en/\tconsole"],
    ["the sign-in page itself", "/en/sign-in"],
    ["a page that acts on a token", "/en/invite/abc"],
    ["the player app", "/play"],
    ["the home page", "/en"],
    ["a page without a language", "/console"],
    ["a language nobody has", "/fr/console"],
    ["a word that only starts like a page", "/en/consoles"],
    ["a very long path", `/en/console/${"a".repeat(1000)}`],
    ["nothing", ""],
    ["no text", undefined],
    ["several addresses", ["/en/console", "/en/account"]],
  ])("does not take %s", (_what, page) => {
    expect(returnPath(page, "en")).toBeNull();
  });
});

describe("the address of the sign-in page", () => {
  it("is plain when there is nothing to say", () => {
    expect(signInPath("ar")).toBe("/ar/sign-in");
    expect(signInPath("en", { ended: false, from: null })).toBe("/en/sign-in");
  });

  it("says that the session ended and where to go next", () => {
    const address = signInPath("en", { ended: true, from: "/ar/console/activation?view=addons" });
    const query = new URL(address, "https://questify.example").searchParams;
    expect([...query]).toEqual([
      ["ended", "1"],
      ["next", "/en/console/activation?view=addons"],
    ]);
    expect(returnPath(query.get("next"), "en")).toBe("/en/console/activation?view=addons");
  });

  it("leaves out a page nobody is sent back to", () => {
    expect(signInPath("en", { ended: true, from: "/en" })).toBe("/en/sign-in?ended=1");
    expect(signInPath("en", { from: "//example.com" })).toBe("/en/sign-in");
  });
});
