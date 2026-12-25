import type { JoinedVia } from "#test/expedition/history";
import type { GuestName, PlayerName } from "#test/expedition/people";
import type { QuestKey } from "#test/expedition/trail-content";

/**
 * Who walked the trail so far. Each line is one player: how they joined, yesterday's quests, then today's, in the order
 * played. The scores follow from the quests' points, the streak bonus (10 a day from the second) and the bonuses.
 */

export type Step = Readonly<{
  quest: QuestKey;
  /** Plays of a type with its own answer: the option, the answers, the text or the stamps. */
  vote?: string;
  right?: 1 | 2 | 3;
  survey?: Readonly<{ rate: number; best: string; wish?: string }>;
  text?: string;
  /** A text still waiting for the team; without it the text was approved. */
  waiting?: true;
  stamps?: number;
  /** The guide scanned the player's code. */
  guided?: true;
}>;

const gate: Step = { quest: "gate" };
const gateGuided: Step = { quest: "gate", guided: true };
const password: Step = { quest: "password" };
const souk: Step = { quest: "souk" };
const share: Step = { quest: "share" };
const palms: Step = { quest: "palms" };
const passport: Step = { quest: "passport", stamps: 3 };
const stamps = (count: number): Step => ({ quest: "passport", stamps: count });
const tune = (vote: "samri" | "oud" | "flute"): Step => ({ quest: "tune", vote });
const quiz = (right: 1 | 2 | 3): Step => ({ quest: "starlight", right });
const wish = (text: string): Step => ({ quest: "wish", text });
const wishSent = (text: string): Step => ({ quest: "wish", text, waiting: true });
const survey = (rate: number, best: string, words?: string): Step => ({
  quest: "survey",
  survey: { rate, best, ...(words === undefined ? {} : { wish: words }) },
});

type Line = readonly [
  name: GuestName | "Noura",
  via: JoinedVia,
  yesterday: readonly Step[],
  today: readonly Step[],
];

export const DIARY: readonly Line[] = [
  [
    "Rakan",
    "qr",
    [gate, password, tune("oud"), souk],
    [passport, quiz(3), wish("أتمنى أن يجد كل ضيف مكانًا تحت النجوم."), share],
  ],
  [
    "Dana_K",
    "link",
    [gate, password, souk, tune("samri")],
    [
      passport,
      quiz(3),
      survey(5, "lights", "A night boat on the wadi."),
      wishSent("May the lanterns guide everyone home."),
    ],
  ],
  [
    "Yazeed",
    "qr",
    [gateGuided, password, souk],
    [
      quiz(2),
      wish("May every traveler find shade and a warm cup."),
      share,
      survey(4, "food", "مزيد من أركان القهوة."),
    ],
  ],
  ["LamaS", "public_list", [gate, password, tune("samri")], [souk, passport, survey(5, "crafts")]],
  ["Faisal10", "code", [], [gate, password, souk, passport, quiz(2), palms]],
  [
    "Hessa",
    "link",
    [gate, password, souk, tune("oud"), survey(5, "stars", "تلسكوب أكبر للأطفال.")],
    [stamps(1), quiz(3), wishSent("أتمنى لكل مسافر رفيقًا طيبًا.")],
  ],
  [
    "Noura",
    "qr",
    [gate, password, tune("oud"), souk],
    [stamps(2), quiz(2), wishSent("أتمنى أن يبقى الوادي أخضر كل عام.")],
  ],
  ["Saud_99", "code", [gateGuided, password, souk], [quiz(1), survey(3, "food")]],
  ["Jood", "public_list", [gate, password, tune("flute")], [souk, stamps(2)]],
  ["Nasser77", "qr", [gate, password, souk], []],
  [
    "Reem_RUH",
    "link",
    [],
    [gate, password, souk, quiz(2), stamps(1), wishSent("I wish for rain on the wadi.")],
  ],
  ["Abdulaziz", "qr", [gateGuided, password, souk, tune("oud"), survey(4, "crafts")], []],
  ["Shahad", "public_list", [gate, password], [souk]],
  ["Turki_A", "qr", [gate, password, souk, stamps(2)], []],
  ["Layan", "code", [], [gate, password, souk]],
  ["Khalid_M", "link", [gate, password, tune("samri")], []],
  ["Munira", "qr", [gateGuided, password, tune("oud")], []],
  ["Omar_Q", "code", [], [gate, quiz(2)]],
  ["Wejdan", "public_list", [gate, password], []],
  ["Bader21", "qr", [], [gate, password]],
  ["Aseel", "link", [gate, souk], []],
  ["Majed", "code", [], [gateGuided]],
  ["Ghada_H", "public_list", [password], []],
  ["Ziyad", "qr", [], [gate, survey(4, "lights", "Longer opening hours, please.")]],
  ["Sultana", "link", [gateGuided], []],
  ["Meshal08", "qr", [], [gate]],
  ["Taraf", "code", [], []],
];

/** Two travelers who met: when, as a share of that day's play, then who scanned whom. */
export const MEETINGS: readonly (readonly [
  day: "yesterday" | "today",
  share: number,
  scanner: PlayerName,
  shown: PlayerName,
])[] = [
  ["yesterday", 0.62, "Rakan", "Dana_K"],
  ["yesterday", 0.7, "Yazeed", "LamaS"],
  ["yesterday", 0.78, "Nasser77", "Saud_99"],
  ["today", 0.45, "Yazeed", "Jood"],
  ["today", 0.58, "Shahad", "Jood"],
  ["today", 0.66, "Nasser77", "Omar_Q"],
  ["today", 0.74, "Layan", "Majed"],
  ["today", 0.82, "Noura", "Hessa"],
];
