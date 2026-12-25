import { describe, expect, it } from "vitest";
import { promoEmail } from "#src/auth/email/promo";

const optOutFor = (language: string) => `https://questify.nafes.com/${language}/opt-out?t=abc`;
const title = { ar: "عروض", en: "Offers" };

describe("promoEmail", () => {
  it("writes the shipped template with its stop link as the second link", () => {
    const body = {
      ar: "لدينا عرض جديد لك في كويستفاي.\n\nلإيقاف رسائل العروض: {optOutUrl}",
      en: "We have a new offer for you on Questify.\n\nTo stop offers: {optOutUrl}",
    };
    const { subject, text } = promoEmail({ title, body }, { optOutFor });
    expect(subject).toBe("عروض | Offers");
    expect(text).toBe(
      [
        "لدينا عرض جديد لك في كويستفاي.",
        "لإيقاف رسائل العروض: https://questify.nafes.com/ar/opt-out?t=abc",
        "",
        "We have a new offer for you on Questify.",
        "To stop offers: https://questify.nafes.com/en/opt-out?t=abc",
      ].join("\n"),
    );
  });

  it("always has the stop link, with words of its own when the text gives none", () => {
    const body = { ar: "عرض\n{optOutUrl}", en: "An offer <b>today</b>" };
    const { text, html } = promoEmail({ title, body }, { optOutFor, lang: "en" });
    expect(text).toBe(
      [
        "An offer <b>today</b>",
        "Stop offers: https://questify.nafes.com/en/opt-out?t=abc",
        "",
        "عرض",
        "إيقاف العروض: https://questify.nafes.com/ar/opt-out?t=abc",
      ].join("\n"),
    );
    expect(html).toContain("An offer &lt;b&gt;today&lt;/b&gt;");
    expect(html).not.toContain("{optOutUrl}");
  });
});
