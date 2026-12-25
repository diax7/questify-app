import { EXPEDITION } from "#src/design/expedition";

/** The pictures for an event that has none of its own. The app and the web each hold a file under every name. */
export const EVENT_COVERS = [
  "cover-campus",
  "cover-expo",
  "cover-festival",
  "cover-garden",
  "cover-mountain",
  "cover-seaside",
] as const;

export type EventCover = (typeof EVENT_COVERS)[number];

/**
 * What an event's name can speak of, and the place that shows it. The first that fits is taken: where the event is comes
 * before what it is, so a festival on the beach stands at the sea. A word with a second meaning is not here: دورة and
 * "course" are also a round of games, and جزيرة is the island and all of Arabia.
 */
const SPOKEN: readonly (readonly [cover: EventCover, words: string])[] = [
  [
    "cover-seaside",
    "sea coast beach marina harbour harbor port island corniche boat diver diving pearl coral" +
      " بحر ساحل شاطئ مرسى ميناء كورنيش غوص لؤلؤ مرجان",
  ],
  [
    "cover-mountain",
    "mountain desert dune camp camping hike hiking canyon جبل جبال صحراء كثبان مخيم تخييم بادية",
  ],
  [
    "cover-garden",
    "garden park oasis rose flower palm farm picnic coffee" +
      " حديقة حدائق واحة ورد زهور نخيل مزرعة بستان قهوة",
  ],
  [
    "cover-campus",
    "campus university college school student academy training hackathon science book reading" +
      " جامعة كلية مدرسة طلاب أكاديمية تدريب هاكاثون علوم كتاب قراءة",
  ],
  [
    "cover-expo",
    "conference summit forum expo exhibition congress symposium talk meetup circle" +
      " مؤتمر قمة منتدى معرض ملتقى ندوة لقاء حلقة",
  ],
  [
    "cover-festival",
    "festival market souk souq bazaar fair carnival season concert music lantern night" +
      " مهرجان سوق بازار كرنفال موسم حفل فوانيس ليلة ليالي",
  ],
];

/** For a name that speaks of none of them. The sea, a campus or a lectern would promise something that is not there. */
const ANYWHERE = ["cover-festival", "cover-garden", "cover-mountain"] as const;

/** Letters that people write in more than one way are one letter here, and the marks on them are none. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u0640\u064B-\u0652]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");

/** A word as it stands in a name: one or many in English, and in Arabic with what is written onto its front. */
const formsOf = (word: string): readonly string[] =>
  /[a-z]/.test(word)
    ? ["", "s", "es"].map((end) => word + end)
    : ["", "ال", "وال", "بال", "لل"].map((front) => front + word);

/** Every such form with its place in the order above. */
const RANKS: ReadonlyMap<string, number> = new Map(
  SPOKEN.flatMap(([, words], rank) =>
    plain(words)
      .split(" ")
      .flatMap(formsOf)
      .map((form): [string, number] => [form, rank]),
  ),
);

/** An event as the choice of its picture needs it. */
type Named = Readonly<{ id: string; name: Readonly<{ ar: string | null; en: string | null }> }>;

/**
 * The picture of an event that has none of its own: the place its name speaks of. Whole words count, in both languages at
 * once, so it is the same picture for every reader, and its team sees in the dashboard what its players see in the app.
 * An event whose name says nothing about a place keeps one that suits any event, by its id.
 */
export function coverArt({ id, name }: Named): EventCover {
  const words = plain(`${name.en ?? ""} ${name.ar ?? ""}`).split(/[^a-z\u0621-\u064A]+/);
  const first = Math.min(...words.map((word) => RANKS.get(word) ?? SPOKEN.length));
  const spoken = SPOKEN[first]?.[0];
  if (spoken !== undefined) return spoken;
  let sum = 0;
  for (let at = 0; at < id.length; at += 1) sum = (sum * 31 + id.charCodeAt(at)) >>> 0;
  return ANYWHERE[sum % ANYWHERE.length] ?? "cover-festival";
}

/**
 * How an event's name is written on its cover: light words, and a lighter gold for the small label over them, on night
 * that lies this thick over the picture (0 to 1). An organizer can upload any picture, so the words must read on a white
 * one as well (`covers.test.ts`).
 */
export const ON_COVER = {
  ink: EXPEDITION.cream,
  label: EXPEDITION.gleam,
  ground: EXPEDITION.night,
  thick: 0.75,
} as const;
