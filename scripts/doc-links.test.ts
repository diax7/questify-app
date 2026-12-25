import { describe, expect, it } from "vitest";
import { definedIn, findProblems, targetOf } from "./doc-links.mjs";

const DEFINITIONS: readonly (readonly [string, string])[] = [
  ["docs/DECISIONS.md", "## ADR-001 — One name\n"],
  [
    "docs/OPEN_QUESTIONS.md",
    "- **Next free ID: Q-900.**\n\n| ID | Question |\n| --- | --- |\n| Q-300 | When? |\n",
  ],
  [
    "docs/archive/questions-answered.md",
    "## Q-200 - Who?\n\nQ-004 → ADR-001, Q-005/Q-006 → ADR-001. Seen in Q-007.\n",
  ],
  ["docs/SRS.md", "| FR-101 | It shall play. |\n| NFR-001 | It shall be quick. |\n"],
  ["docs/TASKS.md", "- [ ] **T-010** Builds\n  - [ ] **T-010b** Their second half\n"],
  ["docs/archive/tasks-done.md", "- [x] **T-009** Shell\n"],
];

const FILES = new Set(["docs/API.md", "docs/ux", "README.md"]);

/** What is wrong when one page of this text stands beside the definitions. */
const problemsOf = (text: string, page = "docs/PAGE.md") =>
  findProblems(new Map([...DEFINITIONS, [page, text]]), (path: string) => FILES.has(path));

describe("definedIn", () => {
  it("reads the numbers where they are defined, not where they are named", () => {
    expect([...definedIn(new Map(DEFINITIONS))].toSorted()).toEqual([
      "ADR-001",
      "FR-101",
      "NFR-001",
      "Q-004",
      "Q-005",
      "Q-006",
      "Q-200",
      "Q-300",
      "T-009",
      "T-010",
      "T-010b",
    ]);
  });
});

describe("targetOf", () => {
  it.each([
    ["docs/ux/PLAYER.md", "../API.md#sign-in", "docs/API.md"],
    ["docs/README.md", "ux", "docs/ux"],
    ["docs/README.md", "../README.md", "README.md"],
    ["README.md", "/docs/API.md", "docs/API.md"],
  ])("from %s, %s leads to %s", (page, href, target) => {
    expect(targetOf(page, href)).toBe(target);
  });

  it.each(["https://example.com/a.md", "mailto:a@example.com", "#rules"])(
    "leaves %s alone",
    (href) => {
      expect(targetOf("docs/README.md", href)).toBeNull();
    },
  );
});

describe("findProblems", () => {
  it("finds nothing in links and numbers that exist", () => {
    expect(
      problemsOf(
        "See [`the API`](API.md#errors), [ux](ux) and ADR-001, Q-005, FR-101, NFR-001, T-010b.",
      ),
    ).toEqual([]);
  });

  it("names the page, the line and what is wrong there", () => {
    expect(problemsOf("Fine.\n[Gone](GONE.md), ADR-002 and T-011, again ADR-002.")).toEqual([
      "docs/PAGE.md:2 leads nowhere: GONE.md",
      "docs/PAGE.md:2 does not exist: ADR-002",
      "docs/PAGE.md:2 does not exist: T-011",
    ]);
  });

  it("does not take a part of another word for a number", () => {
    expect(problemsOf("SHA-256, UTF-8, `apps/T-1000/x`, WT-404")).toEqual([
      "docs/PAGE.md:1 does not exist: T-1000",
    ]);
  });

  it("reads nothing inside a code block", () => {
    expect(problemsOf("```\n[Gone](GONE.md) ADR-002\n```\nADR-003")).toEqual([
      "docs/PAGE.md:4 does not exist: ADR-003",
    ]);
  });

  it.each(["docs/archive/OLD.md", "docs/INBOX.md"])("leaves %s as it was written", (page) => {
    expect(problemsOf("[Gone](GONE.md) ADR-002", page)).toEqual([]);
  });

  it("allows the number that the questions page keeps for the next question", () => {
    expect(problemsOf("").filter((problem) => problem.includes("Q-900"))).toEqual([]);
  });
});
