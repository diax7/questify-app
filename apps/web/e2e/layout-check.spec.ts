import { expect, test } from "@playwright/test";
import {
  brokenImagesOf,
  contrastOf,
  navProblemsOf,
  readLayout,
  waitUntilSettled,
  watchRequests,
} from "#e2e/layout.ts";

/**
 * The layout check catches what it is for (ADR-364): a page built with each fault, as the staging dashboard had them,
 * is reported, and a clean one is not. Runs on a page of its own, so it needs no account.
 */
test("the layout check reports overflow, overlapping controls, small text and squeezed words", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <style>button { font: inherit; }</style>
    <body style="margin:0;font-size:16px;overflow-wrap:anywhere">
      <div style="inline-size:600px">Wider than the screen</div>
      <button style="position:absolute;inset-block-start:100px;inset-inline-start:10px">First</button>
      <button style="position:absolute;inset-block-start:105px;inset-inline-start:20px">Second</button>
      <p style="font-size:12px">Tiny print</p>
      <div style="display:flex"><span style="inline-size:20px">Ranking switches</span></div>
    </body>`);
  const problems = await readLayout(page);
  expect(problems.overflow).toBeGreaterThan(0);
  expect(problems.overlaps).toHaveLength(1);
  expect(problems.smallText).toEqual([`<p> "Tiny print" at 12px`]);
  expect(problems.brokenWords).toHaveLength(1);

  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <style>button { font: inherit; }</style>
    <body style="margin:0;font-size:16px;overflow-wrap:anywhere">
      <p>Plain text that wraps across lines on a narrow screen without breaking any of its words apart.</p>
      <button>One</button> <button>Two</button>
      <p style="inline-size:120px">someone.with.a.long.address@example.test</p>
    </body>`);
  expect(await readLayout(page)).toEqual({
    overflow: 0,
    overlaps: [],
    textOverlaps: [],
    smallText: [],
    brokenWords: [],
    cramped: [],
    nestedBoxes: [],
  });
});

test("the layout check reports lines of text on top of each other and text under a control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <style>button { font: inherit; }</style>
    <body style="margin:0;font-size:16px;line-height:24px">
      <h1 style="margin:0;font-size:16px">A long page title</h1>
      <span style="position:absolute;inset-block-start:2px;inset-inline-start:20px">A badge on the title</span>
      <button style="position:absolute;inset-block-start:100px;inset-inline-start:10px;padding:40px 20px">Save</button>
      <span style="position:absolute;inset-block-start:100px;inset-inline-start:10px">Caption</span>
    </body>`);
  const problems = await readLayout(page);
  expect(problems.textOverlaps).toHaveLength(2);
  expect(problems.textOverlaps[0]).toContain("A badge on the title");
  expect(problems.textOverlaps[1]).toContain("Caption");
  expect(problems.textOverlaps[1]).toContain("under <button>");

  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <body style="margin:0;font-size:16px;line-height:1.3">
      <h1 style="margin:0;inline-size:120px">A title long enough to wrap onto three lines here</h1>
      <p>Some <strong>bold</strong> words <a href="#x">in a link</a> and more text after them.</p>
    </body>`);
  expect((await readLayout(page)).textOverlaps).toEqual([]);

  // A date field wears its date in our words. Only its own: another text over it is still a fault.
  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <style>input { box-sizing: border-box; inline-size: 100%; block-size: 44px; }</style>
    <body style="margin:0;font-size:16px;line-height:24px">
      <div style="position:relative">
        <input type="datetime-local" aria-label="Starts" />
        <span data-face style="position:absolute;inset:10px 2px">Fri, 25 Dec 2026</span>
      </div>
      <span style="position:absolute;inset-block-start:10px;inset-inline-end:10px">Caption</span>
    </body>`);
  expect((await readLayout(page)).textOverlaps).toEqual(['"Caption" under <input> "Starts"']);
});

test("the layout check reports a box inside a box and text crammed into a narrow column", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const box = "border:1px solid #888;background:#eee;padding:8px;margin:8px";
  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <body style="margin:0;font-size:16px;overflow-wrap:anywhere">
      <section style="${box}"><article style="${box}">Inside a card</article></section>
      <p style="${box};border-inline-start-width:4px">A notice may sit in a card or on its own.</p>
      <div style="inline-size:100px">Words crammed into a column that is far too narrow</div>
      <a href="#x" style="display:inline-block;inline-size:70px">Open this page</a>
      <p style="inline-size:100px;line-height:24px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2">A short quote</p>
      <p style="inline-size:100px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2">Cut off after two of the many lines it needs</p>
      <button style="inline-size:90px;display:flex;flex-wrap:wrap;gap:4px"><span>Join list</span><span>12 new</span></button>
      <button style="inline-size:90px;display:flex;flex-wrap:wrap"><span>Tab name</span><span>4,762</span></button>
      <button style="inline-size:70px">10:00 – 11:00</button>
      <div style="inline-size:106px;padding-inline:32px"><bdi>Only guests of the evening may come in here</bdi></div>
      <button style="inline-size:70px"><span style="display:inline-block">Lay</span> <span style="display:inline-block">it out</span> <span style="display:inline-block">again</span></button>
      <p style="inline-size:90px">Double-point boosts</p>
      <button style="inline-size:100px"><span style="display:block">Oud Fest</span><span style="display:block">Now live</span></button>
    </body>`);
  const problems = await readLayout(page);
  expect(problems.nestedBoxes).toHaveLength(1);
  expect(problems.nestedBoxes[0]).toContain("<article>");
  expect(problems.cramped.join(" ")).toContain("squeezed into 100px");
  expect(problems.cramped.join(" ")).toContain("wraps word by word");
  // Two texts of one line each, one under the other, are no text that wraps.
  expect(problems.cramped.join(" ")).not.toContain("Oud Fest");
  // Two lines are two lines however much room stands between them, and a word may end its line at its hyphen.
  expect(problems.cramped.join(" ")).not.toContain("A short quote");
  // What is cut off after two lines needed more, and parts that wrap beside each other are one label that wraps.
  expect(problems.cramped.join(" ")).toContain("Cut off after two");
  expect(problems.cramped.join(" ")).toContain("Join list");
  expect(problems.cramped.join(" ")).not.toContain("Tab name");
  expect(problems.cramped.join(" ")).toContain("10:00 – 11:00");
  // The room of a name inside a line is that of its column without the column's own edges.
  expect(problems.cramped.join(" ")).toContain("Only guests of the evening");
  expect(problems.cramped.join(" ")).toContain("Lay it out");
  expect(problems.brokenWords).toEqual([]);
});

test("the layout check reports text without enough contrast, also in a hovered state", async ({
  page,
}) => {
  await page.setContent(`
    <style>
      .bar { background: rgb(139, 90, 43); color: rgb(255, 253, 247); padding: 8px }
      .bar a { color: inherit }
      .bar a.bad:hover { background: rgb(255, 248, 230) }
      .faint { color: rgb(190, 190, 190) }
      .big { color: rgb(150, 150, 150); font-size: 28px }
      .veil { background: rgba(0, 0, 0, 0.2) }
    </style>
    <body style="margin:0;font-size:16px;background:white;color:black">
      <div class="bar"><a class="good veil" href="#a">Home</a> <a class="bad" href="#b">Account</a></div>
      <p class="faint">Pale grey text on white</p>
      <p class="big">Large grey text on white</p>
      <p>Black on white</p>
    </body>`);
  const failed = await page.evaluate(contrastOf, [4.5, 3] as const);
  expect(failed.filter((line) => line.includes("Pale grey"))).toHaveLength(1);
  expect(failed.filter((line) => line.includes("Large grey"))).toHaveLength(1);
  expect(failed.filter((line) => line.includes("Black on white"))).toHaveLength(0);
  expect(failed.filter((line) => line.includes("Home"))).toHaveLength(0);
  expect(failed.filter((line) => line.includes("Account"))).toHaveLength(0);

  await page.getByRole("link", { name: "Account" }).hover();
  const hovered = await page
    .getByRole("link", { name: "Account" })
    .evaluate(contrastOf, [4.5, 3] as const);
  expect(hovered).toHaveLength(1);
  expect(hovered[0]).toContain("Account");
});

test("the layout check leaves out what an inert region or an open modal dialog covers on purpose", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const covered = `
    <button style="position:absolute;inset-block-start:100px;inset-inline-start:10px">Under</button>
    <button style="position:absolute;inset-block-start:105px;inset-inline-start:20px">Sheet</button>`;
  await page.setContent(`<meta name="viewport" content="width=device-width" />
    <body style="margin:0;font-size:16px"><main inert>${covered}</main></body>`);
  expect((await readLayout(page)).overlaps).toEqual([]);

  await page.setContent(`<meta name="viewport" content="width=device-width" />
    <body style="margin:0;font-size:16px">${covered}
      <dialog><button>One</button> <button>Two</button></dialog></body>`);
  expect((await readLayout(page)).overlaps).toHaveLength(1);
  await page.evaluate(() => document.querySelector("dialog")?.showModal());
  expect((await readLayout(page)).overlaps).toEqual([]);
});

test("the layout check leaves out what a closed fold holds, and reads a chip or a number in a control as one line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.setContent(`
    <meta name="viewport" content="width=device-width" />
    <style>button { font: inherit; }</style>
    <body style="margin:0;font-size:16px">
      <details><summary>Ready</summary><p><a href="#a">Details and times</a></p><p><button>Change it</button></p></details>
      <p style="margin:0"><button>Copy the code</button></p>
      <p><a href="#b" style="display:inline-flex"><span style="padding:4px 8px;border:1px solid">Not yet</span></a></p>
      <button style="display:inline-flex;align-items:center">Menu <span style="padding:6px;font-size:14px">1</span></button>
    </body>`);
  const clean = await readLayout(page);
  expect(clean.overlaps).toEqual([]);
  expect(clean.textOverlaps).toEqual([]);
  expect(clean.cramped).toEqual([]);

  await page.getByText("Ready").click();
  await page.addStyleTag({ content: "details p { position: absolute; inset-block-start: 20px }" });
  expect((await readLayout(page)).overlaps).not.toEqual([]);
});

/** A bar across the page with one wide button in it. */
const wideBar = (place: string) =>
  `<div style="${place};background:white"><button style="display:block;inline-size:100%;block-size:48px">Announce</button></div>`;

test("the layout check reads what a bar at the bottom of the screen covers at the page's end", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const rows = Array.from(
    { length: 40 },
    (_, index) => `<a href="#p${index}" style="display:block;block-size:40px">Page ${index}</a>`,
  ).join("");
  const atTheBottom = wideBar("position:fixed;inset-inline:0;inset-block-end:0");
  const show = (content: string) =>
    page.setContent(`<meta name="viewport" content="width=device-width" />
      <body style="margin:0;font-size:16px;line-height:20px">${content}</body>`);

  // As the page opens the bar lies over two rows, and one scroll brings them out.
  await show(`${rows}<div style="block-size:60px"></div>${atTheBottom}`);
  const clear = await readLayout(page);
  expect(clear.overlaps).toEqual([]);
  expect(clear.textOverlaps).toEqual([]);
  expect(await page.evaluate(() => window.scrollY), "reading puts the scroll back").toBe(0);

  // With no room left under it, the last row never comes out.
  await show(rows + atTheBottom);
  const covered = await readLayout(page);
  expect(covered.overlaps.join(" ")).toContain("Page 39");
  expect(covered.overlaps.join(" ")).not.toContain("Page 18");

  // A bar that goes back to its own place after the rows covers none of them there.
  await show(rows + wideBar("position:sticky;inset-block-end:0"));
  expect((await readLayout(page)).overlaps).toEqual([]);

  // On a page that does not scroll nothing comes out.
  await show(
    `<a href="#a" style="position:absolute;inset-block-start:740px">Last</a>${atTheBottom}`,
  );
  expect((await readLayout(page)).overlaps).toHaveLength(1);
});

test("the layout check reads what a head that stays at the top covers at the start of the scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const rows = Array.from(
    { length: 40 },
    (_, index) => `<a href="#p${index}" style="display:block;block-size:40px">Page ${index}</a>`,
  ).join("");
  const show = (under: string) =>
    page.setContent(`<meta name="viewport" content="width=device-width" />
      <body style="margin:0;font-size:16px;line-height:20px"><div id="box" style="block-size:400px;overflow-y:auto">
        ${wideBar("position:sticky;z-index:1;inset-block-start:0")}<div style="${under}">${rows}</div></div></body>`);
  const scrollTo = (top: number) =>
    page.locator("#box").evaluate((box, to) => box.scrollTo(0, to), top);

  // In the middle of the scroll its rows go through under it, and the scroll is put back where it was.
  await show("");
  await scrollTo(500);
  const passing = await readLayout(page);
  expect(passing.overlaps).toEqual([]);
  expect(passing.textOverlaps).toEqual([]);
  expect(await page.locator("#box").evaluate((box) => box.scrollTop)).toBe(500);

  // What it covers before anything is scrolled stays under it.
  await show("margin-block-start:-30px");
  expect((await readLayout(page)).overlaps.join(" ")).toContain("Page 0");
});

test("the layout check reads a sheet that ends over a bar at the end of its own scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const rows = Array.from(
    { length: 40 },
    (_, index) => `<a href="#p${index}" style="display:block;block-size:40px">Page ${index}</a>`,
  ).join("");
  const show = (end: number) =>
    page.setContent(`<meta name="viewport" content="width=device-width" />
      <body style="margin:0;font-size:16px;line-height:20px">
        <nav style="position:fixed;inset:100px 0 ${end}px;overflow-y:auto">${rows}</nav>
        ${wideBar("position:fixed;inset-inline:0;inset-block-end:0")}</body>`);
  await show(48);
  expect((await readLayout(page)).overlaps).toEqual([]);

  // A sheet that goes on under the bar never brings its last row out.
  await show(0);
  const covered = await readLayout(page);
  expect(covered.overlaps.join(" ")).toContain("Page 39");
  expect(covered.overlaps.join(" ")).not.toContain("Page 20");
});

test("the layout check draws the rows the browser has not drawn yet before it reads them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const show = (last: string) =>
    page.setContent(`<meta name="viewport" content="width=device-width" />
      <body style="margin:0;font-size:16px;line-height:20px"><div style="block-size:3000px"></div>
        <div style="content-visibility:auto;contain-intrinsic-size:auto 20px"><p>One</p><p>Two</p><p ${last}>Three</p></div>
        <p>After it</p></body>`);
  await show("");
  expect((await readLayout(page)).textOverlaps).toEqual([]);
  await show('style="font-size:11px;margin-block-start:-36px"');
  const problems = await readLayout(page);
  expect(problems.smallText).toHaveLength(1);
  expect(problems.textOverlaps.join(" ")).toContain("Three");
});

test("the layout check leaves out the part of a text that is cut off", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const quote = "A quote that is far too long for the one line that it has beside the button";
  const row = (style: string) => `<meta name="viewport" content="width=device-width" />
    <style>button { font: inherit; }</style>
    <body style="margin:0;font-size:16px;line-height:20px">
      <div style="display:flex"><p style="flex:1;margin:0;min-inline-size:0;white-space:nowrap;${style}">${quote}</p>
        <button>Answer</button></div>
      <p style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;margin:0;inline-size:200px">${quote}</p>
      <p style="margin:0">Under it</p>
    </body>`;
  await page.setContent(row("overflow:hidden;text-overflow:ellipsis"));
  expect((await readLayout(page)).textOverlaps).toEqual([]);

  await page.setContent(row("overflow:visible"));
  expect((await readLayout(page)).textOverlaps.join(" ")).toContain("under <button>");
});

test("the layout check fails on text it cannot measure: over an image, or in a colour it cannot read", async ({
  page,
}) => {
  await page.setContent(`
    <body style="margin:0;font-size:16px;background:white;color:black">
      <p style="background-image:linear-gradient(white, rgb(230, 230, 230))">Text over a gradient</p>
      <p style="color:oklch(0.6 0.1 200)">Ink in a colour space the check does not read</p>
      <p>Plain black on white</p>
    </body>`);
  const failed = await page.evaluate(contrastOf, [4.5, 3] as const);
  expect(failed.filter((line) => line.includes("Text over a gradient"))).toHaveLength(1);
  expect(failed.find((line) => line.includes("Text over a gradient"))).toContain("over an image");
  expect(failed.filter((line) => line.includes("Ink in a colour space"))).toHaveLength(1);
  expect(failed.find((line) => line.includes("Ink in a colour space"))).toContain("cannot read");
  expect(failed.filter((line) => line.includes("Plain black"))).toHaveLength(0);
});

test("the layout check reports pictures that did not load, in a tag or in a style", async ({
  page,
}) => {
  const good =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  await page.setContent(`
    <body>
      <img src="${good}" alt="" width="20" height="20" />
      <div style="background-image:url(${good});inline-size:20px;block-size:20px"></div>
    </body>`);
  expect(await page.evaluate(brokenImagesOf)).toEqual([]);

  await page.setContent(`
    <body>
      <img src="${good}" alt="" width="20" height="20" />
      <img src="data:image/png;base64,AAAA" alt="" width="20" height="20" />
      <img alt="" width="20" height="20" />
      <img src="http://127.0.0.1:9/nothing.png" alt="" width="20" height="20" />
      <div style="background-image:url(data:image/png;base64,AAAA);inline-size:20px;block-size:20px"></div>
    </body>`);
  const broken = await page.evaluate(brokenImagesOf);
  expect(broken).toHaveLength(4);
  expect(broken.filter((line) => line.startsWith("<img>"))).toHaveLength(3);
  expect(broken.filter((line) => line.startsWith("a background image"))).toHaveLength(1);
});

/** A page with a navigation column of `count` links, the one at `current` marked as the open page. */
const navColumn = (style: string, count: number, current: number) => `
  <body style="margin:0;font-size:16px"><nav id="shell-navigation" style="${style}">${Array.from(
    { length: count },
    (_, index) =>
      `<a href="#p${index}" ${index === current ? 'aria-current="page"' : ""} style="display:block;block-size:30px">Page ${index}</a>`,
  ).join("")}</nav></body>`;

test("the layout check leaves out the rows a scrolling box has scrolled up and out of sight", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const rows = Array.from(
    { length: 40 },
    (_, index) =>
      `<a href="#p${index}" style="display:block;block-size:30px;line-height:30px">Page ${index}</a>`,
  ).join("");
  await page.setContent(`<body style="margin:0;font-size:16px;line-height:20px">
    <header style="position:sticky;inset-block-start:0;block-size:60px"><button>Menu</button></header>
    <nav style="position:fixed;inset-block:60px 0;inset-inline-start:0;inline-size:200px;overflow-y:auto">${rows}</nav>
  </body>`);
  expect((await readLayout(page)).overlaps).toEqual([]);

  // Scrolled by 75px: two rows are wholly above the column, one half of the way under its top edge, beside the button.
  await page.locator("nav").evaluate((nav) => {
    nav.scrollTop = 75;
  });
  const scrolled = await readLayout(page);
  expect(scrolled.overlaps).toEqual([]);
  expect(scrolled.textOverlaps).toEqual([]);

  // A control that really covers another one inside the column is still reported.
  await page
    .locator("nav a")
    .nth(10)
    .evaluate((link) => {
      link.style.position = "relative";
      link.style.insetBlockStart = "20px";
    });
  expect((await readLayout(page)).overlaps).toHaveLength(1);
});

test("the layout check reports a navigation column that runs off the screen or hides the open page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const screenHigh = "position:sticky;inset-block-start:0;block-size:720px;overflow-y:auto";

  await page.setContent(navColumn("", 12, 3));
  expect(await page.evaluate(navProblemsOf)).toEqual([]);

  // Links that outgrow the screen scroll inside a column that is as tall as the screen: fine, but the open page must show.
  await page.setContent(navColumn(screenHigh, 40, 35));
  expect(await page.evaluate(navProblemsOf)).toEqual([
    "the open page's link (Page 35) is out of view",
  ]);
  expect(
    await page.locator("nav").evaluate((nav) => nav.scrollTop),
    "reading puts the scroll back",
  ).toBe(0);
  await page.getByRole("link", { name: "Page 35" }).evaluate((link) => link.scrollIntoView());
  expect(await page.evaluate(navProblemsOf)).toEqual([]);

  // A column that grows with its links pushes its last links off the screen for good.
  await page.setContent(navColumn("", 40, 3));
  const runsOff = await page.evaluate(navProblemsOf);
  expect(runsOff).toHaveLength(1);
  expect(runsOff[0]).toContain("below the screen");

  await page.setViewportSize({ width: 360, height: 780 });
  await page.setContent(navColumn("", 40, 35));
  expect(await page.evaluate(navProblemsOf)).toEqual([]);
});

test("the wait for a page to settle ends with its loading line, and fails on a page that never does", async ({
  page,
}) => {
  watchRequests(page);

  for (const words of ["Loading…", "جارٍ التحميل…"]) {
    await page.setContent(`
      <body><header><div role="status">${words}</div></header>
        <main><div role="status">${words}</div></main>
        <script>setTimeout(() => document.querySelector("main").replaceChildren("Ready"), 600)</script>
      </body>`);
    // The shell's own line outside the main area is not the page's, and the page's goes away by itself.
    await waitUntilSettled(page, "a page that loads");
    await expect(page.locator("main")).toHaveText("Ready");
  }

  await page.setContent(`<body><main><div role="status">Loading…</div></main></body>`);
  await expect(waitUntilSettled(page, "a page stuck loading")).rejects.toThrow(
    "a page stuck loading: still showing its loading state",
  );

  await page.route("http://never.test/**", () => new Promise<void>(() => {}));
  await page.setContent(
    `<body><main>Ready</main><script>fetch("http://never.test/slow")</script></body>`,
  );
  await expect(waitUntilSettled(page, "a page that never goes quiet")).rejects.toThrow(
    "1 requests still open",
  );
});
