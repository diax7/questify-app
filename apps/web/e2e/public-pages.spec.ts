import { expect, test, type Page } from "@playwright/test";
import { openPage, watchRequests } from "#e2e/layout.ts";
import { freshAddress } from "#e2e/mail.ts";
import { PUBLIC_PAGES } from "#e2e/pages/index.ts";

/**
 * What every page without a sign-in owes a visitor and a search engine (CP8, CP15, CP29): its own name in the browser's
 * tab, from the server and after loading alike; a page that says so when an address leads nowhere, with the right
 * status; and the files that say what may be listed.
 */
const LANGUAGES = ["en", "ar"] as const;

/**
 * A page as the server sends it, before any script runs: its title, which a search engine and a shared link show, and
 * the pictures it tells the browser to fetch at once.
 */
async function served(page: Page, path: string): Promise<{ title: string; pictures: string[] }> {
  const html = await (await page.request.get(path)).text();
  return page.evaluate((text) => {
    const sent = new DOMParser().parseFromString(text, "text/html");
    const pictures = [...sent.querySelectorAll('link[rel="preload"][as="image"]')];
    return {
      title: sent.title,
      pictures: pictures.map((link) => link.getAttribute("href") ?? ""),
    };
  }, html);
}

test("every page without a sign-in has a name of its own, and keeps it after loading", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "A title is the same at every width");
  test.setTimeout(300_000);
  watchRequests(page);
  await freshAddress(page);
  for (const { name, path, ready } of PUBLIC_PAGES) {
    for (const language of LANGUAGES) {
      const where = `${language} ${name}`;
      const { title, pictures } = await served(page, `/${language}${path}`);
      expect.soft(title, `${where}: a name before Questify`).toMatch(/\S · Questify$/);
      // Every page carries the "not found" page inside it. A guest's phone does not fetch its pictures for nothing.
      expect.soft(pictures.join(" "), `${where}: only its own pictures`).not.toContain("lost");
      await openPage(page, language, path, ready[language], where);
      expect.soft(await page.title(), `${where}: the same name after loading`).toBe(title);
    }
  }
});

test("an address that leads nowhere answers 404 in both languages, and shows the way home", async ({
  page,
}) => {
  await freshAddress(page);
  const said = { en: "This page doesn't exist", ar: "هذه الصفحة غير موجودة" };
  const home = { en: "Home", ar: "الصفحة الرئيسية" };
  for (const language of LANGUAGES) {
    for (const path of ["/no-such-page", "/no/such/page", "/console/no-such-page"]) {
      const answer = await page.goto(`/${language}${path}`);
      expect(answer?.status(), `${language}${path}`).toBe(404);
      await expect(page.getByRole("heading", { name: said[language] })).toBeVisible();
    }
    await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
    await expect(page.locator("main").getByRole("link", { name: home[language] })).toHaveAttribute(
      "href",
      `/${language}`,
    );
    expect((await page.goto(`/${language}/e/NOSUCH`))?.status()).toBe(404);
  }
});

test("the tab takes the other language's name when the language is changed in place", async ({
  page,
}) => {
  await freshAddress(page);
  await page.goto("/en/no-such-page");
  await expect(page).toHaveTitle("This page doesn't exist · Questify");
  await page.getByRole("link", { name: "Switch to العربية" }).first().click();
  await expect(page).toHaveURL(/\/ar\/no-such-page$/);
  await expect(page).toHaveTitle("هذه الصفحة غير موجودة · Questify");
});

test("a public page ends with help, contact and the papers", async ({ page }) => {
  await freshAddress(page);
  await page.goto("/ar/contact");
  const foot = page.getByRole("contentinfo");
  await expect(foot.getByRole("link")).toHaveCount(6);
  await expect(foot.getByRole("link", { name: "تواصل معنا" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await foot.getByRole("link", { name: "الأسئلة الشائعة" }).click();
  await expect(page).toHaveURL(/\/ar\/help$/);
  await expect(page.getByRole("heading", { name: "الأسئلة الشائعة", level: 1 })).toBeVisible();
});

test("a copy that is not the official address asks search engines to stay out", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/^Disallow: \/$/m);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("<loc>");
  const manifest = (await (await request.get("/manifest.webmanifest")).json()) as {
    name: string;
    icons: readonly { src: string }[];
  };
  expect(manifest.name).toBe("Questify");
  for (const { src } of manifest.icons) {
    expect((await request.get(src)).status(), src).toBe(200);
  }
});
