import {
  MESSAGES,
  maintenanceBodySchema,
  switchesViewSchema,
  type Language,
  type MessageKey,
  type SwitchesView,
  type TuningRow,
} from "@questify/shared";

/** The console's platform switches and tuning numbers (T-703, FR-1405, FR-1769, FR-1770). */
export const SWITCHES_API = "/v1/admin/switches";

export const SWITCH_TABS = ["features", "numbers", "notices"] as const;
export type SwitchTab = (typeof SWITCH_TABS)[number];

export const featurePath = (key: string): string =>
  `${SWITCHES_API}/features/${encodeURIComponent(key)}`;
export const tuningPath = (key: string): string =>
  `${SWITCHES_API}/tuning/${encodeURIComponent(key)}`;

/** Answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readSwitches(body: unknown): SwitchesView | undefined {
  const parsed = switchesViewSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** The message key of a feature's or number's name (the newer names are `hq.…`), or undefined for one without a name. */
export function nameKeyOf(kind: "feature" | "number", key: string): MessageKey | undefined {
  const ids = [`console.switches.${kind}.${key}`, `hq.${kind}.${key}`];
  return ids.find((id) => Object.hasOwn(MESSAGES, id)) as MessageKey | undefined;
}

/** What players read in place of something that is off, as it is written: one language is enough. */
export type MessageDraft = Readonly<Record<Language, string>>;
export const NO_MESSAGE: MessageDraft = { ar: "", en: "" };
/** The longest message the API takes. */
export const MESSAGE_MAX = 300;

type MessageFaults = Readonly<Partial<Record<Language, MessageKey>>>;

/**
 * What was typed for players to read: in one language at least, or, where no message is `needed`, in neither. What is
 * wrong with it is said under the language it is about.
 */
export function takeMessage(
  draft: MessageDraft,
  needed: boolean,
):
  | Readonly<{ ok: true; message: MessageDraft | null }>
  | Readonly<{ ok: false; faults: MessageFaults }> {
  const message = { ar: draft.ar.trim(), en: draft.en.trim() };
  if (!needed && message.ar === "" && message.en === "") {
    return { ok: true, message: null };
  }
  const parsed = maintenanceBodySchema.safeParse({ message });
  if (parsed.success) {
    return { ok: true, message: parsed.data.message };
  }
  const refused = new Set(parsed.error.issues.map(({ path }) => path.at(-1)));
  const faults: Partial<Record<Language, MessageKey>> = {};
  for (const language of ["ar", "en"] as const) {
    if (refused.has(language)) {
      faults[language] =
        message[language] === "" ? "console.messages.issue.required" : "hq.text.signs";
    }
  }
  return { ok: false, faults };
}

/** Whole numbers only: "12" is 12; "1.5", "" and "1e3" are not numbers the API takes. */
export const wholeNumberOf = (text: string): number =>
  /^\d{1,9}$/.test(text.trim()) ? Number(text) : Number.NaN;

/** The number typed for a tuning row, when it is whole and inside the row's range. */
export function numberFor(row: TuningRow, text: string): number | undefined {
  const value = wholeNumberOf(text);
  return value >= row.min && value <= row.max ? value : undefined;
}
