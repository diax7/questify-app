import { describe, expect, it } from "vitest";
import { DIGEST_LINES, teamAlertDigest, type AlertLine } from "#src/team-alerts/templates";

const NOW = new Date("2026-12-24T09:30:00Z");
const input = { origin: "https://console.test", now: NOW };
const report = {
  kind: "urgent_report",
  targetKind: "quest",
  targetId: "q-1",
  reports: 3,
  reasons: ["hateful", "spam"],
  dueAt: "2026-12-24T10:05:00Z",
  event: { ar: "ليالي نجد", en: "Najd Nights" },
  organizer: "Najd Events",
} as const satisfies AlertLine;

const many = (count: number): AlertLine[] => Array.from({ length: count }, () => report);

describe("teamAlertDigest", () => {
  it("says each alert in the console's words, with the page that handles it in each language", () => {
    const late = {
      ...report,
      targetKind: "username",
      targetId: "p-1",
      reports: 1,
      reasons: ["sexual"],
      dueAt: "2026-12-24T07:00:00Z",
      event: null,
      organizer: null,
    } as const;
    const dispute = { kind: "email_change_dispute", organizerId: "o-1", organizer: "Najd Events" };
    const digest = teamAlertDigest([report, late, dispute as AlertLine], input);
    expect(digest.subject).toBe("تنبيهات عاجلة للفريق: 3 | Questify team alerts: 3");
    expect(digest.text).toBe(
      [
        "- مهمة · بلاغات: 3",
        "  يحض على الكراهية، إزعاج أو إعلان",
        "  ليالي نجد · Najd Events",
        "  يُستحق خلال 35 د · 24 ديسمبر 2026، 13:05 بتوقيت الرياض",
        "  https://console.test/ar/console/reports/quest/q-1",
        "- اسم مستخدم · بلاغات: 1",
        "  محتوى جنسي",
        "  متأخر 3 س · 24 ديسمبر 2026، 10:00 بتوقيت الرياض",
        "  https://console.test/ar/console/reports/username/p-1",
        "- اعتراض على تغيير بريد الدخول",
        "  Najd Events",
        "  https://console.test/ar/console/organizers/o-1",
        "كل البلاغات: https://console.test/ar/console/reports",
        "",
        "- Quest · Reports: 3",
        "  Hateful, Spam or advertising",
        "  Najd Nights · Najd Events",
        "  Due in 35 min · 24 Dec 2026, 13:05, Riyadh time",
        "  https://console.test/en/console/reports/quest/q-1",
        "- Username · Reports: 1",
        "  Sexual content",
        "  Overdue by 3 h · 24 Dec 2026, 10:00, Riyadh time",
        "  https://console.test/en/console/reports/username/p-1",
        "- Sign-in email change disputed",
        "  Najd Events",
        "  https://console.test/en/console/organizers/o-1",
        "All reports: https://console.test/en/console/reports",
      ].join("\n"),
    );
  });

  it("names an event by the one name it has", () => {
    const only = { ...report, event: { en: "Najd Nights" }, organizer: null };
    const { text } = teamAlertDigest([only], input);
    expect(text.split("  Najd Nights\n")).toHaveLength(3);
  });

  it("writes out 20 alerts and counts the rest", () => {
    const over = teamAlertDigest(many(DIGEST_LINES + 5), input);
    expect(over.subject).toContain("Questify team alerts: 25");
    expect(over.text.split("- Quest")).toHaveLength(21);
    expect(over.text).toContain("\nMore alerts: 5");
    expect(over.text).toContain("\nتنبيهات أخرى: 5\n");
    expect(teamAlertDigest(many(DIGEST_LINES), input).text).not.toContain("More alerts");
  });
});
