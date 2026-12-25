import { expect, test, type Locator, type Page } from "@playwright/test";
import type { TeamSession } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { send } from "#e2e/new-event.ts";

const IMPORT_FILE = [
  "type,title_en,title_ar,start,end,place_en,place_ar,speakers,description_en,description_ar,access,seats",
  "workshop,Imported workshop,ورشة مستوردة,2030-11-01 12:00,2030-11-01 13:00,Hall 2,القاعة 2,Sara;Omar,,,registration,30",
  "talk,,,2030-11-01 12:00,2030-11-01 13:00,,,,,,,",
  ...[3, 4, 5, 6].map(
    (hall) => `talk,Talk ${hall},,2030-11-01 12:00,2030-11-01 13:00,Hall ${hall},,,,,,`,
  ),
].join("\r\n");

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

/** Presses one of the lines behind the "⋯" of an open drawer. */
async function choose(drawer: Locator, item: string) {
  await drawer.getByRole("button", { name: "More actions" }).click();
  await drawer.getByRole("menuitem", { name: item }).click();
}

test("adds, edits, closes, duplicates, imports, exports and deletes sessions, in English and in Arabic", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(base + "/sessions");
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();
  await expect(page.getByText("No sessions yet")).toBeVisible();

  await page.getByRole("button", { name: "Add a session" }).first().click();
  const added = page.getByRole("dialog", { name: "Add a session" });
  await added.getByRole("button", { name: "Add a session" }).click();
  await expect(added.getByText("Write it in Arabic or English.")).toBeVisible();
  await expect(added.getByLabel("Title in English")).toBeFocused();
  await added.getByLabel("Title in English").fill("Opening talk");
  await added.getByLabel("Starts").fill("2030-11-01T10:00");
  await expect(added.getByLabel("Ends")).toHaveValue("2030-11-01T11:00");
  await added.getByText("Registration required", { exact: true }).click();
  await added.getByLabel("Seats").fill("2");
  await added.getByRole("button", { name: "Add a session" }).click();
  await expect(added).toBeHidden();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(row(page, "Opening talk")).toContainText("Registered: 0 of 2");

  await page.getByRole("link", { name: "Opening talk" }).click();
  const drawer = page.getByRole("dialog", { name: "Opening talk" });
  // The seats a colleague has given it since the page was read go along.
  const sessions = `${new URL(base).pathname.replace("/en/", "/v1/")}/sessions`;
  const read = await page.request.get(sessions);
  const [talk] = ((await read.json()) as { sessions: TeamSession[] }).sessions;
  await send(page, "PUT", `${sessions}/${talk?.id}/registration`, { open: true, seats: 5 });
  await choose(drawer, "Close registration");
  await expect(row(page, "Opening talk")).toContainText("Registration closed");
  await choose(drawer, "Reopen registration");
  await expect(row(page, "Opening talk")).not.toContainText("Registration closed");
  await expect(row(page, "Opening talk")).toContainText("Registered: 0 of 5");
  await drawer.getByLabel("Starts").fill("2030-11-01T20:00");
  await drawer.getByRole("button", { name: "Save" }).click();
  await expect(drawer.getByText("outside the event")).toHaveCount(1);
  await expect(drawer.getByLabel("Starts")).toBeFocused();
  await drawer.getByLabel("Starts").fill("2030-11-01T10:30");
  await drawer.getByRole("button", { name: "Save" }).click();
  await expect(drawer).toBeHidden();
  await expect(row(page, "Opening talk")).toContainText("10:30");

  await page.getByRole("button", { name: "More actions: Agenda" }).click();
  await page.getByRole("menuitem", { name: "Paste or import a list" }).click();
  const list = page.getByRole("dialog", { name: "Paste or import a list" });
  await list.getByLabel("Sessions file", { exact: true }).setInputFiles({
    name: "sessions.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(IMPORT_FILE),
  });
  await expect(list.getByText("Row 3:")).toContainText("Write a title");
  await list.getByRole("button", { name: "Import sessions (5)" }).click();
  await expect(page.getByText("Sessions imported: 5.")).toBeVisible();
  await expect(row(page, "Imported workshop")).toBeVisible();
  if (info.project.name === "desktop") {
    // Many places scroll sideways under each other's names, which stand over the first hour and not on it.
    const name = await page.locator("strong").filter({ hasText: "Hall 3" }).boundingBox();
    const hour = page.getByRole("button", { name: "Add a session at 09:00, Hall 3" });
    const top = (await hour.boundingBox())?.y;
    expect(name === null ? undefined : name.y + name.height).toBeLessThanOrEqual(top ?? 0);
  }

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "More actions: Agenda" }).click();
  await page.getByRole("menuitem", { name: "Export report" }).click();
  expect((await download).suggestedFilename()).toBe("sessions.csv");

  // One more like it opens in place of this one, so what is typed here is asked about first.
  await page.getByRole("link", { name: "Opening talk" }).click();
  await drawer.getByLabel("Title in English").fill("Opening words");
  await choose(drawer, "Duplicate");
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Discard unsaved changes?");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer.getByLabel("Title in English")).toHaveValue("Opening words");
  await choose(drawer, "Duplicate");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(added.getByLabel("Starts")).toHaveValue("2030-11-01T11:30");
  await added.getByLabel("Title in English").fill("Closing talk");
  await added.getByRole("button", { name: "Add a session" }).click();
  await expect(row(page, "Closing talk")).toBeVisible();

  // What is deleted takes what is typed about it along, without another question.
  await page.getByRole("link", { name: "Opening talk" }).click();
  await drawer.getByLabel("Title in English").fill("Opening words");
  await choose(drawer, "Delete");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(drawer).toBeHidden();
  await expect(question).toHaveCount(0);
  await expect(row(page, "Opening talk")).toHaveCount(0);

  await page.goto(base.replace("/en/", "/ar/") + "/sessions");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "الجدول", level: 1 })).toBeVisible();
  await expect(row(page, "ورشة مستوردة")).toBeVisible();
});
