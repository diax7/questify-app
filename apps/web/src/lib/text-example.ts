import { DEFAULT_TERMS, interpolate, termFor, wordParams, type Language } from "@questify/shared";

/** What stands in a place of a text in its example: one number for both languages, or one thing by its name in each. */
type Sample = number | string | Readonly<Record<Language, string>>;
type Samples = Readonly<Record<string, Sample>>;

const PRIZE = { ar: "كوب السفر", en: "Travel mug" };
const FRAME = { ar: "إطار النخلة", en: "Palm frame" };
const EVENT = { ar: "شتاء الفوانيس", en: "Winter of Lanterns" };
const QUEST = { ar: "البوابة القديمة", en: "Old gate" };
const CATEGORY = { ar: "البلدة القديمة", en: "Old town" };
const HALL = { ar: "القاعة 2", en: "Hall 2" };
const SESSION = { ar: "كلمة الافتتاح", en: "Opening talk" };
const ACHIEVEMENT = { ar: "المستكشف", en: "Explorer" };
const PLAYER = { ar: "فهد", en: "Fahad" };
const CITY = { ar: "الرياض", en: "Riyadh" };

/** What the places of the product's texts stand for, by their names. */
const SAMPLES: Samples = {
  // Points, XP and what they buy.
  points: 120,
  amount: 120,
  score: 1240,
  balance: 340,
  cost: 300,
  price: 300,
  earned: 480,
  available: 1200,
  xp: 150,
  level: 12,
  next: 7700,
  rank: 3,
  threshold: 500,
  // How many, and of how many.
  count: 3,
  total: 10,
  max: 5,
  limit: 5,
  cap: 5,
  slots: 10,
  needed: 6,
  target: 20,
  progress: 17,
  day: 1000,
  done: 4,
  finished: 4,
  answered: 4,
  position: 4,
  rating: 4,
  n: 2,
  left: 2,
  current: 2,
  step: 2,
  number: 2,
  row: 2,
  column: 3,
  attempt: 3,
  attempts: 3,
  used: 3,
  right: 8,
  correct: 8,
  pairs: 6,
  moves: 14,
  caught: 17,
  items: 25,
  from: 4,
  to: 10,
  // When, and for how long.
  time: "18:30",
  date: { ar: "4 مارس", en: "4 March" },
  deadline: { ar: "4 مارس 18:30", en: "4 March 18:30" },
  weekday: { ar: "الأحد", en: "Sunday" },
  span: { ar: "15 د", en: "15 min" },
  minutes: 15,
  seconds: 30,
  days: 5,
  distance: 80,
  percent: 40,
  // Who, what and where.
  name: PRIZE,
  names: { ar: "نورة، فهد", en: "Noura, Fahad" },
  player: PLAYER,
  username: "fahad",
  item: PRIZE,
  prize: PRIZE,
  reward: PRIZE,
  event: EVENT,
  quest: QUEST,
  title: QUEST,
  titles: SESSION,
  category: CATEGORY,
  place: HALL,
  city: CITY,
  booth: "B12",
  tier: { ar: "ذهبي", en: "Gold" },
  reach: { ar: "ابلغ الدرجة الذهبية في إنجاز المستكشف", en: "Reach gold in Explorer" },
  label: { ar: "البوابة 1", en: "Gate 1" },
  action: { ar: "استلام", en: "Collect" },
  status: { ar: "مفتوحة", en: "Open" },
  state: { ar: "مقلوبة", en: "face down" },
  picture: { ar: "نخلة", en: "palm" },
  reason: { ar: "مساعدة إضافية", en: "Extra help" },
  note: { ar: "أضف موقع الفعالية.", en: "Add the event's location." },
  text: CITY,
  answer: CITY,
  option: { ar: "الأخضر", en: "Green" },
  word: { ar: "واحة", en: "OASIS" },
  letter: { ar: "و", en: "O" },
  mark: { ar: "في مكانه", en: "in its place" },
  // Addresses, devices and versions: the same in both languages.
  email: "help@example.com",
  contact: "name@example.com",
  sentTo: "name@example.com",
  domains: "example.com",
  host: "example.com",
  device: "iPhone",
  client: "iPhone",
  facts: "iPhone · 3.2.0",
  version: "3.2.0",
};

const PERSON: Samples = { name: PLAYER };
const LEFT = "04:30";

/** Where a place stands for something else than in most texts. */
const ELSEWHERE: readonly (readonly [RegExp, Samples])[] = [
  // A number that decides the form of the word beside it.
  [/Few$|\.few$/, { count: 5, days: 5 }],
  [/Many$|\.many$/, { count: 12, days: 12 }],
  [/\.hundredMany$/, { count: 100 }],
  // A wait instead of a time of day.
  [/(?:In|[Ll]eft|\.pickup|\.ruleTime|\.collecting)$/, { time: LEFT }],
  [/\.usedDaysAgo$/, { days: { ar: "3 أيام", en: "3 days" } }],
  // Whose name it is.
  [/^(?:awards|block)\./, PERSON],
  [/^(?:meet|photoWall)\./, { name: "fahad" }],
  [/^eventPill\./, { name: EVENT }],
  [/^(?:questsTab|scanner|community)\./, { name: CATEGORY }],
  [/^(?:achievements|sync|journey)\.|\.fromAchievement$/, { name: ACHIEVEMENT, item: FRAME }],
  [/^sponsors\.|\.sponsor$/, { name: { ar: "مقهى النخلة", en: "Palm Café" } }],
  [/^mapsView\./, { name: HALL }],
  [/^agenda\.(?!quest$)|\.session$/, { title: SESSION }],
  [/^level\.|Titled$/, { title: ACHIEVEMENT, next: 13 }],
  [/^souk\.|\.redeem/, { title: PRIZE }],
  // Points with their word, as the balance is written.
  [/^souk\.returned$|^town\.toPlaceSaid$/, { amount: { ar: "نقاط: 120", en: "120 points" } }],
  // What an answer or an account was refused for, and an answer's letters.
  [/^submission\./, { reason: { ar: "الصورة غير واضحة", en: "The photo isn't clear" } }],
  [/^submission\.counter$/, { count: 140, max: 500 }],
  [/^ban\./, { reason: { ar: "الغش", en: "Cheating" } }],
  // A place in the ranking, or in the line for a bonus.
  [/^town\.toPlace|^quest\.firstBonus\./, { place: 3 }],
  // The points one person may give, and a game's own score.
  [/^(?:awards|operator)\./, { limit: 500, left: 300 }],
  [/^(?:games|play)\./, { score: 17 }],
  [/^locker\./, { items: { ar: "إطار النخلة، خلفية الواحة", en: "Palm frame, Oasis backdrop" } }],
  [/^daily\./, { state: { ar: "إجابة صحيحة", en: "right answer" } }],
];

/** The words an event may rename, as Questify has them; the currency at the start of a line has its capital. */
const wordsIn = (text: string, language: Language): Samples => ({
  ...wordParams(DEFAULT_TERMS, language),
  currency: termFor(
    DEFAULT_TERMS.currency,
    language,
    text.startsWith("{currency}") ? undefined : 2,
  ),
});

const said = (sample: Sample, language: Language): number | string =>
  typeof sample === "object" ? sample[language] : sample;

/** A text as a player reads it, with the same made-up values in both languages. */
export function exampleOf(key: string, text: string, language: Language): string {
  const samples: Samples = Object.assign(
    { ...SAMPLES, ...wordsIn(text, language) },
    ...ELSEWHERE.filter(([keys]) => keys.test(key)).map(([, own]) => own),
  );
  const values = Object.entries(samples).map(
    ([name, sample]) => [name, said(sample, language)] as const,
  );
  return interpolate(text, Object.fromEntries(values), language);
}
