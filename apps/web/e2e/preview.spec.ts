import { expect, test, type FrameLocator, type Page, type Request } from "@playwright/test";
import { PREVIEW_SCREENS, dashboardMessage } from "@questify/shared";
import { openDesign, saveButton, type Draft } from "#e2e/design-center.ts";
import {
  appOn,
  closePhone,
  isPainted,
  onPhone,
  phoneStand,
  previewButton,
  SKY,
  speak,
} from "#e2e/live-phone.ts";
import { makeQuest } from "#e2e/new-event.ts";

/**
 * The live phone (FR-1022, ADR-864): the real player app beside an organizer's form, told what to draw by the page around
 * it. It may draw and nothing else, so that is proved here in a browser: it has no origin, no session and no storage,
 * reaches no address of the API, and leaves the page around it, its history and its storage alone. Then what it is for:
 * every choice is on it before anything is saved, in both languages, and it plays the celebration.
 */

/** A draft event with two quests, and its Look page. */
async function openLook(page: Page, project: string): Promise<Draft> {
  const draft = await openDesign(page, project, "design");
  await makeQuest(page, draft, { ar: "جولة السوق", en: "Walk the souk" });
  await makeQuest(page, draft, { ar: "بئر الواحة", en: "The oasis well" });
  return draft;
}

type Asked = Readonly<{ sent: readonly string[]; stopped: readonly string[] }>;

/** The browser names a call too that the page's policy stopped, though no server ever hears of it. */
const isStopped = (request: Request): boolean => request.failure()?.errorText === "csp";
const named = (request: Request): string =>
  `${request.method()} ${new URL(request.url()).pathname}`;

/** What the page in the phone asks a server for, its own address aside. */
function askedByThePhone(page: Page): () => Asked {
  const asked = new Set<Request>();
  page.on("request", (request) => {
    // While its own address is asked for, the page has no frame to name yet.
    if (request.isNavigationRequest() || request.frame() === page.mainFrame()) return;
    asked.add(request);
  });
  return () => ({
    sent: [...asked].filter((request) => !isStopped(request)).map(named),
    stopped: [...asked].filter(isStopped).map(named),
  });
}

/** Every way out of the phone, tried as a script inside it would. */
const waysOut = (app: FrameLocator) =>
  app.locator("body").evaluate(async () => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- only this function's source is sent to the page.
    const tried = (open: () => unknown): string => {
      try {
        open();
        return "open";
      } catch (error) {
        return (error as Error).name;
      }
    };
    // The app's own `fetch` is the preview's, so the server is tried behind its back too.
    const server = await new Promise<number>((resolve) => {
      const call = new XMLHttpRequest();
      call.addEventListener("loadend", () => resolve(call.status));
      call.open("POST", "/v1/me");
      call.send();
    });
    const act = await fetch("/v1/me", { method: "POST" });
    return {
      origin: self.origin,
      cookies: tried(() => document.cookie),
      database: tried(() => indexedDB.open("questify")),
      dashboard: tried(() => parent.document.title),
      server,
      act: [act.status, ((await act.json()) as { code: string }).code],
    };
  });

const keptBy = (page: Page): Promise<string> =>
  page.evaluate(() => JSON.stringify(Object.entries(localStorage).toSorted()));

/** Brings the phone to every screen the dashboard can name, by the message the forms send. */
async function visitEveryScreen(page: Page): Promise<void> {
  await page.evaluate(() => {
    addEventListener("message", ({ data }: MessageEvent<{ type?: string; screen?: string }>) => {
      if (data.type === "at") document.documentElement.dataset["phoneAt"] = data.screen;
    });
  });
  // The extra page is there only once somebody has written it (layout-editor.spec.ts).
  for (const screen of PREVIEW_SCREENS.filter((name) => name !== "page").toReversed()) {
    const message = dashboardMessage({ type: "open", place: { screen } });
    // oxlint-disable-next-line no-await-in-loop -- one phone goes to one screen after another.
    await page.evaluate(
      (said) => document.querySelector("iframe")?.contentWindow?.postMessage(said, "*"),
      message,
    );
    // oxlint-disable-next-line no-await-in-loop
    await expect(page.locator("html")).toHaveAttribute("data-phone-at", screen);
  }
}

test("the phone can draw and do nothing else: no origin, no session, no storage, no way to the server", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "the page in the phone is the same on every window");
  test.setTimeout(240_000);
  const { pages } = await openLook(page, info.project.name);
  await page.goto(`${pages}/quests`);
  const before = await keptBy(page);
  const asked = askedByThePhone(page);
  await page.goto(`${pages}/design`);
  const app = await appOn(page);

  expect(await waysOut(app)).toEqual({
    origin: "null",
    cookies: "SecurityError",
    database: "SecurityError",
    dashboard: "SecurityError",
    server: 0,
    act: [409, "preview_only"],
  });

  // A page error on any screen fails the test (builder.ts).
  await visitEveryScreen(page);
  const { sent, stopped } = asked();
  // The one way out that is tried behind the app's back; the app itself tries none.
  expect(stopped).toEqual(["POST /v1/me"]);
  expect(sent.some((line) => line.startsWith("GET /play/_expo/"))).toBe(true);
  // Its files, and the event's own pictures by the links the dashboard gave it.
  expect(sent.filter((line) => !/^GET \/(play|v1\/media)\//.test(line))).toEqual([]);

  expect(await keptBy(page)).toBe(before);
  // However far somebody went in the phone, one press on Back leaves the page it stands on.
  await page.goBack();
  await expect(page).toHaveURL(/\/quests$/);
});

test("a choice is on the phone before it is saved, in both languages, and the celebration plays", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const { pages } = await openLook(page, info.project.name);
  await page.goto(`${pages}/design`);
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/v1/") && request.method() !== "GET") writes.push(request.url());
  });

  await onPhone(page, async (app) => {
    await expect(app.getByText("Walk the souk").first()).toBeVisible();
    expect(await isPainted(app, SKY)).toBe(false);
  });
  await page.getByRole("radio", { name: "Sky" }).check();
  await onPhone(page, async (app) => {
    await expect.poll(() => isPainted(app, SKY)).toBe(true);
  });
  await expect(saveButton(page)).toBeVisible();

  const play = page.getByRole("button", { name: "Play the celebration" });
  await play.click();
  const app = await appOn(page);
  await expect(app.getByRole("dialog")).toContainText("Walk the souk");
  // What is typed or pressed next still belongs to the form, not to what has opened on the phone.
  if (info.project.name === "desktop") await expect(play).toBeFocused();
  await app.getByRole("button", { name: "Back to the trail" }).click();
  await expect(app.getByRole("dialog")).toHaveCount(0);

  // The phone is this event's alone: the app's own way to Questify's Home leads back here.
  await app.getByRole("button", { name: /^Switch event/ }).click();
  await app.getByRole("button", { name: "Questify home" }).click();
  await expect(app.getByText("Walk the souk").first()).toBeVisible();

  await speak(page, "العربية");
  const arabic = await appOn(page);
  await expect(arabic.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(arabic.getByText("جولة السوق").first()).toBeVisible();
  // The phone that started again shows what is on the page, not what the server has.
  await expect.poll(() => isPainted(arabic, SKY)).toBe(true);
  expect(writes).toEqual([]);
});

test("on a small window the phone comes over the page and gives back the focus, the field and the place", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "a wide window has the phone beside the form");
  test.setTimeout(180_000);
  const { pages } = await openLook(page, info.project.name);
  // Where it stood beside the form, it does not come over the page when the window becomes smaller.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${pages}/preview`);
  await expect(phoneStand(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(previewButton(page)).toBeVisible();
  await expect(phoneStand(page)).toHaveCount(0);

  // The address of the Preview page opens with the phone in sight.
  await page.goto(`${pages}/preview`);
  await appOn(page);
  await page.keyboard.press("Escape");
  await expect(phoneStand(page)).toHaveCount(0);

  const open = previewButton(page);
  await open.click();
  await appOn(page);
  await closePhone(page);
  await expect(open).toBeFocused();

  // In the middle of writing, far down the page, the way to the phone is in sight too, and it leads back to the same box.
  await page.goto(`${pages}/texts`);
  const box = page.getByRole("textbox").last();
  await box.fill("Stages");
  const place = () => page.evaluate(() => scrollY);
  const before = await place();
  expect(before).toBeGreaterThan(0);
  await open.click();
  await appOn(page);
  await closePhone(page);
  await expect(box).toBeFocused();
  expect(await place()).toBe(before);
});

test("only the phone's own address may be framed, and what stands there can reach nothing", async ({
  request,
}, info) => {
  test.skip(info.project.name !== "desktop", "the answers are the same for every window");
  const event = `/play/event/${crypto.randomUUID()}`;
  const rulesOf = async (address: string): Promise<readonly string[]> =>
    (await request.get(address)).headers()["content-security-policy"]?.split("; ") ?? [];

  expect(await rulesOf(`${event}?preview=1&lang=ar`)).toEqual(
    expect.arrayContaining([
      "sandbox allow-scripts",
      "connect-src 'none'",
      "form-action 'none'",
      "worker-src 'none'",
      "frame-ancestors 'self'",
    ]),
  );
  const others = [
    event,
    `${event}?preview=0`,
    `${event}?preview=1&preview=1`,
    `${event}/quests?preview=1`,
    "/play?preview=1",
    "/play/join/LANTERN?preview=1",
  ];
  for (const address of others) {
    // oxlint-disable-next-line no-await-in-loop -- a handful of small answers, each named when it is wrong.
    expect(await rulesOf(address), address).toEqual(
      expect.arrayContaining(["connect-src 'self'", "frame-ancestors 'none'"]),
    );
  }

  // The app's files are the same for everybody: a page without an origin gets its fonts only when they say so. The page
  // itself says it to nobody.
  const app = await request.get("/play");
  const script = /src="(\/play\/_expo\/[^"]+\.js)"/u.exec(await app.text())?.[1] ?? "";
  const file = await request.get(script);
  expect(file.status()).toBe(200);
  expect(file.headers()["access-control-allow-origin"]).toBe("*");
  expect(app.headers()["access-control-allow-origin"]).toBeUndefined();
});
