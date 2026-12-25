import { expect, type Page } from "@playwright/test";
import { MESSAGES } from "@questify/shared";
import { SETTLE_LIMIT_MS, settleRequests } from "#e2e/open-requests.ts";

export { watchRequests } from "#e2e/open-requests.ts";

/** The smallest text a dashboard page may show (ADR-364). */
export const MIN_TEXT_PX = 14;

/** The smallest text of a sheet that is printed: 8 points, as the pixels a screen draws them with. */
export const PAPER_TEXT_PX = (8 * 96) / 72 - 0.01;

/** The contrast the web content guidelines (WCAG AA) ask for: 4.5 to 1 for text, 3 to 1 for large text. */
export const MIN_CONTRAST = 4.5;
export const MIN_CONTRAST_LARGE = 3;

export type LayoutProblems = Readonly<{
  overflow: number;
  overlaps: string[];
  textOverlaps: string[];
  smallText: string[];
  brokenWords: string[];
  /** Text squeezed into a column so narrow that it wraps a word to a line, or a control that does. */
  cramped: string[];
  /** A card or section drawn inside another: a page shows one box level. */
  nestedBoxes: string[];
}>;

/** The smallest text of a screen and of a sheet of paper, in pixels, and the selector of the sheets on the page. */
type TextLimits = Readonly<{ screen: number; print: number; paper: string | undefined }>;

/**
 * Reads the page as the person sees it: how far it scrolls sideways, which visible controls cover each other, which
 * lines of text cover each other or a control, which visible text is too small, and which text is squeezed so narrow
 * that its words break apart, which text or controls are crammed into a narrow column, and which boxes sit inside
 * other boxes. What lies under a bar that stays at the bottom while the rest scrolls is read at the end of the scroll,
 * and what lies under one that stays at the top at its start: there no scroll brings it out any more. While a modal dialog is open it reads the dialog alone, and it leaves out what sits in an
 * inert part of the page (behind the phone menu), since that is covered on purpose. Runs inside the browser, so it may
 * only use what it is given.
 */
function measure({ screen, print, paper }: TextLimits): LayoutProblems {
  // Rows the browser leaves undrawn until they come near have no layout of their own yet: all of them are drawn to be read.
  const drawn = new CSSStyleSheet();
  drawn.replaceSync("* { content-visibility: visible !important; }");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, drawn];
  // What is left of a box to see, or null when nothing is. A scrolling box (the navigation column, the phone's menu sheet)
  // keeps the rows it scrolled up and out of sight at their place on the page, above its top edge and under whatever is
  // there; rows below the fold are read whole, since they are one scroll away. A box that cuts off what does not fit (a
  // line that ends in "…") hides it on every side. `inside` is the first box that may cut: for words, the one they are in.
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const shown = (
    element: Element,
    box: DOMRect,
    inside: Element | null = element.parentElement,
  ): DOMRect | null => {
    let { left, top, right, bottom } = box;
    let position = inside === element ? "static" : getComputedStyle(element).position;
    for (
      let parent = inside;
      parent !== null && parent !== document.body && position !== "fixed";
      parent = parent.parentElement
    ) {
      const style = getComputedStyle(parent);
      // What is placed on the page past this box is not cut by it.
      if (position === "absolute" && style.position === "static") {
        continue;
      }
      position = style.position;
      const frame = parent.getBoundingClientRect();
      if (style.overflowY !== "visible") {
        top = Math.max(top, frame.top);
      }
      if (/hidden|clip/.test(style.overflowY)) {
        bottom = Math.min(bottom, frame.bottom);
      }
      if (/hidden|clip/.test(style.overflowX)) {
        left = Math.max(left, frame.left);
        right = Math.min(right, frame.right);
      }
    }
    return bottom - top < 2 || right - left < 2
      ? null
      : new DOMRect(left, top, right - left, bottom - top);
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const visible = (element: Element): boolean => {
    const box = element.getBoundingClientRect();
    // What a closed fold (`details`) holds keeps its boxes, though nobody sees them.
    if (!element.checkVisibility()) {
      return false;
    }
    if (box.width < 2 || box.height < 2 || shown(element, box) === null) {
      return false;
    }
    const style = getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const describe = (element: Element): string => {
    const text = (element.textContent ?? "").trim().slice(0, 40);
    const label = element.getAttribute("aria-label") ?? element.getAttribute("name") ?? "";
    return `<${element.tagName.toLowerCase()}> "${label || text}"`;
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const crossing = (a: DOMRect, b: DOMRect): boolean =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  // The boxes of an element: one per line it is drawn on (a link that wraps covers its two lines, not the text between).
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const boxesOf = (element: Element): DOMRect[] =>
    [...element.getClientRects()]
      .filter((box) => box.width > 0 && box.height > 0)
      .map((box) => shown(element, box))
      .filter((box) => box !== null);
  const modal = document.querySelector("dialog:modal");
  const controls = [
    ...(modal ?? document).querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]",
    ),
  ]
    .filter(visible)
    .filter((control) => control.closest("[inert]") === null);

  const smallText: string[] = [];
  const brokenWords: string[] = [];
  const written: { owner: Element; text: string; range: Range }[] = [];
  const walker = document.createTreeWalker(modal ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = (node.textContent ?? "").trim();
    // An icon font draws a picture, not words.
    if (/^[\uE000-\uF8FF]+$/.test(text)) {
      continue;
    }
    if (parent === null || text === "" || !visible(parent) || parent.closest("[inert]") !== null) {
      continue;
    }
    const size = Number.parseFloat(getComputedStyle(parent).fontSize);
    const onPaper = paper !== undefined && parent.closest(paper) !== null;
    if (size < (onPaper ? print : screen)) {
      smallText.push(`${describe(parent)} at ${size}px`);
    }
    // A box too narrow for its words breaks them letter by letter: more lines than words. Text with a long single
    // token (an email address, a link) may wrap inside it and is left out. A word with a hyphen may break after it.
    const words = text.split(/\s+|(?<=\p{L}-)(?=\p{L})/u);
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()];
    const rows = new Set(rects.map((rect) => Math.round(rect.top))).size;
    if (words.every((word) => word.length <= 24) && rows > words.length) {
      brokenWords.push(`${describe(parent)} on ${rows} lines`);
    }
    if (parent.closest("option, select, textarea, script, style") === null) {
      written.push({ owner: parent, text, range });
    }
  }
  // The lines of text as they stand now. Only the middle of each line is compared: the box of a line is taller than its
  // letters, so two lines of one paragraph may touch by a pixel or two without covering each other.
  const readLines = () =>
    written.flatMap(({ owner, text, range }) =>
      [...range.getClientRects()].flatMap((rect) => {
        const seen = shown(owner, rect, owner);
        if (seen === null) {
          return [];
        }
        const trim = seen.height * 0.2;
        const box = new DOMRect(seen.x, seen.y + trim, seen.width, seen.height - 2 * trim);
        return [{ owner, text, box, height: rect.height }];
      }),
    );

  // A box is a block with a solid border on every side and a fill (a card, a section, a form drawn as a card). A notice
  // has a thicker edge on one side and an empty state a dashed one, so neither counts. One box inside another is a fault.
  const boxes = [
    ...(modal ?? document.body).querySelectorAll(
      "div, section, article, li, form, ul, ol, dl, p, header, aside, fieldset, details",
    ),
  ].filter((element) => {
    if (!visible(element) || element.closest("[inert]") !== null) {
      return false;
    }
    const style = getComputedStyle(element);
    const edges = [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ];
    return (
      !style.display.startsWith("inline") &&
      edges.every((edge) => edge === edges[0] && Number.parseFloat(edge) >= 1) &&
      style.borderTopStyle === "solid" &&
      style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
      style.backgroundColor !== "transparent"
    );
  });
  const nestedBoxes = boxes
    .filter((box) => boxes.some((other) => other !== box && other.contains(box)))
    .map(describe);

  // How many lines the words of a control wrap onto. Only its text counts: the edge of a chip inside a link stands higher
  // than its words, and the number beside a word is set smaller. A name with its state on a line of its own under it is
  // two texts of one line each; what stands side by side and wraps is one. Lines that are cut off count as well. A single number (how many a
  // tab holds) may stand under its word; a time range or a phone number is read like words.
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const standsAlone = (block: Element): boolean => {
    const outer = block.parentElement === null ? null : getComputedStyle(block.parentElement);
    const beside =
      outer?.display.endsWith("flex") === true && outer.flexDirection.startsWith("row");
    return !/^(inline|contents)/.test(getComputedStyle(block).display) && !beside;
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const linesIn = (control: Element): number => {
    const texts = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    const blocks = new Map<Element, DOMRect[]>();
    for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
      const words = /\p{L}|\S\s+\S/u.test(node.textContent ?? "");
      if (words && node.parentElement !== null && visible(node.parentElement)) {
        let block = node.parentElement;
        while (block !== control && block.parentElement !== null) {
          if (standsAlone(block)) {
            break;
          }
          block = block.parentElement;
        }
        const range = document.createRange();
        range.selectNodeContents(node);
        const pieces = [...range.getClientRects()].filter((box) => box.width > 0);
        blocks.set(block, [...(blocks.get(block) ?? []), ...pieces]);
      }
    }
    let most = 0;
    for (const pieces of blocks.values()) {
      let bottom = Number.NEGATIVE_INFINITY;
      let count = 0;
      for (const box of pieces.toSorted((a, b) => a.top - b.top)) {
        if (box.top + box.height / 2 > bottom) {
          count += 1;
          bottom = box.bottom;
        }
      }
      most = Math.max(most, count);
    }
    return most;
  };

  // A control whose label wraps in a column under 112px, or a heading or paragraph squeezed under 140px (200px for a
  // heading) onto three lines or more, is crammed: the room was there and the layout did not use it.
  const cramped: string[] = [];
  for (const control of controls) {
    const width = control.getBoundingClientRect().width;
    const words = (control.textContent ?? "").trim().split(/\s+/).length;
    if (words > 1 && width < 112 && linesIn(control) > 1) {
      cramped.push(`${describe(control)} wraps word by word in ${Math.round(width)}px`);
    }
  }
  for (const line of readLines()) {
    // The column the text stands in; a name inside a line is only as wide as its longest part.
    let column = line.owner;
    while (getComputedStyle(column).display === "inline" && column.parentElement !== null) {
      column = column.parentElement;
    }
    const { paddingLeft, paddingRight } = getComputedStyle(column);
    const edges =
      column === line.owner ? 0 : Number.parseFloat(paddingLeft) + Number.parseFloat(paddingRight);
    const width = column.getBoundingClientRect().width - edges;
    const heading = line.owner.closest("h1, h2, h3") !== null;
    if (
      line.text.split(/\s+/).length >= 3 &&
      width < (heading ? 200 : 140) &&
      linesIn(line.owner) >= 3
    ) {
      cramped.push(`${describe(line.owner)} squeezed into ${Math.round(width)}px`);
    }
  }

  // A date field has its date in our words on its face (`DateTimeInput`): they lie over the browser's field on purpose.
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const isFaceOf = (words: Element, control: Element): boolean =>
    words.closest("[data-face]")?.previousElementSibling === control;

  // Which controls and which lines of text cover each other as the page stands now, of the pairs that are asked for.
  const overlaps: string[] = [];
  const textOverlaps: string[] = [];
  const compare = (asked: (first: Element, second: Element) => boolean): void => {
    const lines = readLines();
    const placed = controls.map((control) => ({ control, boxes: boxesOf(control) }));
    for (const [index, first] of placed.entries()) {
      for (const second of placed.slice(index + 1)) {
        if (
          !first.control.contains(second.control) &&
          !second.control.contains(first.control) &&
          first.boxes.some((a) => second.boxes.some((b) => crossing(a, b))) &&
          asked(first.control, second.control)
        ) {
          overlaps.push(`${describe(first.control)} and ${describe(second.control)}`);
        }
      }
    }
    for (const [index, first] of lines.entries()) {
      for (const second of lines.slice(index + 1)) {
        if (
          first.owner !== second.owner &&
          crossing(first.box, second.box) &&
          asked(first.owner, second.owner)
        ) {
          textOverlaps.push(`"${first.text.slice(0, 30)}" and "${second.text.slice(0, 30)}"`);
        }
      }
      for (const { control, boxes: sides } of placed) {
        if (
          !control.contains(first.owner) &&
          !isFaceOf(first.owner, control) &&
          sides.some((box) => crossing(first.box, box)) &&
          asked(first.owner, control)
        ) {
          textOverlaps.push(`"${first.text.slice(0, 30)}" under ${describe(control)}`);
        }
      }
    }
  };

  // A bar that stays in its place while the rest scrolls (the main action on a phone, "Save", the head of a drawer or of a
  // part of a list) lies over what one scroll brings out from under it. Only what a bar at the bottom covers at the end of
  // the scroll, and one at the top at its start, stays out of reach, so that is where each is read.
  type Edge = "top" | "bottom";
  const bars = new Map<Element, Edge>();
  for (const element of (modal ?? document.body).querySelectorAll("*")) {
    const style = getComputedStyle(element);
    const frame = element.getBoundingClientRect();
    const low = frame.top > window.innerHeight / 2;
    const high = frame.bottom < window.innerHeight / 2;
    if (style.position === "fixed" && (low || high)) {
      bars.set(element, low ? "bottom" : "top");
    } else if (style.position === "sticky" && style.bottom !== "auto" && low) {
      bars.set(element, "bottom");
    } else if (style.position === "sticky" && style.top !== "auto") {
      bars.set(element, "top");
    }
  }
  const barOf = (element: Element): Element | undefined => {
    for (let up: Element | null = element; up !== null; up = up.parentElement) {
      if (bars.has(up)) {
        return up;
      }
    }
    return undefined;
  };
  /** The edge at which one of the two lies in a bar that the other is not in. */
  const edgeBetween = (first: Element, second: Element): Edge | undefined => {
    const [one, other] = [barOf(first), barOf(second)];
    if (one === other) {
      return undefined;
    }
    const edges = [one, other].map((bar) => (bar === undefined ? undefined : bars.get(bar)));
    return edges.includes("bottom") ? "bottom" : "top";
  };
  const scrolling = [
    ...(modal === null && document.scrollingElement !== null ? [document.scrollingElement] : []),
    ...(modal === null ? [] : [modal]),
    ...(modal ?? document.body).querySelectorAll("*"),
  ].filter(
    (element) =>
      element.scrollHeight - element.clientHeight > 1 &&
      (element === document.scrollingElement ||
        /auto|scroll/.test(getComputedStyle(element).overflowY)),
  );
  const before = scrolling.map((element) => element.scrollTop);
  compare((first, second) => edgeBetween(first, second) === undefined);
  for (const edge of new Set(bars.values())) {
    for (const element of scrolling) {
      element.scrollTo({ top: edge === "top" ? 0 : element.scrollHeight, behavior: "instant" });
    }
    compare((first, second) => edgeBetween(first, second) === edge);
  }
  for (const [index, element] of scrolling.entries()) {
    element.scrollTo({ top: before[index] ?? 0, behavior: "instant" });
  }

  const root = document.documentElement;
  const overflow = root.scrollWidth - root.clientWidth;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== drawn);
  return {
    overflow,
    overlaps,
    textOverlaps,
    smallText,
    brokenWords,
    cramped: [...new Set(cramped)],
    nestedBoxes,
  };
}

/**
 * Reads the contrast of every visible piece of text under an element (the whole page when none is given): its colour
 * over the colours behind it, as drawn now, so a hovered or focused element is read in that state. Disabled controls
 * are left out, as the guidelines do. Runs inside the browser, so it may only use what it is given: called by
 * `page.evaluate(contrastOf, limits)` or `locator.evaluate(contrastOf, limits)`.
 */
export function contrastOf(
  first: Element | readonly [number, number],
  second?: readonly [number, number],
): string[] {
  type Colour = [number, number, number, number];
  const root = first instanceof Element ? first : document.body;
  const limits = (first instanceof Element ? second : first) ?? [4.5, 3];
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const parse = (value: string): Colour | null => {
    const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
    if (rgb?.[1] !== undefined) {
      const [r = 0, g = 0, b = 0, a = 1] = rgb[1]
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
      return [r, g, b, a];
    }
    const srgb = /^color\(srgb ([^)]+)\)$/.exec(value);
    if (srgb?.[1] !== undefined) {
      const [r = 0, g = 0, b = 0, a = 1] = srgb[1]
        .split(/[\s/]+/)
        .filter(Boolean)
        .map(Number);
      return [r * 255, g * 255, b * 255, a];
    }
    return null;
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const over = (front: Colour, back: Colour): Colour => {
    const alpha = front[3] + back[3] * (1 - front[3]);
    const mix = (index: 0 | 1 | 2): number =>
      alpha === 0 ? 0 : (front[index] * front[3] + back[index] * back[3] * (1 - front[3])) / alpha;
    return [mix(0), mix(1), mix(2), alpha];
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const luminance = (colour: Colour): number => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
    const part = (value: number): number => {
      const unit = value / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * part(colour[0]) + 0.7152 * part(colour[1]) + 0.0722 * part(colour[2]);
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const behind = (element: Element): Colour | string => {
    let result: Colour = [255, 255, 255, 1];
    const chain: Element[] = [];
    for (let up: Element | null = element; up !== null; up = up.parentElement) {
      chain.push(up);
    }
    for (const layer of chain.toReversed()) {
      const style = getComputedStyle(layer);
      if (style.backgroundImage !== "none") {
        return "an image";
      }
      const fill = parse(style.backgroundColor);
      if (fill === null) {
        return `a colour it cannot read (${style.backgroundColor})`;
      }
      result = over(fill, result);
    }
    return result;
  };

  const failures: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const element = node.parentElement;
    const words = (node.textContent ?? "").trim();
    // An icon font draws a picture, not words; stacked icons (a level badge) would read as faint text.
    if (element === null || seen.has(element) || /^[\uE000-\uF8FF]*$/.test(words)) {
      continue;
    }
    seen.add(element);
    const box = element.getBoundingClientRect();
    const skipped = "[inert], :disabled, [aria-disabled=true], option, script, style";
    if (box.width < 2 || box.height < 2 || element.closest(skipped) !== null) {
      continue;
    }
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 1) {
      continue;
    }
    const back = behind(element);
    const ink = parse(style.color);
    const name = `<${element.tagName.toLowerCase()}> "${(element.textContent ?? "").trim().slice(0, 30)}"`;
    // What cannot be measured is a failure, not a pass: a page may not hide text from the check.
    if (typeof back === "string") {
      failures.push(`${name} over ${back}, which the contrast check cannot measure`);
      continue;
    }
    if (ink === null) {
      failures.push(`${name} in a colour it cannot read (${style.color})`);
      continue;
    }
    const text = over(ink, back);
    const [light = 0, dark = 0] = [luminance(text), luminance(back)].toSorted((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    const size = Number.parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const needed = large ? limits[1] : limits[0];
    if (ratio < needed) {
      failures.push(`${name} ${ratio.toFixed(2)}:1, needs ${needed}:1`);
    }
  }
  return failures;
}

/**
 * Reads every image the page draws and returns those that did not load: an `<img>` with no picture (a wrong path, a
 * missing file, a blocked address, an empty `src`) and a CSS background image that fails to load. An image still
 * loading is waited for, up to five seconds. Runs inside the browser, so it may only use what it is given.
 */
export async function brokenImagesOf(): Promise<string[]> {
  const broken: string[] = [];
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate sends only this function's source.
  const settled = (image: HTMLImageElement): Promise<void> =>
    new Promise((resolve) => {
      if (image.complete) {
        resolve();
        return;
      }
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
      setTimeout(resolve, 5000);
    });
  for (const image of document.querySelectorAll("img")) {
    image.loading = "eager";
    await settled(image);
    if (image.naturalWidth === 0) {
      broken.push(`<img> "${image.getAttribute("src") ?? ""}" shows no picture`);
    }
  }
  const backgrounds = new Set<string>();
  for (const element of document.querySelectorAll("*")) {
    for (const found of getComputedStyle(element).backgroundImage.matchAll(
      /url\(\s*(["']?)(.*?)\1\s*\)/g,
    )) {
      backgrounds.add(found[2] ?? "");
    }
  }
  for (const source of backgrounds) {
    const loaded = await new Promise<boolean>((resolve) => {
      const probe = new Image();
      probe.addEventListener("load", () => resolve(probe.naturalWidth > 0), { once: true });
      probe.addEventListener("error", () => resolve(false), { once: true });
      probe.src = source;
      setTimeout(() => resolve(false), 5000);
    });
    if (!loaded) {
      broken.push(`a background image "${source}" did not load`);
    }
  }
  return broken;
}

const LIMITS = [MIN_CONTRAST, MIN_CONTRAST_LARGE] as const;

/** The images of the open page that did not load. */
export function readBrokenImages(page: Page): Promise<string[]> {
  return page.evaluate(brokenImagesOf);
}

/** The contrast problems of the open page, as drawn now. */
export function readContrast(page: Page): Promise<string[]> {
  return page.evaluate(contrastOf, LIMITS);
}

/** Turns off transitions and animations, so a hovered or focused state is at its final colour the moment it is read. */
const NO_MOTION =
  "*, *::before, *::after { transition: none !important; animation: none !important; }";

/** Waits for the page to draw what it has changed (one frame), so a state the pointer or keyboard just set is read. */
const nextFrame = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

/**
 * Reads the contrast of the controls the pointer can rest on and the keyboard can reach: each one hovered, then
 * focused, because a state colour is where light text lands on a light fill. `chrome` is the top bar and the
 * navigation (read once per kind of page), else the first controls of the page body. Motion is turned off for the
 * read, so a state is read at once and not after a fixed wait (the waits were most of the layout check's time).
 */
export async function expectStateContrast(
  page: Page,
  where: string,
  scope: "chrome" | "body",
): Promise<void> {
  const selector =
    scope === "chrome"
      ? "header a, header button, nav#shell-navigation a, nav#shell-navigation button"
      : "main a, main button, main summary";
  const targets = page.locator(selector).filter({ visible: true });
  const count = Math.min(await targets.count(), scope === "chrome" ? 12 : 5);
  await page.addStyleTag({ content: NO_MOTION });
  await page.keyboard.press("Tab");
  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);
    const name = (await target.textContent())?.trim().slice(0, 30) ?? "";
    await target.hover({ timeout: 3000 });
    await nextFrame(page);
    expect
      .soft(await target.evaluate(contrastOf, LIMITS), `${where}: "${name}" hovered`)
      .toEqual([]);
    await target.focus();
    await nextFrame(page);
    expect
      .soft(await target.evaluate(contrastOf, LIMITS), `${where}: "${name}" focused`)
      .toEqual([]);
    // Its name or its info stands beside it while it is pointed at or focused, and may lie over the next one.
    await target.blur();
    await page.mouse.move(0, 0);
    await nextFrame(page);
    // An info button opens its explanation on hover and focus; close it, so it does not cover the next control.
    await target.blur();
    await page.mouse.move(0, 0);
  }
  await page.mouse.move(0, 0);
}

/** The words a page shows while its data is on the way, in both languages (the skeleton and the "Loading…" lines). */
const LOADING = new RegExp(`${MESSAGES["common.loading"].en}|${MESSAGES["common.loading"].ar}`);

/**
 * Waits until no request of the page is open and none has started or ended for 300ms, then until the page's main area
 * no longer shows a skeleton or a "Loading…" line (a page that has not hydrated yet can be quiet and still empty), then
 * for the requests that its data then asked for. Fails after five seconds of either wait, so a page never counts as read
 * before it has its data.
 */
export async function waitUntilSettled(page: Page, where: string): Promise<void> {
  await settleRequests(page);
  const loading = page
    .locator("main [role='status']")
    .filter({ hasText: LOADING })
    .filter({ visible: true });
  await expect(loading, `${where}: still showing its loading state`).toHaveCount(0, {
    timeout: SETTLE_LIMIT_MS,
  });
  await settleRequests(page);
}

/** A number as the pages write it: Western digits, or Arabic-Indic ones, with separators. */
const NUMBER = "[\\d٠-٩٬,.]+";

/**
 * The text to look for. A plain text is found anywhere in an element, ignoring case. A catalog text with slots
 * (`{count}`, `{date}`) must be an element's whole text, ignoring case: a `count` slot stands for a number and any other
 * slot for whatever the page puts there. Whole text, so a title or a button that holds the same words around the slot
 * (a "Words" heading, an "Allowed name words" title) never stands in for the line that shows the data.
 */
function readyPattern(ready: string): string | RegExp {
  if (!/\{\w+\}/.test(ready)) {
    return ready;
  }
  const source = ready
    .split(/(\{\w+\})/)
    .map((part) => {
      if (part === "{count}") {
        return NUMBER;
      }
      return /^\{\w+\}$/.test(part) ? ".+?" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${source}$`, "i");
}

/**
 * Opens a page in a language and waits until its main area shows the given text and it has its data. A page that opens
 * on the error state because the API stalled for a moment is opened again, not read as it is.
 */
export async function openPage(
  page: Page,
  language: "en" | "ar",
  path: string,
  ready: string,
  where: string,
): Promise<void> {
  await expect(async () => {
    await page.goto(`/${language}${path}`);
    // Inside the main area: the shell around it paints its own labels at once, before the page has its data.
    await expect(
      page.locator("main").getByText(readyPattern(ready)).filter({ visible: true }).first(),
    ).toBeVisible({ timeout: 6000 });
  }).toPass({ timeout: 40_000 });
  await waitUntilSettled(page, where);
}

/** From this width on a sheet lies on the page as it is printed (`report.module.css`); under it, it is a page like others. */
const PAPER_FROM_PX = 1152;

/** The open page's layout problems, as the check sees them; `paper` finds the sheets on it that are there to be printed. */
export function readLayout(
  page: Page,
  minText = MIN_TEXT_PX,
  paper?: string,
): Promise<LayoutProblems> {
  const printed = (page.viewportSize()?.width ?? 0) >= PAPER_FROM_PX;
  return page.evaluate(measure, {
    screen: minText,
    print: PAPER_TEXT_PX,
    paper: printed ? paper : undefined,
  });
}

/**
 * Fails the test when the open page scrolls sideways, has controls or lines of text on top of each other, text under
 * 14px, or words squeezed apart. On the sheets that `paper` finds, printed as they lie there, 8 points are enough.
 */
export async function expectCleanLayout(page: Page, where: string, paper?: string): Promise<void> {
  const problems = await readLayout(page, MIN_TEXT_PX, paper);
  expect.soft(problems.overflow, `${where}: scrolls sideways by ${problems.overflow}px`).toBe(0);
  expect.soft(problems.overlaps, `${where}: controls on top of each other`).toEqual([]);
  expect.soft(problems.textOverlaps, `${where}: text on top of text or a control`).toEqual([]);
  expect
    .soft(problems.smallText, `${where}: text under ${MIN_TEXT_PX}px, or 8 points on paper`)
    .toEqual([]);
  expect.soft(problems.brokenWords, `${where}: words broken across lines`).toEqual([]);
  expect
    .soft(problems.cramped, `${where}: text or controls crammed into a narrow column`)
    .toEqual([]);
  expect.soft(problems.nestedBoxes, `${where}: a box inside another box`).toEqual([]);
  expect.soft(await readBrokenImages(page), `${where}: images that did not load`).toEqual([]);
  expect.soft(await readContrast(page), `${where}: text without enough contrast`).toEqual([]);
}

/** The widths of the phones people hold, from the narrowest on. */
const PHONE_WIDTHS = [320, 360, 390];

/**
 * Fails the test when controls of the open page lie on top of each other at a phone's width: a head with a short title
 * has room beside it for a button at one width, or in one language, and not in the others. The window is put back.
 */
export async function expectControlsApart(page: Page, where: string): Promise<void> {
  const before = page.viewportSize();
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: 780 });
    const { overlaps } = await readLayout(page);
    expect.soft(overlaps, `${where} at ${width}px: controls on top of each other`).toEqual([]);
  }
  if (before !== null) {
    await page.setViewportSize(before);
  }
}

/**
 * What is wrong with the desktop navigation column, read inside the browser: it must end on the screen (a column that
 * runs past it can never be scrolled to its last line), show the open page's link (or the link its tab belongs to), and
 * reach its last line, a link or a folded group, by scrolling the column alone. The column may scroll on its own when its
 * lines outgrow the screen; it must not push the page. Empty below 64rem, where the navigation is the phone menu, and on
 * a page with no navigation. The column's scroll position is put back, so the page is read as it opened.
 */
export function navProblemsOf(): string[] {
  const column = document.querySelector("nav#shell-navigation");
  if (column === null || window.innerWidth < 1024) {
    return [];
  }
  const problems: string[] = [];
  const frame = column.getBoundingClientRect();
  if (frame.bottom > window.innerHeight + 1) {
    problems.push(
      `the column ends ${Math.round(frame.bottom - window.innerHeight)}px below the screen`,
    );
  }
  const shows = (link: Element) => {
    const box = link.getBoundingClientRect();
    return box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1;
  };
  const current = column.querySelector("[aria-current]");
  if (current !== null && !shows(current)) {
    problems.push(`the open page's link (${current.textContent.trim()}) is out of view`);
  }
  const last = [...column.querySelectorAll<HTMLElement>("a, button")]
    .filter((line) => line.offsetParent !== null)
    .pop();
  if (last !== undefined) {
    const before = column.scrollTop;
    column.scrollTop = column.scrollHeight;
    if (!shows(last)) {
      problems.push(`the last line (${last.textContent.trim()}) cannot be scrolled into view`);
    }
    column.scrollTop = before;
  }
  return problems;
}

/**
 * Fails the test when the desktop navigation column runs off the screen, hides the open page's link or cannot reach its
 * last line (ADR-366, amended by ADR-378: the column scrolls on its own, so a new link never needs a regroup).
 */
export async function expectNavReachable(page: Page, where: string): Promise<void> {
  expect.soft(await page.evaluate(navProblemsOf), `${where}: navigation`).toEqual([]);
}
