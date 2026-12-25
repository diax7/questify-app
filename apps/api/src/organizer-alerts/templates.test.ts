import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ORGANIZER_ALERT_TYPES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { organizerAlertEmail } from "#src/organizer-alerts/templates";

const links = { origin: "https://app.test", organizerId: "o1", eventId: "e1" } as const;

describe("the alert mails of a team", () => {
  it.each(ORGANIZER_ALERT_TYPES)("lead from %s to the event and to the switches", (type) => {
    const { text } = organizerAlertEmail(type, links);
    for (const language of ["ar", "en"]) {
      const page = `https://app.test/${language}/organizers/o1`;
      expect(text).toContain(`${page}/events/e1`);
      expect(text).toContain(`${page}/team?view=alerts`);
    }
  });

  it("name the view of the switches as the team's page does", () => {
    const web = join(import.meta.dirname, "../../../web/src");
    const page = readFileSync(join(web, "components/team/TeamPage.tsx"), "utf8");
    expect(page).toContain('const ALERTS = "alerts";');
    expect(page).toContain('read("view") === ALERTS');
  });

  it("lead to the organizer where no event is meant", () => {
    const { text } = organizerAlertEmail("size_limit", { ...links, eventId: null });
    expect(text).toContain("https://app.test/en/organizers/o1");
    expect(text).not.toContain("/events/");
  });
});
