import { expect, test } from "@playwright/test";
import { coverArt } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { eventOf, makeQuest, send } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The event web page (T-112): what the join QR and invite link open on a phone without the app. The e2e API seeds a
 * live public event NAJD1 ("Tech Fest") and a live private one TABUK1 ("Winter Fest"); no store links are set here.
 */
test("shows a live event by its code, with what the organizer sees and the link to copy", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const answer = await page.goto("/ar/e/najd1");
  expect(answer?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "Tech Fest" })).toBeVisible();
  await expect(page.getByText("جارية الآن", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ما يراه منظِّم الفعالية" })).toBeVisible();
  await expect(page.getByText("اسم المستخدم والصورة الرمزية")).toBeVisible();
  // This host has an active browser join path. A store-only placeholder would be misleading.
  await expect(page.getByText("التطبيق قادم إلى المتاجر قريبًا.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "انضم إلى الفعالية" })).toHaveAttribute(
    "href",
    "/play/join/NAJD1?via=link&lang=ar",
  );
  // What a friend needs stands behind one button: the link for everybody, the code for whoever has the app.
  const share = page.getByRole("button", { name: "مشاركة", exact: true });
  await share.click();
  await expect(page.getByText("NAJD1", { exact: true })).toBeVisible();
  await page.getByRole("menuitem", { name: "انسخ الرابط" }).click();
  await expect(page.getByText("نُسخ الرابط", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "https://questify.nafes.com/ar/e/NAJD1",
  );
  await expect(share).toBeFocused();

  await share.click();
  await page.getByRole("menuitem", { name: "انسخ الرمز" }).click();
  await expect(page.getByText("نُسخ الرمز", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("NAJD1");

  await page.goto("/en/e/NAJD1");
  await expect(page.getByText("Live now", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to calendar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join the event" })).toHaveAttribute(
    "href",
    "/play/join/NAJD1?via=link&lang=en",
  );
});

test("says what there is to do, and leads on to other events once it is over", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  await makeQuest(page, event, { ar: "ابحث عن الطائرة الورقية", en: "Find the kite" });
  const path = `/v1/organizers/${event.organizerId}/events/${event.eventId}`;
  await send(page, "PUT", `${path}/rank-prizes`, {
    rules: {
      ar: "1. يحكم بينكم د. أحمد. 2. أحضر هويتك.",
      en: "1. Meet us at the St. Regis. 2. Bring your ID.",
    },
  });
  const details = await page.request.get(path);
  const { joinCode } = ((await details.json()) as { event: { joinCode: string } }).event;
  const move = async (status: "live" | "ended") => {
    const moved = await page.request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
      data: { eventId: event.eventId, status },
    });
    expect(moved.status()).toBe(204);
  };

  await move("live");
  await page.goto(`/en/e/${joinCode}`);
  await expect(page.getByText("1 quest", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join the event" })).toBeVisible();
  await page.goto(`/ar/e/${joinCode}`);
  await expect(page.getByText("مهام: 1", { exact: true })).toBeVisible();

  await move("ended");
  await page.goto(`/en/e/${joinCode}`);
  await expect(page.getByText("Ended", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join the event" })).toHaveCount(0);
  const more = page.locator("main").getByRole("link", { name: "More events" });
  await expect(more).toHaveAttribute("href", "/en");
  // Its rules stay open to read, each condition whole on its line, and lead on to the same place.
  await page.goto(`/en/e/${joinCode}/rules`);
  await expect(page.getByRole("heading", { level: 1, name: "Official rules" })).toBeVisible();
  await expect(page.getByText("1. Meet us at the St. Regis.", { exact: true })).toBeVisible();
  await expect(page.getByText("2. Bring your ID.", { exact: true })).toBeVisible();
  await expect(more).toHaveAttribute("href", "/en");
  await expect(page.getByRole("link", { name: "Join the event" })).toHaveCount(0);
});

test("writes a link preview and keeps private events out of search", async ({ page, request }) => {
  await page.goto("/en/e/NAJD1");
  const meta = (name: string) =>
    page.locator(`head meta[property="${name}"], head meta[name="${name}"]`);
  await expect(meta("og:title")).toHaveAttribute("content", "Tech Fest");
  await expect(meta("og:url")).toHaveAttribute("content", "https://questify.nafes.com/en/e/NAJD1");
  await expect(meta("og:locale")).toHaveAttribute("content", "en_US");
  const image = await meta("og:image").getAttribute("content");
  expect(image).toMatch(
    /^https:\/\/questify\.nafes\.com\/(site\/cover-\w+\.jpg|v1\/public\/events\/NAJD1\/images\/banner\?v=)/,
  );
  // The picture's path answers here too (the absolute URL names production): the picture itself, no redirect.
  const { pathname, search } = new URL(image ?? "");
  const picture = await request.get(`${pathname}${search}`, { maxRedirects: 0 });
  expect(picture.status()).toBe(200);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
  await expect(meta("robots")).toHaveAttribute("content", /^index/);

  await page.goto("/en/e/TABUK1");
  await expect(page.getByRole("heading", { level: 1, name: "Winter Fest" })).toBeVisible();
  await expect(meta("robots")).toHaveAttribute("content", /noindex/);
  // Without a banner it is the cover that belongs to this event: by its name, or by its id when the name tells nothing.
  const { event } = (await (await request.get("/v1/public/events/TABUK1")).json()) as {
    event: Parameters<typeof coverArt>[0];
  };
  await expect(meta("og:image")).toHaveAttribute(
    "content",
    `https://questify.nafes.com/site/${coverArt(event)}.jpg`,
  );
});

test("gives a link-preview bot the tags in the page's head, without JavaScript (FR-116)", async ({
  request,
}) => {
  const response = await request.get("/en/e/NAJD1", {
    headers: { "user-agent": "WhatsApp/2.23.20.0 A" },
  });
  const html = await response.text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head).toContain('<meta property="og:title" content="Tech Fest"/>');
  expect(head).toMatch(/<meta property="og:image" content="https:\/\/questify\.nafes\.com\/[^"]+"/);
});

test("says that no event has an unknown or malformed code, in the language of the address", async ({
  page,
}) => {
  const shown = { ar: "لم نجد فعالية بهذا الرمز", en: "No event with this code" } as const;
  const cases = [
    ["/ar/e/NOPE99", "ar", "en"],
    ["/en/e/has-dash", "en", "ar"],
    ["/en/e/AB", "en", "ar"],
    ["/ar/e/AB", "ar", "en"],
  ] as const;
  for (const [path, language, other] of cases) {
    const answer = await page.goto(path);
    expect(answer?.status(), path).toBe(404);
    // The tab has its name before any script runs.
    expect(await answer?.text(), path).toContain(`<title>${shown[language]} · Questify</title>`);
    await expect(page.getByRole("heading", { level: 1, name: shown[language] })).toBeVisible();
    await expect(page.getByText(shown[other])).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
  }
});

test("keeps a code that led nowhere in the field, to be put right or emptied", async ({ page }) => {
  await page.goto("/en/e/NAJD9");
  await expect(
    page.getByRole("heading", { level: 1, name: "No event with this code" }),
  ).toBeVisible();
  const field = page.getByRole("textbox", { name: "Event code" });
  const join = page.getByRole("button", { name: "Join", exact: true });
  await expect(field).toHaveValue("NAJD9");
  // The same code would only lead here again.
  await expect(join).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("button", { name: "Clear the field" }).click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await page.keyboard.type("najd1");
  await expect(join).toHaveAttribute("aria-disabled", "false");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/e\/NAJD1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tech Fest" })).toBeVisible();
});
