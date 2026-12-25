import {
  applyStyle,
  cardKey,
  isCardKey,
  readBranding,
  readEventLayout,
  readEventTerms,
  readEventTexts,
  sameLayout,
  termsAsWritten,
  termsInBoth,
  type Branding,
  type EventDockItem,
  type EventLayout,
  type EventStyle,
  type EventTerms,
  type EventTextKey,
  type HomeKey,
  type Language,
  type PreviewLook,
  type Styled,
} from "@questify/shared";
import { contentFault, type ContentFault } from "#src/lib/home-content-editor.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import {
  WORDS,
  checkTerms,
  fieldToMend,
  previewOf,
  refusedTermFieldOf,
  termsBodyOf,
  type TermField,
} from "#src/lib/terms.ts";
import { bodyOf, draftOf, nameInBoth, problemOf, type TextsDraft } from "#src/lib/texts-editor.ts";

/** What the Design pages hold while the organizer edits: the event's look with its words as they are written. */
export type DesignDraft = Readonly<{
  branding: Branding;
  terms: EventTerms;
  texts: TextsDraft;
  layout: EventLayout;
}>;

/** The parts the server keeps apart, in the order they are sent: each has its own address, `PUT …/{part}`. */
const DESIGN_PARTS = ["branding", "terms", "texts", "layout"] as const;
export type DesignPart = (typeof DESIGN_PARTS)[number];

export const draftFrom = (look: PreviewLook): DesignDraft => ({
  ...look,
  terms: termsAsWritten(look.terms),
  texts: draftOf(look.texts),
});

const BODIES: Readonly<Record<DesignPart, (draft: DesignDraft) => unknown>> = {
  branding: ({ branding: { accent, logo = null, banner = null } }) => ({ accent, logo, banner }),
  terms: ({ terms }) => termsBodyOf(terms),
  texts: ({ texts }) => bodyOf(texts),
  layout: ({ layout: { bar, home, info, content, looks } }) => ({
    bar,
    home,
    info,
    content,
    looks,
  }),
};

const same = (part: DesignPart, a: DesignDraft, b: DesignDraft): boolean =>
  part === "layout"
    ? sameLayout(a.layout, b.layout)
    : JSON.stringify(BODIES[part](a)) === JSON.stringify(BODIES[part](b));

/** The parts that hold something the server does not have. */
export const changedParts = (saved: DesignDraft, draft: DesignDraft): readonly DesignPart[] =>
  DESIGN_PARTS.filter((part) => !same(part, saved, draft));

/** The event's words on the phone: one that is still being typed keeps its last whole form. */
function wordsShown(draft: EventTerms, before: EventTerms): EventTerms {
  const whole = previewOf(draft);
  const unfinished = WORDS.filter((word) => !checkTerms({ ...before, [word]: draft[word] }).ok);
  return {
    ...whole,
    ...Object.fromEntries(unfinished.map((word) => [word, before[word]])),
    currency: {
      ...(unfinished.includes("currency") ? before.currency : whole.currency),
      icon: draft.currency.icon,
    },
  };
}

/**
 * What the phone shows of a draft: every part as it would be once saved. What cannot be saved yet (a word without its
 * plural, a slide without a title) is not on it, or still as it was before.
 */
export const lookShown = (draft: DesignDraft, before: PreviewLook): PreviewLook => ({
  branding: draft.branding,
  terms: wordsShown(draft.terms, before.terms),
  texts: problemOf(draft.texts) === null ? readEventTexts(bodyOf(draft.texts)) : before.texts,
  layout: readEventLayout(draft.layout),
});

/** What has to be put right before a draft can be saved. */
export type DesignFault =
  | Readonly<{ part: "terms"; field: TermField }>
  | Readonly<{ part: "texts"; field: Readonly<{ key: EventTextKey; language: Language }> }>
  | Readonly<{ part: "layout"; fault: ContentFault }>;

const FAULTS: Readonly<Record<DesignPart, (draft: DesignDraft) => DesignFault | null>> = {
  branding: () => null,
  terms: ({ terms }) => {
    const checked = checkTerms(terms);
    return checked.ok || checked.field === undefined
      ? null
      : { part: "terms", field: checked.field };
  },
  texts: ({ texts }) => {
    const field = problemOf(texts);
    return field === null ? null : { part: "texts", field };
  },
  layout: ({ layout }) => {
    const fault = contentFault(layout.content);
    return fault === null ? null : { part: "layout", fault };
  },
};

/** The first thing the server would refuse in the parts about to be sent, found here so nothing is sent for it. */
export function firstFault(draft: DesignDraft, parts: readonly DesignPart[]): DesignFault | null {
  for (const part of parts) {
    const fault = FAULTS[part](draft);
    if (fault !== null) return fault;
  }
  return null;
}

/** The tab a fault is put right on. */
export const tabOf = (fault: DesignFault): "texts" | "layout" =>
  fault.part === "layout" ? "layout" : "texts";

const STORED: Readonly<
  Record<DesignPart, (body: Record<string, unknown>) => Partial<DesignDraft>>
> = {
  branding: ({ branding }) => ({ branding: readBranding(branding) }),
  terms: ({ terms }) => ({ terms: termsAsWritten(readEventTerms(terms)) }),
  texts: ({ texts }) => ({ texts: draftOf(readEventTexts(texts)) }),
  layout: ({ layout }) => ({ layout: readEventLayout(layout) }),
};

/** What became of a save: the parts as the server keeps them now, and the ones it did not take with its answer. */
export type DesignSaved = Readonly<{
  kept: Partial<DesignDraft>;
  refused: readonly Readonly<{ part: DesignPart; result: PostResult }>[];
}>;

/** Nobody answered, or nobody is signed in any more: whatever is sent next would end the same way. */
const inVain = ({ ok, status }: PostResult): boolean => !ok && (status === 0 || status === 401);

/** Sends the changed parts one after another. One that is refused keeps none of the others back. */
export async function sendParts(
  draft: DesignDraft,
  parts: readonly DesignPart[],
  put: (part: DesignPart, body: unknown) => Promise<PostResult>,
): Promise<DesignSaved> {
  let kept: Partial<DesignDraft> = {};
  let lost: PostResult | undefined;
  const refused: { part: DesignPart; result: PostResult }[] = [];
  for (const part of parts) {
    // One after another: they are changes to one event, and the history lists them in this order.
    // oxlint-disable-next-line no-await-in-loop
    const result = lost ?? (await put(part, BODIES[part](draft)));
    if (result.ok && isRecord(result.body)) kept = { ...kept, ...STORED[part](result.body) };
    else refused.push({ part, result });
    if (inVain(result)) lost = result;
  }
  return { kept, refused };
}

/** The draft once a save is back: what the server kept, unless the organizer has changed that part again meanwhile. */
export function afterSave(
  draft: DesignDraft,
  sent: DesignDraft,
  kept: Partial<DesignDraft>,
): DesignDraft {
  const untouched = DESIGN_PARTS.filter((part) => draft[part] === sent[part] && part in kept);
  return { ...draft, ...Object.fromEntries(untouched.map((part) => [part, kept[part]])) };
}

/** The word a refused save of `sent` names, when it names one of the form's. */
export function refusedWord({ refused }: DesignSaved, sent: DesignDraft): DesignFault | null {
  const terms = refused.find(({ part }) => part === "terms");
  const field = refusedTermFieldOf(terms?.result.body);
  return field === undefined ? null : { part: "terms", field: fieldToMend(sent.terms, field) };
}

/** What a press on Save found wrong, and the draft it found it in. */
export type DesignFound = Readonly<{ fault: DesignFault; draft: DesignDraft }>;

/** Whether it is still wrong: nothing was changed in that part since, or the same check still stops at the same place. */
export const stillWrong = ({ fault, draft }: DesignFound, now: DesignDraft): boolean =>
  now[fault.part] === draft[fault.part] ||
  JSON.stringify(firstFault(now, [fault.part])) === JSON.stringify(fault);

/** A draft beside what the server has of it, and the look the phone shows for it. */
export type DesignHeld = Readonly<{
  saved: DesignDraft;
  draft: DesignDraft;
  shown: PreviewLook;
}>;

export function heldFrom(look: PreviewLook): DesignHeld {
  const draft = draftFrom(look);
  return { saved: draft, draft, shown: look };
}

const drawn = (held: DesignHeld, draft: DesignDraft): DesignHeld => ({
  ...held,
  draft,
  shown: lookShown(draft, held.shown),
});

/** Changes parts of a draft, from the draft as it is by then: an upload or an Undo comes back later than it began. */
export type DesignChange = (draft: DesignDraft) => Partial<DesignDraft>;

export const withChange = (held: DesignHeld, change: DesignChange): DesignHeld =>
  drawn(held, { ...held.draft, ...change(held.draft) });

/** A change of the layout alone. */
export const inLayout =
  (next: (layout: EventLayout) => EventLayout): DesignChange =>
  ({ layout }) => ({ layout: next(layout) });

/** Back to what the server has. */
export const withoutChanges = (held: DesignHeld): DesignHeld => drawn(held, held.saved);

/** Once a save of `sent` is back with what was kept of it. */
export const withKept = (
  held: DesignHeld,
  sent: DesignDraft,
  kept: Partial<DesignDraft>,
): DesignHeld =>
  drawn({ ...held, saved: { ...held.saved, ...kept } }, afterSave(held.draft, sent, kept));

/** What the server would not keep of a draft just `sent`, and nobody has changed since, goes back to what the server has. */
function refusedBack(held: DesignHeld, sent: DesignDraft): DesignHeld {
  const refused = changedParts(held.saved, held.draft).filter((part) =>
    same(part, sent, held.draft),
  );
  return refused.length === 0
    ? held
    : drawn(held, {
        ...held.draft,
        ...Object.fromEntries(refused.map((part) => [part, held.saved[part]])),
      });
}

/** Where a draft is kept, for what goes on with it when nobody draws it any more. */
export type DesignKeep = Readonly<{
  now: () => DesignHeld | null;
  turn: (step: (held: DesignHeld) => DesignHeld) => void;
}>;

/**
 * Saves a draft whose every choice counts as it is made: one save after another, each with the draft as it is by then, until
 * the server has it all. What it refuses is taken back, and never sent again by itself.
 */
export async function saveAtOnce(
  { now, turn }: DesignKeep,
  send: (held: DesignHeld) => Promise<void>,
): Promise<void> {
  const unsaved = (): DesignHeld | null => {
    const held = now();
    return held !== null && changedParts(held.saved, held.draft).length > 0 ? held : null;
  };
  for (let next = unsaved(); next !== null; next = unsaved()) {
    const sent = next;
    // One after another: the next one is what was chosen while this one was on its way.
    // oxlint-disable-next-line no-await-in-loop
    await send(sent);
    turn((held) => refusedBack(held, sent.draft));
  }
}

/** The text that names each place of the app's bar: an event may give every one a name of its own. */
export const BAR_NAMES: Readonly<Record<EventDockItem, EventTextKey>> = {
  index: "nav.home",
  quests: "nav.quests",
  map: "nav.map",
  scan: "nav.scan",
  rewards: "nav.rewards",
};

/** Questify's own name for something in the app, with the event's words in it. */
export function ownName(draft: DesignDraft, language: Language, key: EventTextKey): string {
  const terms = termsInBoth(draft.terms);
  return translatorFor(language, terms)(key);
}

/** A name in the app's bar as the draft has it: the event's own, which one language gives to both, or Questify's. */
export const nameInBar = (draft: DesignDraft, language: Language, key: EventTextKey): string =>
  nameInBoth(draft.texts, key)[language] || ownName(draft, language, key);

/** The part of a draft that a style sets. */
export const styledOf = ({ branding, terms, layout }: DesignDraft): Styled => ({
  accent: branding.accent,
  icon: terms.currency.icon,
  layout,
});

const withStyled = (draft: DesignDraft, { accent, icon, layout }: Styled): DesignDraft => ({
  ...draft,
  branding: { ...draft.branding, accent },
  terms: { ...draft.terms, currency: { ...draft.terms.currency, icon } },
  layout,
});

/** The draft in a style's colour, coin and arrangement. */
export const inStyle = (draft: DesignDraft, style: EventStyle): DesignDraft =>
  withStyled(draft, applyStyle(styledOf(draft), style));

/**
 * The draft with what a style set taken back, and nothing else: what the organizer wrote since stays. A card made since
 * stands last, as a new one does.
 */
export function withoutStyle(draft: DesignDraft, before: Styled): DesignDraft {
  const { layout } = draft;
  const cards: readonly HomeKey[] = layout.content.cards.map(({ id }) => cardKey(id));
  const { bar, home, looks } = before.layout;
  const order = home.order.filter((key) => !isCardKey(key) || cards.includes(key));
  return withStyled(draft, {
    ...before,
    layout: {
      ...layout,
      bar,
      home: {
        order: [...order, ...cards.filter((key) => !order.includes(key))],
        hidden: [
          ...home.hidden.filter((key) => !isCardKey(key)),
          ...layout.home.hidden.filter(isCardKey),
        ],
      },
      looks: { ...layout.looks, ranking: looks.ranking, celebration: looks.celebration },
    },
  });
}
