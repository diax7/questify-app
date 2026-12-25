import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { codeOn, pairDevice, unpairDevice } from "#e2e/devices.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { ROUND, keeping, moveSceneUp, sceneList } from "#e2e/scenes.ts";

/**
 * The big screen (T-504), in Arabic: a big-screen page that shows only its pairing code until the Devices page pairs it,
 * the Big screen page where the team switches the scenes on and off and orders them, each change saved at once, then the
 * ranking, community and poll scenes on the screen itself, the ranking following a new score without a reload, a scene
 * that is off never showing, and Unpair sending the screen back to its code. Desktop and phone.
 */

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function control(page: Page, path: string, data: object): Promise<void> {
  const answer = await page.request.post(`${CONTROL}${path}`, { data });
  expect(answer.status(), await answer.text()).toBeLessThan(300);
}

test("pairs a big screen, picks and orders its scenes, and shows the ranking, the goal and the poll", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(420_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/big-screen-seed", { eventId });
  const suffix = `${info.project.name}${Date.now() % 1e6}`;
  await control(page, "/scored", {
    eventId,
    usernames: [`sara_${suffix}`, `khalid_${suffix}`, `noura_${suffix}`],
    points: [150, 90, 40],
  });

  const tv = await browser.newContext();
  const screen = await tv.newPage();
  screen.on("pageerror", (error) => {
    throw error;
  });
  await screen.goto("/ar/screen");
  await expect(screen.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(screen.getByText("بانتظار الربط")).toBeVisible();
  await expect(screen.getByText("أفضل 10")).toHaveCount(0);
  await expect(screen.getByText("ملتقى نجد")).toHaveCount(0);
  const code = (await codeOn(screen)).toLowerCase();
  await pairDevice(page, eventUrl, { code, name: "شاشة المدخل" });

  // The first scene is the ranking, in the board's order, with Western digits. It is up again after a round of the others.
  await expect(screen.getByText("ملتقى نجد")).toBeVisible({ timeout: 20_000 });
  await expect(screen.getByText("أفضل 10")).toBeVisible(ROUND);
  const rows = screen.getByRole("listitem");
  await expect(rows).toHaveCount(3, ROUND);
  await expect(rows.nth(0)).toContainText(`sara_${suffix}`, ROUND);
  await expect(rows.nth(0)).toContainText("نقاط: 150", ROUND);
  await expect(rows.nth(1)).toContainText(`khalid_${suffix}`, ROUND);
  await expect(rows.nth(2)).toContainText(`noura_${suffix}`, ROUND);
  await expect(screen.getByText("شاشة المدخل")).toBeVisible();
  await expectNoSidewaysScroll(screen);

  // A new score reaches the open screen with no reload.
  await control(page, "/scored", { eventId, usernames: [`zain_${suffix}`], points: [500] });
  await expect(rows.nth(0)).toContainText(`zain_${suffix}`, ROUND);
  await expect(rows).toHaveCount(4, ROUND);

  // The team switches off the ranking and how to join, and puts the poll before the goal. Each change is kept at once and
  // can be taken back; the sponsors cannot show, and their row says why and where to add one.
  await page.goto(`${eventUrl}/big-screen`);
  await expect(page.getByRole("heading", { name: "الشاشة الكبيرة", level: 1 })).toBeVisible();
  // The screens that show the scenes stand over them by name; one opens on the Devices page.
  await expect(page.getByRole("link", { name: "شاشة المدخل" })).toHaveAttribute(
    "href",
    /\/devices\?edit=/,
  );
  await expect(page.getByRole("link", { name: "فتح الشاشة" })).toHaveAttribute(
    "href",
    "/ar/screen",
  );
  const scenes = sceneList(page, "ar");
  const ranking = scenes.getByRole("checkbox", { name: "الترتيب المباشر" });
  const joining = scenes.getByRole("checkbox", { name: "الانضمام" });
  await expect(ranking).toBeChecked();
  await expect(joining).toBeChecked();
  await expect(scenes.getByRole("checkbox", { name: "الهدف الجماعي" })).toBeChecked();
  await expect(scenes.getByRole("checkbox", { name: "التصويت المباشر" })).toBeChecked();
  await expect(page.getByText("لا رعاة بعد")).toBeVisible();
  await expect(page.getByRole("link", { name: "إضافة راعٍ" })).toHaveAttribute(
    "href",
    /\/sponsors$/,
  );
  await expectNoSidewaysScroll(page);
  await keeping(page, () => ranking.uncheck());
  await keeping(page, () => page.getByRole("button", { name: "تراجع" }).click());
  await expect(ranking).toBeChecked();
  await keeping(page, () => ranking.uncheck());
  await keeping(page, () => joining.uncheck());
  await moveSceneUp(page, "ar", "bigScreen.scene.poll");
  await expect(page.getByText("التصويت المباشر: 1 من 2")).toBeVisible();
  await page.reload();
  await expect(scenes.getByRole("listitem").nth(0)).toContainText("التصويت المباشر");
  await expect(ranking).not.toBeChecked();
  await expect(joining).not.toBeChecked();

  // The poll comes first (its results are open to a voter), then the goal; the ranking never returns.
  await expect(screen.getByText("تصويت مباشر")).toBeVisible(ROUND);
  await expect(screen.getByText("ما المجال الأجمل؟")).toBeVisible(ROUND);
  await expect(screen.getByText("الروبوتات")).toBeVisible(ROUND);
  await expect(screen.getByText("67%", { exact: true })).toBeVisible(ROUND);
  await expect(screen.getByText("عدد المصوّتين: 3")).toBeVisible(ROUND);
  await expect(screen.getByText("أفضل 10")).toHaveCount(0);
  await expectNoSidewaysScroll(screen);
  await expect(screen.getByText("الهدف الجماعي")).toBeVisible(ROUND);
  await expect(screen.getByText("أضيئوا البرج")).toBeVisible(ROUND);
  await expect(screen.getByText("40 من 100")).toBeVisible(ROUND);
  await expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40", ROUND);
  await expect(screen.getByText("أفضل 10")).toHaveCount(0);

  // Unpair sends the screen back to its pairing code.
  await page.goto(`${eventUrl}/devices`);
  await unpairDevice(page, "شاشة المدخل");
  await expect(screen.getByText("بانتظار الربط")).toBeVisible({ timeout: 20_000 });
  await expect(screen.getByText("أضيئوا البرج")).toHaveCount(0);
  await tv.close();
});

test("a big screen without the add-on says so, and the Big screen page says where to ask for it", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });

  await page.goto(`${eventUrl}/big-screen`);
  await expect(page.getByText("غير متاحة لك بعد")).toBeVisible();
  await expect(page.getByRole("link", { name: "طلبها من Questify" })).toHaveAttribute(
    "href",
    /\/features$/,
  );
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  const tv = await browser.newContext();
  const screen = await tv.newPage();
  await screen.goto("/en/screen");
  await pairDevice(page, eventUrl, { code: await codeOn(screen), name: "Lobby TV" });
  await expect(screen.getByText("The big screen isn't active for this event")).toBeVisible({
    timeout: 20_000,
  });
  await expect(screen.getByText("Top 10")).toHaveCount(0);
  await tv.close();
});

test("an English big screen reads left to right with Western digits", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/big-screen-seed", { eventId });
  await control(page, "/scored", {
    eventId,
    usernames: [`lina_${info.project.name}`],
    points: [1200],
  });
  const tv = await browser.newContext();
  const screen = await tv.newPage();
  await screen.goto("/en/screen");
  await expect(screen.locator("html")).toHaveAttribute("dir", "ltr");
  await pairDevice(page, eventUrl, { code: await codeOn(screen), name: "Lobby TV" });
  await expect(screen.getByText("Top 10")).toBeVisible(ROUND);
  await expect(screen.getByRole("listitem").first()).toContainText("1,200 points", ROUND);
  await tv.close();
});

/** A small TV, a full HD one, a 4K wall and an upright screen. */
const SCREENS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
  { width: 1080, height: 1920 },
] as const;

/** How many of these rows stand whole inside the window. */
const whole = (rows: Locator): Promise<number> =>
  rows.evaluateAll(
    (all) =>
      all
        .map((row) => row.getBoundingClientRect())
        .filter(
          ({ top, right, bottom, left }) =>
            top >= 0 && left >= 0 && right <= window.innerWidth && bottom <= window.innerHeight,
        ).length,
  );

test("ten players with the longest names fit every size of screen, in both languages", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "a venue's screen is the same beside every project");
  test.setTimeout(420_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/big-screen-seed", { eventId });

  const tv = await browser.newContext();
  const screen = await tv.newPage();
  // Usernames go up to 30 characters (`USERNAME_MAX`).
  const ranking = Array.from({ length: 10 }, (_, index) => ({
    place: index + 1,
    username: `mwmwmwmwmwmwmwmwmwmwmwmwmwm_${String(index + 1).padStart(2, "0")}`,
    avatar: "falcon",
    score: 1_234_567 - index,
  }));
  await screen.route("**/v1/device/screen/ranking", (route) =>
    route.fulfill({ json: { shut: null, names: "username", rows: ranking } }),
  );
  await screen.goto("/ar/screen");
  await pairDevice(page, eventUrl, { code: await codeOn(screen), name: "شاشة الساحة" });
  for (const language of ["ar", "en"]) {
    await screen.goto(`/${language}/screen`);
    for (const size of SCREENS) {
      await screen.setViewportSize(size);
      await expect
        .poll(() => whole(screen.getByRole("listitem")), {
          ...ROUND,
          message: `${language} ${size.width}x${size.height}`,
        })
        .toBe(10);
    }
  }
  await tv.close();
});
