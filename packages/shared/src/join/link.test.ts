import { describe, expect, it } from "vitest";
import { JOIN_LINK_HOSTS, calendarLink, joinLink, parseJoinLink } from "#src/join/link";

describe("parseJoinLink", () => {
  it("reads a bare code in any case, trimmed", () => {
    expect(parseJoinLink("  abc234 ")).toBe("ABC234");
    expect(parseJoinLink("ABCD")).toBe("ABCD");
    expect(parseJoinLink("ABCDEFGHJKMN")).toBe("ABCDEFGHJKMN");
  });

  it("reads the code from a join link on a Questify host, in either language", () => {
    for (const host of JOIN_LINK_HOSTS) {
      expect(parseJoinLink(`https://${host}/ar/e/abc234`)).toBe("ABC234");
      expect(parseJoinLink(`https://${host}/en/e/ABC234/`)).toBe("ABC234");
      expect(parseJoinLink(`https://${host}/en/e/ABC234?utm=poster#top`)).toBe("ABC234");
    }
  });

  it("reads the code from the address of the event's rules as well", () => {
    for (const host of JOIN_LINK_HOSTS) {
      expect(parseJoinLink(`https://${host}/ar/e/abc234/rules`)).toBe("ABC234");
      expect(parseJoinLink(`https://${host}/en/e/ABC234/rules/?utm=poster`)).toBe("ABC234");
    }
  });

  it("accepts only the exact additional web origin for pasted event links", () => {
    const origin = "http://localhost:3297";
    expect(parseJoinLink(origin + "/ar/e/lantern?utm=poster", origin)).toBe("LANTERN");
    expect(parseJoinLink(origin + "/ar/e/lantern")).toBeNull();
    for (const text of [
      "http://localhost:3298/en/e/ABCD",
      "https://localhost:3297/en/e/ABCD",
      "http://localhost:3297/en/q/ABCD",
      "http://user@localhost:3297/en/e/ABCD",
      "http://localhost:3297.evil.test/en/e/ABCD",
    ]) {
      expect(parseJoinLink(text, origin)).toBeNull();
    }
  });

  it("makes links it reads back", () => {
    expect(parseJoinLink(joinLink("ABC234", "ar"))).toBe("ABC234");
    expect(joinLink("ABC234", "en")).toBe("https://questify.nafes.com/en/e/ABC234");
  });

  it("makes the calendar file's link on the same host, and does not take it for an invitation", () => {
    expect(calendarLink("ABC234", "ar")).toBe("https://questify.nafes.com/ar/calendar/ABC234");
    expect(parseJoinLink(calendarLink("ABC234", "en"))).toBeNull();
  });

  it("builds links on questify.nafes.com and still reads the old questify.sa ones (ADR-838)", () => {
    expect(JOIN_LINK_HOSTS[0]).toBe("questify.nafes.com");
    expect(JOIN_LINK_HOSTS).toEqual(["questify.nafes.com", "questify.sa", "www.questify.sa"]);
    expect(parseJoinLink("https://questify.sa/ar/e/NAJD1")).toBe("NAJD1");
    expect(parseJoinLink("https://www.questify.sa/en/e/NAJD1")).toBe("NAJD1");
    expect(parseJoinLink("https://questify.nafes.com.evil.test/ar/e/NAJD1")).toBeNull();
  });

  it("is not a Questify join code otherwise", () => {
    for (const text of [
      "",
      "abc",
      "ABCDEFGHJKMNP",
      "ABC-234",
      "http://questify.sa/ar/e/ABC234",
      "https://questify.sa.evil.test/ar/e/ABC234",
      "https://evil.test/ar/e/ABC234",
      "https://questify.sa/fr/e/ABC234",
      "https://questify.sa/ar/q/ABC234",
      "https://questify.sa/ar/e/ABC234/more",
      "https://questify.sa/ar/e/ABC234/rules/more",
      "https://questify.sa/ar/e/ABC234/rulesx",
      "https://questify.sa/ar/e/ABC234/RULES",
      "https://questify.sa/x/ar/e/ABC234",
      "https://questify.sa/ar/e/AB",
      "https://user@questify.sa:8443/ar/e/ABC234x!",
      "not a url at all",
    ]) {
      expect(parseJoinLink(text), text).toBeNull();
    }
  });

  it("never throws and answers only a valid code, for any text", () => {
    const alphabet = "AZaz09-_/.:?#@ %ابت\u0000https://questify.sa/ar/e/";
    for (let round = 0; round < 2000; round += 1) {
      const length = (round * 7) % 40;
      let text = "";
      for (let i = 0; i < length; i += 1) {
        text += alphabet[(round * 31 + i * 17) % alphabet.length];
      }
      const code = parseJoinLink(text);
      expect(code === null || /^[A-Z0-9]{4,12}$/.test(code), text).toBe(true);
    }
  });
});
