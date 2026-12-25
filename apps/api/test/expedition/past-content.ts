import { t } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import type { PastPrize } from "#test/expedition/desk";
import type { PastNews } from "#test/expedition/news";
import type { PlayerName } from "#test/expedition/people";
import type { SideEvent } from "#test/expedition/side-content";

/** The three events that ended: their words, who came, and what they did there. */

/**
 * One player's plays at a past event: the quest and when, as a share of the event from its opening to its end. The three
 * evenings of an event are its shares 0 to 0.14, 0.44 to 0.57 and 0.89 to 0.98.
 */
type Visit = readonly [quest: string, share: number];
export type PastVisit = readonly [name: PlayerName, first: Visit, ...then: Visit[]];

/** Three events that ended, oldest first: two of earlier seasons, and one that closed the evening before the trail. */
export const pastEvents = (clock: Clock) =>
  ({
    clouds: {
      by: "coast",
      name: t("Cloud Village Trail", "درب قرية السحاب"),
      venue: t("Cloud Village, Abha", "قرية السحاب، أبها"),
      code: "CLOUDS",
      startsAt: clock.at(-66, "16:00"),
      endsAt: clock.at(-64, "23:00"),
      cityId: "sa-abha",
      interests: ["travel", "culture"],
      quests: {
        door: {
          title: t("The painted door", "الباب المزخرف"),
          description: t("Find the door with nine colors.", "اعثر على الباب ذي الألوان التسعة."),
          points: 60,
        },
        honey: {
          title: t("Highland honey", "عسل الجبل"),
          description: t("Taste three kinds of honey.", "تذوّق ثلاثة أنواع من العسل."),
          points: 30,
        },
        tower: {
          title: t("The stone tower", "البرج الحجري"),
          description: t(
            "Read the word above the tower’s window.",
            "اقرأ الكلمة المكتوبة فوق نافذة البرج.",
          ),
          points: 40,
          code: "CLOUD",
        },
      },
    },
    coral: {
      by: "coast",
      name: t("Coral Night Walk", "ممشى المرجان الليلي"),
      venue: t("Coral Promenade, Jeddah", "كورنيش المرجان، جدة"),
      code: "CORAL",
      startsAt: clock.at(-41, "17:00"),
      endsAt: clock.at(-39, "23:00"),
      cityId: "sa-jeddah",
      interests: ["art", "family"],
      quests: {
        lamp: {
          title: t("The lighthouse lamp", "مصباح المنارة"),
          description: t("Turn the lamp with the keeper.", "أدر المصباح مع حارس المنارة."),
          points: 50,
        },
        mosaic: {
          title: t("Shell mosaic", "فسيفساء الأصداف"),
          description: t("Add one shell to the wall.", "أضف صدفة واحدة إلى الجدار."),
          points: 30,
        },
        song: {
          title: t("The sailors’ song", "أغنية البحّارة"),
          description: t(
            "Listen to the chorus and enter its last word.",
            "استمع إلى اللازمة وأدخل كلمتها الأخيرة بالإنجليزية.",
          ),
          points: 40,
          code: "HOME",
        },
      },
    },
    stars: {
      by: "owner",
      name: t("Souk of Stars", "سوق النجوم"),
      venue: t("Old Souk Square, Riyadh", "ساحة السوق القديم، الرياض"),
      code: "STARS",
      startsAt: clock.at(-4, "16:00"),
      endsAt: clock.at(-2, "23:00"),
      cityId: "sa-riyadh",
      interests: ["culture", "food"],
      quests: {
        stamp: {
          title: t("Evening stamp", "ختم المساء"),
          description: t("One stamp every evening.", "ختم واحد كل مساء."),
          points: 20,
          days: 3,
        },
        gate: {
          title: t("Find the star gate", "اعثر على بوابة النجوم"),
          description: t(
            "Look for the gate with a blue star.",
            "ابحث عن البوابة ذات النجمة الزرقاء.",
          ),
          points: 40,
        },
        riddle: {
          title: t("The astronomer’s riddle", "لغز الفلكي"),
          description: t(
            "I am full once a month. What am I?",
            "أكتمل مرة كل شهر وأضيء الليل. ما أنا؟ أجب بالإنجليزية.",
          ),
          points: 60,
          code: "MOON",
        },
        sweets: {
          title: t("Three sweets", "ثلاث حلويات"),
          description: t("Taste three sweets from the souk.", "تذوّق ثلاث حلويات من السوق."),
          points: 30,
        },
      },
      shop: {
        desk: t("Prize desk, Old Souk Square", "مكتب الجوائز، ساحة السوق القديم"),
        rewards: {
          candle: {
            kind: "item",
            name: t("Star candle", "شمعة النجوم"),
            description: t("Beeswax, poured in the souk.", "من شمع العسل، صُبّت في السوق."),
            price: 40,
            stock: 12,
            section: "merch",
          },
          box: {
            kind: "item",
            name: t("Box of souk sweets", "علبة حلويات السوق"),
            description: t("Nine pieces to share.", "تسع قطع للمشاركة."),
            price: 30,
            stock: 3,
            section: "food",
          },
        },
      },
    },
  }) as const satisfies Record<string, SideEvent>;
export type PastEventKey = keyof ReturnType<typeof pastEvents>;

/** Who went and what they did there. Noura was fourth, fifth and eighth; her two stamps begin her streak. */
export const VISITS: Readonly<Record<PastEventKey, readonly PastVisit[]>> = {
  clouds: [
    ["Rakan", ["door", 0.03], ["honey", 0.05], ["tower", 0.46]],
    ["Hessa", ["door", 0.04], ["tower", 0.48]],
    ["Abdulaziz", ["tower", 0.06], ["honey", 0.08]],
    ["Noura", ["door", 0.09]],
    ["Munira", ["tower", 0.1]],
    ["Yazeed", ["honey", 0.11]],
    ["Aseel", ["honey", 0.5]],
  ],
  coral: [
    ["LamaS", ["lamp", 0.03], ["song", 0.06], ["mosaic", 0.47]],
    ["Dana_K", ["lamp", 0.04], ["song", 0.5]],
    ["Saud_99", ["song", 0.05], ["mosaic", 0.49]],
    ["Jood", ["lamp", 0.07]],
    ["Noura", ["lamp", 0.09]],
    ["Omar_Q", ["song", 0.1]],
    ["Turki_A", ["mosaic", 0.46]],
    ["Shahad", ["mosaic", 0.52]],
    ["Wejdan", ["mosaic", 0.9]],
  ],
  stars: [
    ["Rakan", ["gate", 0.04], ["stamp", 0.05], ["riddle", 0.5], ["stamp", 0.51], ["stamp", 0.93]],
    ["LamaS", ["gate", 0.06], ["riddle", 0.52], ["sweets", 0.54], ["stamp", 0.55]],
    ["Turki_A", ["riddle", 0.08], ["gate", 0.48], ["sweets", 0.9]],
    ["Dana_K", ["gate", 0.09], ["riddle", 0.53], ["stamp", 0.94]],
    ["Abdulaziz", ["riddle", 0.07], ["gate", 0.12]],
    ["Khalid_M", ["riddle", 0.1], ["sweets", 0.56]],
    ["Yazeed", ["riddle", 0.92]],
    ["Noura", ["stamp", 0.5], ["stamp", 0.91]],
    ["Munira", ["sweets", 0.11]],
    ["Shahad", ["stamp", 0.13]],
    ["Bader21", ["stamp", 0.57]],
    ["Ziyad", ["stamp", 0.95]],
  ],
};

/** What the souk's visitors did with their points; the sweets sold out. */
export const SOUK_PRIZES = [
  ["Abdulaziz", "candle", 0.47, "collected"],
  ["Rakan", "candle", 0.52, "collected"],
  ["LamaS", "box", 0.56, "collected"],
  ["Khalid_M", "candle", 0.9, "cancelled"],
  ["Turki_A", "box", 0.91, "collected"],
  ["Dana_K", "box", 0.95, "collected"],
] as const satisfies readonly (readonly [
  player: PlayerName,
  reward: string,
  share: number,
  outcome: PastPrize["outcome"],
])[];

export const soukNews = (clock: Clock): readonly PastNews[] => [
  {
    at: clock.at(-4, "16:10"),
    title: t("The souk is open", "فُتح السوق"),
    body: t("Follow the blue star to the first gate.", "اتبع النجمة الزرقاء إلى البوابة الأولى."),
  },
  {
    at: clock.at(-2, "18:30"),
    title: t("Last evening", "الأمسية الأخيرة"),
    body: t(
      "Collect your prizes at the desk before 23:00.",
      "استلم جوائزك من المكتب قبل الساعة 23:00.",
    ),
  },
];

/** Two friends who stamped the souk on one phone: the event is over, and their two flags still wait. */
export const ONE_PHONE = {
  event: "stars",
  players: ["Shahad", "Bader21"],
  device: "7b1c9e52-3d4f-4a86-b0c7-2f8e5d6a1903",
} as const satisfies Readonly<{
  event: PastEventKey;
  players: readonly PlayerName[];
  device: string;
}>;
