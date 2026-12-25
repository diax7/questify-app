import { describe, expect, it } from "vitest";
import { routeForIncoming } from "#src/join/deep-link.ts";

const TOKEN = "a".repeat(50);
const SHORT_TOKEN = "a".repeat(49);

describe("routeForIncoming", () => {
  it.each([
    // An operator invite: the path alone, or the app link, with exactly 50 token characters.
    [`operator-invite/${TOKEN}`, `/operator-invite/${TOKEN}`],
    [`/operator-invite/${TOKEN}`, `/operator-invite/${TOKEN}`],
    [`questify://operator-invite/${TOKEN}`, `/operator-invite/${TOKEN}`],
    [`https://questify.sa/en/op#${TOKEN}`, `/operator-invite/${TOKEN}`],
    [`/operator-invite/${SHORT_TOKEN}`, "/"],
    [`/operator-invite/${TOKEN}a`, "/"],
    [`/operator-invite/${TOKEN}/`, "/"],
    // The dashboard address without a language segment is not an invite and not a join link.
    [`https://app.questify.sa/op#${TOKEN}`, "/"],
    [`https://app.questify.sa/op#invite=${TOKEN}`, "/"],
    // A join link as a full https URL: the code is upper-cased, a query or fragment is dropped.
    ["https://questify.nafes.com/en/e/ABCD", "/join/ABCD?via=link"],
    ["https://questify.nafes.com/ar/e/ABCD2345?x=1", "/join/ABCD2345?via=link"],
    // Links printed before ADR-838 name questify.sa and still open the join card.
    ["https://questify.sa/en/e/ABCD", "/join/ABCD?via=link"],
    ["https://www.questify.sa/en/e/ABCD", "/join/ABCD?via=link"],
    ["https://questify.sa/ar/e/ABCD2345?x=1", "/join/ABCD2345?via=link"],
    ["https://questify.sa/ar/e/ABCD2345#frag", "/join/ABCD2345?via=link"],
    ["https://questify.sa/en/e/abc234", "/join/ABC234?via=link"],
    // A join link as its path alone.
    ["/en/e/abcd", "/join/ABCD?via=link"],
    ["/ar/e/AbCd12/", "/join/ABCD12?via=link"],
    ["/ar/e/AbCd12?via=x", "/join/ABCD12?via=link"],
    ["/ar/e/AbCd12#x", "/join/ABCD12?via=link"],
    // Every address the phones' systems open the app with: the site's `/{language}/e/` pages and the app's own scheme.
    ["https://questify.nafes.com/en/e/LANTERN", "/join/LANTERN?via=link"],
    ["https://questify.nafes.com/ar/e/LANTERN", "/join/LANTERN?via=link"],
    ["https://questify.nafes.com/en/e/LANTERN/rules", "/join/LANTERN?via=link&show=rules"],
    ["https://questify.nafes.com/ar/e/LANTERN/rules?x=1", "/join/LANTERN?via=link&show=rules"],
    ["questify://en/e/LANTERN", "/join/LANTERN?via=link"],
    ["questify://ar/e/lantern", "/join/LANTERN?via=link"],
    ["questify://en/e/LANTERN/rules", "/join/LANTERN?via=link&show=rules"],
    ["questify://ar/e/LANTERN/rules/?x=1#top", "/join/LANTERN?via=link&show=rules"],
    ["questify:///en/e/LANTERN", "/join/LANTERN?via=link"],
    ["/ar/e/LANTERN/rules", "/join/LANTERN?via=link&show=rules"],
    ["/ar/e/LANTERN?next=/rules", "/join/LANTERN?via=link"],
    // The QR code of a rehearsal, read by the phone's own camera: the whole address, or its path alone.
    ["questify://rehearsal/K7PM-2QXA", "/join/K7PM-2QXA?via=link"],
    ["questify://rehearsal/k7pm-2qxa", "/join/K7PM-2QXA?via=link"],
    ["questify:///rehearsal/K7PM-2QXA/", "/join/K7PM-2QXA?via=link"],
    ["/rehearsal/K7PM-2QXA", "/join/K7PM-2QXA?via=link"],
    ["rehearsal/K7PM-2QXA", "/join/K7PM-2QXA?via=link"],
    // Its code has one shape. By itself it is never read from a path, and no web address carries it.
    ["questify://rehearsal/K7PM2QXA", "/"],
    ["questify://rehearsal/K7PM-2QX0", "/"],
    ["questify://rehearsal/K7PM-2QXA/more", "/"],
    ["questify://rehearsal/", "/"],
    ["questify://K7PM-2QXA", "/"],
    ["/K7PM-2QXA", "/"],
    ["K7PM-2QXA", "/"],
    ["https://questify.nafes.com/rehearsal/K7PM-2QXA", "/"],
    ["other://rehearsal/K7PM-2QXA", "/"],
    // Only these pages: nothing deeper, nothing that looks like them, no other scheme.
    ["https://questify.nafes.com/en/e/LANTERN/rules/x", "/"],
    ["https://questify.nafes.com/en/e/LANTERN/rulesx", "/"],
    ["questify://en/e/LANTERN/more", "/"],
    ["questify://en/e/LANTERN/rules/x", "/"],
    ["questify://fr/e/LANTERN", "/"],
    ["questify://en/e/AB", "/"],
    ["questify://join/LANTERN", "/"],
    ["questify://LANTERN", "/"],
    ["questify:///", "/"],
    ["other://en/e/LANTERN", "/"],
    ["https://questify.nafes.com@evil.test/en/e/LANTERN", "/"],
    // Codes are 4 to 12 letters or digits.
    ["/ar/e/ABC", "/"],
    ["/ar/e/ABCDEFGHIJKL", "/join/ABCDEFGHIJKL?via=link"],
    ["/ar/e/ABCDEFGHIJKLM", "/"],
    // Not a join link: a wrong language, a short code, plain http, a bare code, another path or site.
    ["https://questify.sa/fr/e/ABCD", "/"],
    ["https://questify.sa/en/e/AB", "/"],
    ["http://questify.sa/en/e/ABCD", "/"],
    ["https://questify.nafes.com.evil.test/en/e/ABCD", "/"],
    ["/fr/e/ABCD", "/"],
    ["ABCD", "/"],
    ["/join/ABCD", "/"],
    ["https://example.com/other", "/"],
    ["https://example.com/en/e/ABCD", "/"],
    ["", "/"],
    ["/", "/"],
  ])("opens %j at %j", (incoming, route) => {
    expect(routeForIncoming(incoming)).toBe(route);
  });
});
