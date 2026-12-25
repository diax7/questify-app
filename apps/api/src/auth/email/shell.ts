import { EXPEDITION, type Language } from "@questify/shared";
import type { EmailMessage } from "#src/auth/email/sender";

/**
 * The one frame of every email (console spec (h)): "Questify" on pine, one big code or one button, an Arabic and an
 * English half with a line between them. A template gives plain words; this file builds the subject, the text copy and
 * the HTML copy from them, and is the only place that writes a tag.
 *
 * Safe by construction: every word is escaped, a value put into a sentence (`line`) cannot turn the words around it, a
 * link is http or https, and the HTML holds no picture, font, script or address besides the links it was given.
 */

type Piece = string | Readonly<{ value: string }>;
/** One sentence: plain words, or words with values among them (`line`). */
export type Line = string | readonly Piece[];

/** Control characters, line breaks and the marks that turn the direction of a text. */
const UNSAFE = /[\p{Cc}\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

/**
 * A sentence with values in it, such as an organizer's name: line`Join "${name}"`. Each value stands apart, so a name in
 * the other script keeps its own direction and the sentence keeps its own.
 */
export function line(words: TemplateStringsArray, ...values: readonly string[]): Line {
  return words.flatMap((word, index): Piece[] => {
    const value = values[index];
    return value === undefined ? [word] : [word, { value: value.replace(UNSAFE, "") }];
  });
}

/** A link and its words: "Accept the invite" on the button, "Accept the invite: https://…" in the text copy. */
export type Action = Readonly<{ label: string; url: string }>;

/** A page's address in a language: each half of an email opens the page in its own language. */
export type LinkFor = (language: Language) => string;

/** One thing of a list (the team's digest): its name is the link. */
export type Item = Readonly<{ title: string; lines: readonly Line[]; url: string }>;

/** What an email says in one language, in the order it is read. */
export type Half = Readonly<{
  subject: string;
  /** The heading; the subject when left out. Before a code it names the code in the text copy as well. */
  title?: string;
  lines?: readonly Line[];
  items?: readonly Item[];
  /** The one thing to do, as a button. */
  action?: Action;
  /** How long it works, and what to do when it was not you. */
  notes?: readonly Line[];
  /** A quieter link under everything else. */
  second?: Action;
}>;

export type Mail = Readonly<{
  /** The reader's language, when the request told us: its half comes first. Arabic first without it. */
  lang?: Language | undefined;
  /** A code to type, shown big under each heading. */
  code?: string;
  ar: Half;
  en: Half;
}>;

export type MailContent = Required<Pick<EmailMessage, "subject" | "text" | "html">>;

const LANGUAGES = { ar: ["ar", "en"], en: ["en", "ar"] } as const satisfies Record<
  Language,
  readonly Language[]
>;

/** Builds an email. @throws when a link is not an http or https address. */
export function mail(input: Mail): MailContent {
  const order = LANGUAGES[input.lang ?? "ar"];
  return {
    subject: order.map((language) => input[language].subject).join(" | "),
    text: order.map((language) => textOf(input[language], input.code)).join("\n\n"),
    html: page(input, order),
  };
}

// ---------------------------------------------------------------- the text copy

const plain = (words: Line): string =>
  typeof words === "string"
    ? words
    : words.map((piece) => (typeof piece === "string" ? piece : piece.value)).join("");

const linkText = (action: Action): string => `${action.label}: ${safeUrl(action.url)}`;

function textOf(half: Half, code: string | undefined): string {
  const lines = [
    ...(half.lines ?? []).map(plain),
    ...(code === undefined ? [] : [`${half.title ?? half.subject}: ${code}`]),
    ...(half.items ?? []).flatMap((item) => [
      `- ${item.title}`,
      ...item.lines.map((words) => `  ${plain(words)}`),
      `  ${safeUrl(item.url)}`,
    ]),
    ...(half.action === undefined ? [] : [linkText(half.action)]),
    ...(half.notes ?? []).map(plain),
    ...(half.second === undefined ? [] : [linkText(half.second)]),
  ];
  return lines.join("\n");
}

// ---------------------------------------------------------------- the HTML copy

const ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const encode = (text: string): string => text.replace(/[&<>"']/g, (mark) => ESCAPES[mark] ?? mark);

/** The address as it was given, once it reads as one http or https address without spaces. */
function safeUrl(address: string): string {
  const parsed = /\s/.test(address) ? null : URL.parse(address);
  if (parsed === null || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    // Never the address itself: it can hold a one-use token.
    throw new Error("An email link must be an http or https address.");
  }
  return address;
}

const C = EXPEDITION;
/** Fonts the reader's own device has; nothing is loaded. */
const FONT = "-apple-system,'Segoe UI',Roboto,'Noto Sans Arabic',Tahoma,Arial,sans-serif";
const SERIF = `Georgia,'Times New Roman',${FONT}`;
const SPACE = { start: 28, wide: 600 } as const;
/** How a language stands on the page. */
const SIDES = {
  ar: { dir: "rtl", start: "right", heading: FONT },
  en: { dir: "ltr", start: "left", heading: SERIF },
} as const satisfies Record<Language, Readonly<{ dir: string; start: string; heading: string }>>;

const markup = (words: Line): string =>
  typeof words === "string"
    ? encode(words)
    : words
        .map((piece) =>
          typeof piece === "string" ? encode(piece) : `<bdi>${encode(piece.value)}</bdi>`,
        )
        .join("");

const paragraph = (words: Line, style: string): string =>
  `<p style="margin:0 0 12px;${style}">${markup(words)}</p>`;
const BODY = `font:400 16px/26px ${FONT};color:${C.ink}`;
const QUIET = `font:400 14px/22px ${FONT};color:${C.shade}`;

/** Six digits, wide apart by style only: a copied code is still six digits. */
const codeBox = (code: string): string =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px"><tr>` +
  `<td dir="ltr" align="center" bgcolor="${C.page}" style="padding:18px 8px 18px 16px;border:1px solid ${C.rule};border-radius:14px;` +
  `font:700 32px/40px Consolas,Menlo,'Courier New',monospace;letter-spacing:8px;color:${C.ink};background:${C.page}">${encode(code)}</td></tr></table>`;

const button = (action: Action): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px"><tr>` +
  `<td align="center" bgcolor="${C.pine}" style="border-radius:14px;background:${C.pine};mso-padding-alt:13px 26px">` +
  `<a href="${encode(safeUrl(action.url))}" style="display:inline-block;padding:13px 26px;font:700 16px/22px ${FONT};color:${C.cream};text-decoration:none">` +
  `${encode(action.label)}</a></td></tr></table>`;

const quietLink = (label: string, url: string, style: string): string =>
  `<a href="${encode(safeUrl(url))}" style="${style};color:${C.pine};text-decoration:underline">${encode(label)}</a>`;

const itemBlock = (item: Item, side: string): string =>
  `<div style="margin:0 0 14px;padding:2px 14px;border-${side}:3px solid ${C.gold}">` +
  `<p style="margin:0 0 4px">${quietLink(item.title, item.url, `font:700 16px/26px ${FONT}`)}</p>` +
  `${item.lines.map((words) => `<p style="margin:0;${QUIET}">${markup(words)}</p>`).join("")}</div>`;

const secondLink = (action: Action): string =>
  `<p style="margin:0 0 12px">${quietLink(action.label, action.url, `font:400 14px/22px ${FONT}`)}</p>`;

/** A part that an email may leave out. */
const shown = <Part>(part: Part | undefined, draw: (part: Part) => string): string =>
  part === undefined ? "" : draw(part);

/** One language's half: its own direction, and everything in it starts at that language's side. */
function halfHtml(half: Half, language: Language, code: string | undefined): string {
  const { dir, start, heading } = SIDES[language];
  const parts = [
    `<h1 style="margin:0 0 12px;font:700 23px/32px ${heading};color:${C.ink}">${encode(half.title ?? half.subject)}</h1>`,
    ...(half.lines ?? []).map((words) => paragraph(words, BODY)),
    shown(code, codeBox),
    ...(half.items ?? []).map((item) => itemBlock(item, start)),
    shown(half.action, button),
    ...(half.notes ?? []).map((words) => paragraph(words, QUIET)),
    shown(half.second, secondLink),
  ];
  return (
    `<tr><td dir="${dir}" lang="${language}" align="${start}" ` +
    `style="padding:${SPACE.start}px ${SPACE.start}px 16px;text-align:${start}">${parts.join("")}</td></tr>`
  );
}

const RULE =
  `<tr><td style="padding:0 ${SPACE.start}px"><div style="border-top:1px solid ${C.rule};font-size:0;line-height:0">` +
  `&nbsp;</div></td></tr>`;

function page(input: Mail, order: readonly Language[]): string {
  const first = order[0] ?? "ar";
  const halves = order.map((language) => halfHtml(input[language], language, input.code));
  return [
    `<!doctype html><html lang="${first}" dir="${SIDES[first].dir}"><head><meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">`,
    // Without this some phones turn a code or a date into a link of their own.
    `<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">`,
    `<title>${encode(input[first].subject)}</title></head>`,
    `<body style="margin:0;padding:0;background:${C.page}">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}">`,
    `<tr><td align="center" style="padding:24px 12px">`,
    `<table role="presentation" width="${SPACE.wide}" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" `,
    `style="width:100%;max-width:${SPACE.wide}px;background:${C.cream};border-radius:18px;overflow:hidden">`,
    `<tr><td dir="ltr" align="center" bgcolor="${C.pine}" style="padding:18px ${SPACE.start}px;background:${C.pine};`,
    `font:700 24px/30px ${SERIF};color:${C.cream}">Questify</td></tr>`,
    halves.join(RULE),
    `</table></td></tr></table></body></html>`,
  ].join("");
}
