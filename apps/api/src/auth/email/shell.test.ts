import { describe, expect, it } from "vitest";
import { line, mail, type Mail } from "#src/auth/email/shell";
import { EMAIL_CODE, EMAIL_ORIGIN, everyEmail } from "#test/support/every-email";

const HOSTILE = `"><a href=//x.test><img src=x onerror=alert(1)>'&amp;`;
const LINK = "https://app.questify.test/en/invite#token=abc";

const simple: Mail = {
  ar: { subject: "عنوان", lines: ["سطر"] },
  en: { subject: "Subject", lines: ["Line"] },
};

/** The addresses an HTML copy links to, with the entities of an attribute read back. */
const linksOf = (html: string): string[] =>
  [...html.matchAll(/href="([^"]*)"/g)].map(([, address = ""]) => address.replaceAll("&amp;", "&"));

/** What a mail app shows of an HTML copy: no tags, entities read back. */
const shownBy = (html: string): string =>
  html
    .replace(/<head>.*<\/head>/s, "")
    .replace(/<[^>]*>/g, "\n")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

/** Tags that were opened and never closed, or closed out of order. */
function unbalanced(html: string): string[] {
  const open: string[] = [];
  const wrong: string[] = [];
  for (const [, slash, name = ""] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/g)) {
    if (name === "meta") continue;
    if (slash === "") open.push(name);
    else if (open.pop() !== name) wrong.push(name);
  }
  return [...wrong, ...open];
}

describe("mail", () => {
  it("puts Arabic first, and the reader's language first when it is known", () => {
    const usual = mail(simple);
    expect(usual.subject).toBe("عنوان | Subject");
    expect(usual.text).toBe("سطر\n\nLine");
    expect(usual.html.indexOf('dir="rtl" lang="ar"')).toBeLessThan(
      usual.html.indexOf('dir="ltr" lang="en"'),
    );
    expect(mail({ ...simple, lang: "ar" })).toEqual(usual);

    const english = mail({ ...simple, lang: "en" });
    expect(english.subject).toBe("Subject | عنوان");
    expect(english.text).toBe("Line\n\nسطر");
    expect(english.html).toContain('<html lang="en" dir="ltr">');
    expect(english.html.indexOf('dir="ltr" lang="en"')).toBeLessThan(
      english.html.indexOf('dir="rtl" lang="ar"'),
    );
  });

  it("writes each part in the order it is read, the full link in the text copy and a button in the HTML", () => {
    const { text, html } = mail({
      ...simple,
      code: "042917",
      en: {
        subject: "Subject",
        title: "Your code",
        lines: ["First.", line`Then "${"Najd"}".`],
        items: [{ title: "Quest", lines: ["Three"], url: `${LINK}1` }],
        action: { label: "Open it", url: `${LINK}2` },
        notes: ["Five."],
        second: { label: "Six", url: `${LINK}3` },
      },
    });
    expect(text.split("\n\n")[1]).toBe(
      [
        "First.",
        'Then "Najd".',
        "Your code: 042917",
        "- Quest",
        "  Three",
        `  ${LINK}1`,
        `Open it: ${LINK}2`,
        "Five.",
        `Six: ${LINK}3`,
      ].join("\n"),
    );
    const english = html.slice(html.indexOf('lang="en"'));
    const order = ["Your code", "First.", "Najd", "042917", "Quest", "Three", "Open it", "Five."];
    const places = [...order, "Six"].map((word) => english.indexOf(`${word}`));
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(places).not.toContain(-1);
    expect(linksOf(html)).toEqual([`${LINK}1`, `${LINK}2`, `${LINK}3`]);
    expect(shownBy(html)).not.toContain("https://");
  });

  it("shows a code big, spaced by style only and left to right, so it copies as six digits", () => {
    const { html } = mail({ ...simple, code: "042917" });
    const boxes = [...html.matchAll(/<td dir="ltr"[^>]*style="([^"]*)">042917<\/td>/g)];
    expect(boxes).toHaveLength(2);
    expect(boxes[0]?.[1]).toContain("700 32px/40px");
    expect(boxes[0]?.[1]).toContain("letter-spacing:8px");
  });

  it("escapes every word and keeps a value apart, without the marks that turn a text around", () => {
    const { text, html } = mail({
      ...simple,
      en: {
        subject: HOSTILE,
        lines: [HOSTILE, line`Join "${`Na\u202Ejd\r\nBcc: x${HOSTILE}`}" now`],
        action: { label: HOSTILE, url: `${LINK}&a='b"c` },
      },
    });
    expect(html).not.toContain("<img");
    expect(linksOf(html)).toEqual([`${LINK}&a=&#39;b&quot;c`]);
    expect(unbalanced(html)).toEqual([]);
    expect(html).toContain("<bdi>NajdBcc: x&quot;&gt;&lt;a href=//x.test&gt;");
    expect(shownBy(html).split(HOSTILE)).toHaveLength(5);
    expect(text).toContain(`Join "NajdBcc: x${HOSTILE}" now`);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "mailto:a@b.test",
    "/en/invite#token=abc",
    "x",
    "",
    "https://app.questify.test/a b",
    "https://app.questify.test/a\nb",
  ])("refuses a link that is not one http or https address (%#), without repeating it", (url) => {
    for (const half of [
      { action: { label: "Open", url } },
      { second: { label: "Open", url } },
      { items: [{ title: "Open", lines: [], url }] },
    ]) {
      expect(() => mail({ ...simple, en: { subject: "Subject", ...half } })).toThrow(
        /^An email link must be an http or https address\.$/,
      );
    }
  });

  it("takes the plain http address of a computer at home, which the settings allow for development", () => {
    const url = "http://localhost:3000/en/sign-in";
    const { html } = mail({ ...simple, en: { subject: "S", action: { label: "Open", url } } });
    expect(linksOf(html)).toEqual([url]);
  });
});

const PLACES = { name: "Najd Events", email: "jane@example.test" } as const;
const names = Object.keys(everyEmail(PLACES));

describe("every email the API writes", () => {
  it("is one of 35", () => {
    expect(names).toHaveLength(35);
  });

  it.each(names)("%s: both languages, whole, and nothing from anywhere else", (key) => {
    for (const lang of [undefined, "en"] as const) {
      const input = { name: HOSTILE, email: PLACES.email, ...(lang === undefined ? {} : { lang }) };
      const { subject, text, html } = everyEmail(input)[key] ?? { subject: "", text: "", html: "" };
      expect(subject).toMatch(/[\u0600-\u06FF].* \| |\| .*[\u0600-\u06FF]/);
      expect(html).toContain('dir="rtl" lang="ar"');
      expect(html).toContain('dir="ltr" lang="en"');
      expect(unbalanced(html)).toEqual([]);
      // No picture, script, form, font or style sheet: only inline styles without an address in them.
      const tags = (html.match(/<[^>]*>/g) ?? []).join("\n");
      expect(tags).not.toMatch(/<(?:img|script|form|link|style|iframe|svg|object|input)\b/i);
      expect(tags).not.toMatch(/url\(|@import|\ssrc=|\son[a-z]+=/i);
      const links = linksOf(html);
      expect(html.split("http")).toHaveLength(links.length + 1);
      for (const link of links) {
        expect(link).toMatch(
          /^https:\/\/(?:app\.questify\.test\/(?:ar|en)\/|questify\.nafes\.com\/(?:ar|en)\/contact$)/,
        );
        expect(text).toContain(link);
      }
      expect(`${subject}\n${text}`).not.toMatch(/[٠-٩]|\{\w+\}|undefined|null|NaN/);
      expect(text).not.toContain("<bdi>");
    }
  });

  it.each(names)("%s: each half opens its own language's pages", (key) => {
    const { html } = everyEmail(PLACES)[key] ?? { html: "" };
    const [arabic = "", english = ""] = html.split('dir="ltr" lang="en"');
    expect(english).not.toBe("");
    expect(linksOf(arabic).filter((link) => !link.includes("/ar/"))).toEqual([]);
    expect(linksOf(english).filter((link) => !link.includes("/en/"))).toEqual([]);
    expect(linksOf(arabic)).toHaveLength(linksOf(english).length);
  });

  it("shows a code or a button, never a long address in a sentence", () => {
    for (const [key, { text, html }] of Object.entries(everyEmail(PLACES))) {
      const shown = shownBy(html);
      expect(shown, key).not.toContain(EMAIL_ORIGIN);
      const coded = shown.includes(EMAIL_CODE);
      const buttons = [...html.matchAll(/display:inline-block;padding:13px 26px/g)].length;
      expect(coded || buttons === 2 || key === "newSignIn" || key === "promo", key).toBe(true);
      // Tests and people alike take the first six digits of the text for the code.
      if (coded) expect(/[0-9]{6}/.exec(text)?.[0], key).toBe(EMAIL_CODE);
    }
  });
});
