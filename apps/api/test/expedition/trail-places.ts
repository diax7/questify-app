import { t, type Bilingual } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import type { QuestKey } from "#test/expedition/trail-content";

/** The agenda and the maps of the live event: the same places by the same names in both. */

const GATE = t("Lantern gate", "بوابة الفوانيس");
const CRAFTS = t("Craft pavilion", "جناح الحرف");
const SKY = t("Sky deck", "شرفة النجوم");
const TENT = t("Falcon tent", "خيمة الصقور");

/** Fourteen sessions over the three days. Today's stand around now: two behind, one running, the rest ahead. */
export const sessionsOf = (clock: Clock) =>
  ({
    opening: {
      kind: "activity",
      title: t("Opening lantern walk", "جولة الفوانيس الافتتاحية"),
      description: t(
        "Light your lantern and walk the first stretch together.",
        "أضئ فانوسك ولنمشِ معًا أول الدرب.",
      ),
      place: GATE,
      access: "open",
      startsAt: clock.at(-1, "17:30"),
      minutes: 45,
    },
    wadi: {
      kind: "talk",
      title: t("The story of Wadi Hanifah", "حكاية وادي حنيفة"),
      description: t(
        "How water shaped the villages along the wadi.",
        "كيف رسم الماء ملامح القرى على ضفاف الوادي.",
      ),
      place: SKY,
      speakers: ["Salma · سلمى"],
      access: "open",
      startsAt: clock.at(-1, "19:00"),
      minutes: 45,
    },
    sadu: {
      kind: "workshop",
      title: t("Sadu weaving for beginners", "مبادئ نسج السدو"),
      description: t(
        "Weave a bookmark in the desert’s own patterns.",
        "انسج فاصل كتاب بنقوش الصحراء.",
      ),
      place: CRAFTS,
      speakers: ["Umm Talal · أم طلال"],
      access: "registration",
      seats: 16,
      startsAt: clock.at(-1, "20:00"),
      minutes: 60,
    },
    drums: {
      kind: "activity",
      title: t("Drums by the fire", "إيقاعات حول النار"),
      description: t("Sit by the fire and join the rhythm.", "اجلس حول النار وشاركنا الإيقاع."),
      place: TENT,
      access: "open",
      startsAt: clock.at(-1, "21:30"),
      minutes: 60,
    },
    wells: {
      kind: "talk",
      title: t("Reading the old wells", "حكايات الآبار القديمة"),
      description: t(
        "What the marks on a well told the caravans.",
        "ماذا كانت علامات الآبار تقول للقوافل.",
      ),
      place: SKY,
      speakers: ["Salma · سلمى"],
      access: "open",
      startsAt: clock.soon(-150),
      minutes: 45,
    },
    falcons: {
      kind: "activity",
      title: t("Meet the falcons", "لقاء مع الصقور"),
      description: t(
        "See the falcons up close and ask their trainer.",
        "شاهد الصقور عن قرب واسأل مدرّبها.",
      ),
      place: TENT,
      speakers: ["Abu Fahad · أبو فهد"],
      access: "open",
      startsAt: clock.soon(-30),
      minutes: 75,
    },
    lantern: {
      kind: "workshop",
      title: t("Fold a paper lantern", "اصنع فانوسًا ورقيًا"),
      description: t(
        "Fold and decorate a lantern to carry in the parade.",
        "اطوِ الورق وزيّن فانوسك لتحمله في الموكب.",
      ),
      place: CRAFTS,
      access: "registration",
      seats: 16,
      points: 15,
      startsAt: clock.soon(75),
      minutes: 45,
    },
    photo: {
      kind: "talk",
      title: t("Night photos with your phone", "التصوير الليلي بالجوال"),
      description: t(
        "Three tricks for a sharp picture in low light.",
        "ثلاث حيل لصورة واضحة في الإضاءة الخافتة.",
      ),
      place: SKY,
      speakers: ["Lina · لينا"],
      access: "registration",
      seats: 8,
      startsAt: clock.soon(150),
      minutes: 45,
    },
    parade: {
      kind: "activity",
      title: t("Lantern parade", "موكب الفوانيس"),
      description: t(
        "Meet at the gate, cross the bridge and walk to the sky deck.",
        "نلتقي عند البوابة، ثم نعبر الجسر ونسير إلى شرفة النجوم.",
      ),
      place: GATE,
      access: "open",
      startsAt: clock.soon(240),
      minutes: 60,
    },
    palm: {
      kind: "workshop",
      title: t("Palm leaf crafts", "حرف سعف النخيل"),
      description: t("Braid a small basket to take home.", "اجدل سلة صغيرة تأخذها معك."),
      place: CRAFTS,
      speakers: ["Umm Talal · أم طلال"],
      access: "registration",
      seats: 20,
      startsAt: clock.at(1, "10:00"),
      minutes: 60,
    },
    stars: {
      kind: "talk",
      title: t("Stars over the wadi", "نجوم فوق الوادي"),
      description: t(
        "Learn how travelers find north from the stars.",
        "تعرّف على طريقة تحديد الشمال بالنجوم.",
      ),
      place: SKY,
      speakers: ["Yahya · يحيى"],
      access: "open",
      startsAt: clock.at(1, "17:00"),
      minutes: 45,
    },
    calligraphy: {
      kind: "workshop",
      title: t("Calligraphy with light", "الخط العربي بالضوء"),
      description: t("Write your name in the air.", "اكتب اسمك في الهواء بالضوء."),
      place: CRAFTS,
      speakers: ["Lina · لينا"],
      access: "registration",
      seats: 12,
      startsAt: clock.at(1, "18:00"),
      minutes: 60,
    },
    treasure: {
      kind: "activity",
      title: t("Family treasure hunt", "رحلة الكنز للعائلات"),
      description: t("Follow five clues between the lanterns.", "تتبّع خمسة أدلة بين الفوانيس."),
      place: TENT,
      access: "registration",
      seats: 40,
      walkIns: true,
      startsAt: clock.at(1, "19:30"),
      minutes: 60,
    },
    closing: {
      kind: "activity",
      title: t("Closing night of lights", "ليلة الختام"),
      description: t(
        "Every lantern lit at once, then the winners.",
        "نضيء كل الفوانيس معًا ثم نعلن الفائزين.",
      ),
      place: GATE,
      access: "open",
      startsAt: clock.at(1, "22:00"),
      minutes: 90,
    },
  }) as const;
export type SessionKey = keyof ReturnType<typeof sessionsOf>;

type Pin = Readonly<{
  kind: "section" | "booth" | "quest" | "amenity";
  amenity?: "prayer" | "toilets" | "food" | "info" | "first_aid";
  x: number;
  y: number;
  name?: Bilingual;
  details?: Bilingual;
  quest?: QuestKey;
}>;
type Board = Readonly<{ name: Bilingual; picture?: string; pins: readonly Pin[] }>;

/**
 * Two maps with every kind of pin: the first on the team's own drawing, the second on plain ground, as without an upload. The
 * Prize desk is pin 2 of the first, as the shop's rules say.
 */
export const mapsOf = (): readonly Board[] => [
  {
    name: t("Wadi Hanifah night market", "سوق وادي حنيفة الليلي"),
    picture: "map-wadi.jpg",
    pins: [
      {
        kind: "section",
        x: 160,
        y: 800,
        name: GATE,
        details: t(
          "The parade starts here. Look for the gate lantern to find the password.",
          "ينطلق الموكب من هنا. ابحث عن كلمة السر على فانوس البوابة.",
        ),
      },
      {
        kind: "booth",
        x: 440,
        y: 820,
        name: t("Prize desk", "مكتب الجوائز"),
        details: t(
          "Bring your reservation within 24 hours. Tap Collect at the desk.",
          "أحضر حجزك خلال 24 ساعة. اضغط على زر الاستلام عند المكتب.",
        ),
      },
      {
        kind: "section",
        x: 185,
        y: 225,
        name: CRAFTS,
        details: t(
          "Fold a paper lantern for the parade. Reserve a free workshop seat in the agenda.",
          "اصنع فانوسًا ورقيًا للموكب. احجز مقعدًا مجانيًا في الورشة من الجدول.",
        ),
      },
      {
        kind: "amenity",
        amenity: "food",
        x: 530,
        y: 475,
        name: t("Coffee stall", "ركن القهوة"),
        details: t(
          "Cardamom coffee and dates until the trail closes.",
          "قهوة بالهيل وتمر حتى إغلاق الدرب.",
        ),
      },
      {
        kind: "section",
        x: 790,
        y: 180,
        name: SKY,
        details: t(
          "Talks under the stars, and the best view of the parade.",
          "لقاءات تحت النجوم وأجمل إطلالة على الموكب.",
        ),
      },
      {
        kind: "section",
        x: 870,
        y: 560,
        name: TENT,
        details: t(
          "Meet the trainer and the falcons. Please keep the lights low.",
          "تعرّف على المدرّب وصقوره. نرجو خفض الإضاءة.",
        ),
      },
      { kind: "amenity", amenity: "prayer", x: 320, y: 140, name: t("Prayer room", "المصلى") },
      { kind: "amenity", amenity: "toilets", x: 660, y: 870, name: t("Restrooms", "دورات المياه") },
      { kind: "amenity", amenity: "info", x: 300, y: 690, name: t("Information", "الاستعلامات") },
      { kind: "amenity", amenity: "first_aid", x: 930, y: 380, name: t("First aid", "الإسعاف") },
      {
        kind: "booth",
        x: 400,
        y: 370,
        name: t("Seven Lamps Coffee", "قهوة سبعة فوانيس"),
        details: t("Booth A3. Watch the beans roast.", "الجناح A3. شاهد تحميص البن."),
      },
      { kind: "quest", x: 70, y: 660, quest: "gate" },
      { kind: "quest", x: 215, y: 535, quest: "password" },
      { kind: "quest", x: 390, y: 600, quest: "passport" },
      { kind: "quest", x: 620, y: 640, quest: "souk" },
      { kind: "quest", x: 670, y: 380, quest: "coffee" },
      { kind: "quest", x: 640, y: 210, quest: "starlight" },
      { kind: "quest", x: 800, y: 710, quest: "falcon" },
    ],
  },
  {
    name: t("Parking and palm grove", "المواقف وبستان النخيل"),
    pins: [
      {
        kind: "section",
        x: 180,
        y: 760,
        name: t("North parking", "المواقف الشمالية"),
        details: t("Free all evening.", "مجانية طوال المساء."),
      },
      {
        kind: "booth",
        x: 420,
        y: 700,
        name: t("Shuttle stop", "موقف الحافلات"),
        details: t("A shuttle to the gate every 10 minutes.", "حافلة إلى البوابة كل 10 دقائق."),
      },
      {
        kind: "section",
        x: 700,
        y: 260,
        name: t("Palm grove", "بستان النخيل"),
        details: t("Quiet paths and shaded benches.", "ممرات هادئة ومقاعد في الظل."),
      },
      { kind: "amenity", amenity: "info", x: 300, y: 480, name: t("Information", "الاستعلامات") },
      { kind: "amenity", amenity: "toilets", x: 560, y: 520, name: t("Restrooms", "دورات المياه") },
      { kind: "quest", x: 840, y: 470, quest: "survey" },
    ],
  },
];
