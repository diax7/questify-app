import {
  DEFAULT_TERMS,
  FRESH_SETUP,
  SETUP_STEPS,
  stepNumber,
  type SetupProgress,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  alonePath,
  openedAt,
  readSetup,
  setupPath,
  stepNameKey,
  stepOfPage,
  stepOfQuery,
  withOverrides,
} from "#src/lib/setup.ts";

const base = { language: "en", organizerId: "o1", eventId: "e1" } as const;

describe("guided setup helpers", () => {
  it("builds the wizard's address, with a step and the single-step mode", () => {
    expect(setupPath(base)).toBe("/en/organizers/o1/events/e1/setup");
    expect(setupPath(base, { step: "rewards" })).toBe(
      "/en/organizers/o1/events/e1/setup?step=rewards",
    );
    expect(setupPath(base, { step: "rewards", only: true })).toBe(
      "/en/organizers/o1/events/e1/setup?step=rewards&only=1",
    );
    expect(setupPath(base, { step: "rewards", only: true, from: "rewards" })).toBe(
      "/en/organizers/o1/events/e1/setup?step=rewards&only=1&from=rewards",
    );
  });

  it("reads a step from the query and refuses a name that is not a step", () => {
    expect(stepOfQuery("sponsors")).toBe("sponsors");
    expect(stepOfQuery("nope")).toBeUndefined();
    expect(stepOfQuery(null)).toBeUndefined();
    expect(stepOfQuery("")).toBeUndefined();
  });

  it("maps the build pages to the step that explains them", () => {
    expect(stepOfPage("rewards")).toBe("rewards");
    expect(stepOfPage("prizes")).toBe("rewards");
    expect(stepOfPage("big-screen")).toBe("screens");
    expect(stepOfPage("operators")).toBe("screens");
    expect(stepOfPage("maps")).toBe("look");
    expect(stepOfPage("sessions")).toBe("look");
    expect(stepOfPage("details")).toBe("basics");
    expect(stepOfPage("players")).toBeUndefined();
    expect(stepOfPage("")).toBeUndefined();
  });

  it("names every step with an Arabic and an English text", () => {
    for (const step of SETUP_STEPS) {
      for (const language of ["ar", "en"] as const) {
        const t = translatorFor(language);
        expect(t(stepNameKey(step)), step).not.toBe(stepNameKey(step));
      }
    }
    expect(SETUP_STEPS.map(stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("reads the API's progress and drops an answer of another shape", () => {
    expect(readSetup({ setup: { ...FRESH_SETUP, updatedAt: null } })).toEqual(FRESH_SETUP);
    expect(
      readSetup({ setup: { ...FRESH_SETUP, steps: ["open"], updatedAt: null } }),
    ).toBeUndefined();
    expect(readSetup(undefined)).toBeUndefined();
    expect(readSetup("text")).toBeUndefined();
  });
});

describe("where the interview opens", () => {
  const halfway = {
    currentStep: 6,
    steps: FRESH_SETUP.steps.map((_, at) => (at < 5 ? "done" : "open")),
    finished: false,
  } satisfies SetupProgress;
  const over: SetupProgress = { ...halfway, currentStep: 10, finished: true };

  it("opens where it was left, or at the step the address names", () => {
    expect(openedAt(FRESH_SETUP, undefined)).toEqual(FRESH_SETUP);
    expect(openedAt(halfway, undefined)).toEqual(halfway);
    expect(openedAt(halfway, "sponsors")).toEqual({ ...halfway, currentStep: 5 });
  });

  it("starts over once it was finished, and keeps what each step decided", () => {
    expect(openedAt(over, undefined)).toEqual({ ...halfway, currentStep: 1 });
    expect(openedAt(over, "sponsors")).toEqual({ ...halfway, currentStep: 5 });
  });
});

describe("the wizard's translator", () => {
  const english = translatorFor("en");
  const arabic = translatorFor("ar");

  it("shows an admin's changed text in place of the shipped one", () => {
    const t = withOverrides(english, "en", DEFAULT_TERMS, {
      ar: {},
      en: { "wizard.sponsors.name": "Partners" },
    });
    expect(t("wizard.sponsors.name")).toBe("Partners");
    expect(t("wizard.rewards.name")).toBe("Rewards");
  });

  it("falls back to the shipped text for a blank text or a missing placeholder", () => {
    const t = withOverrides(english, "en", DEFAULT_TERMS, {
      ar: {},
      en: { "wizard.sponsors.name": "   ", "wizard.quests.name": "Tasks" },
    });
    expect(t("wizard.sponsors.name")).toBe("Sponsors");
    expect(t("wizard.quests.name")).toBe("Quests");
  });

  it("fills the event's words into a changed text and the other language is unaffected", () => {
    const changed = withOverrides(english, "en", DEFAULT_TERMS, {
      ar: {},
      en: { "wizard.quests.name": "Your {questCap}" },
    });
    expect(changed("wizard.quests.name")).toBe("Your Quests");
    const named = withOverrides(english, "en", DEFAULT_TERMS, {
      ar: {},
      en: { "readiness.line.quests.ready": "So far {count} {questMany}" },
    });
    expect(named("readiness.line.quests.ready", { count: "5" })).toBe("So far 5 quests");
    const other = withOverrides(arabic, "ar", DEFAULT_TERMS, {
      ar: {},
      en: { "wizard.quests.name": "Your {questCap}" },
    });
    expect(other("wizard.quests.name")).toBe(arabic("wizard.quests.name"));
  });
});

describe("alonePath", () => {
  it("opens the numbered step alone and keeps the page Done returns to", () => {
    expect(alonePath(base, 4, "rewards")).toBe(
      "/en/organizers/o1/events/e1/setup?step=rewards&only=1&from=rewards",
    );
    expect(alonePath(base, 1, undefined)).toBe(
      "/en/organizers/o1/events/e1/setup?step=basics&only=1",
    );
  });
});
