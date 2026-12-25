import { t, type Bilingual } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import type { PlayerName, StaffName } from "#test/expedition/people";

/** The words of the events ahead and the drafts. Venues, names and people are made up. */

export type SideQuest = Readonly<{
  title: Bilingual;
  description: Bilingual;
  points: number;
  /** A word to type; without one there is a QR code to scan. */
  code?: string;
  /** A quest that counts once on each of this many days. */
  days?: number;
  /** Its QR code is on NFC tags too. */
  tags?: boolean;
}>;
type SideReward = Readonly<{
  kind: "item";
  name: Bilingual;
  description: Bilingual;
  price: number;
  stock: number;
  section: string;
}>;
export type SideEvent = Readonly<{
  by: StaffName;
  name: Bilingual;
  venue: Bilingual;
  code: string;
  startsAt: Date;
  endsAt: Date;
  cityId?: string;
  interests?: readonly string[];
  kind?: "virtual" | "workplace";
  access?: "unlisted" | "private";
  quests: Readonly<Record<string, SideQuest>>;
  shop?: Readonly<{ desk: Bilingual; rewards: Readonly<Record<string, SideReward>> }>;
}>;

const word = (title: Bilingual, description: Bilingual, points: number, code: string) => ({
  title,
  description,
  points,
  code,
});
const visit = (title: Bilingual, description: Bilingual, points: number) => ({
  title,
  description,
  points,
});

/** The events ahead: two public ones in other cities, one about to start, one private, and one by invitation. */
export const comingEvents = (clock: Clock) =>
  ({
    oldTown: {
      by: "owner",
      name: t("Old Town Lantern Market", "سوق فوانيس البلدة القديمة"),
      venue: t("Old Town Lane, AlUla", "زقاق البلدة القديمة، العلا"),
      code: "OLDTOWN",
      startsAt: clock.at(9, "16:30"),
      endsAt: clock.at(11, "23:00"),
      cityId: "sa-alula",
      interests: ["culture", "travel", "art"],
      quests: {
        lane: {
          title: t("Walk the lantern lane", "امشِ في زقاق الفوانيس"),
          description: t("Follow the lanterns to the last arch.", "اتبع الفوانيس حتى آخر قوس."),
          points: 40,
          tags: true,
        },
        potter: visit(
          t("Help the potter", "ساعد الخزّاف"),
          t("Shape one small bowl.", "شكّل وعاءً صغيرًا واحدًا."),
          60,
        ),
        arch: word(
          t("The arch’s secret", "سر القوس"),
          t("Enter the word carved above the arch.", "أدخل الكلمة المنقوشة فوق القوس."),
          50,
          "STONE",
        ),
      },
    },
    pearl: {
      by: "coast",
      name: t("Pearl Coast Days", "أيام ساحل اللؤلؤ"),
      venue: t("Pearl Marina, Jeddah", "مرسى اللؤلؤ، جدة"),
      code: "PEARL",
      startsAt: clock.at(12, "15:00"),
      endsAt: clock.at(13, "23:30"),
      cityId: "sa-jeddah",
      interests: ["family", "food", "sport"],
      quests: {
        dive: visit(
          t("The diver’s knot", "عقدة الغواص"),
          t("Learn the knot pearl divers used.", "تعلّم العقدة التي استخدمها غواصو اللؤلؤ."),
          50,
        ),
        net: visit(
          t("Mend the net", "أصلح الشبكة"),
          t("Close one gap in the old net.", "أغلق فتحة واحدة في الشبكة القديمة."),
          40,
        ),
      },
    },
    riddles: {
      by: "coast",
      name: t("Riddle Night Online", "ليلة الألغاز عن بُعد"),
      venue: t("Online", "عن بُعد"),
      code: "RIDDLES",
      startsAt: clock.soon(45),
      endsAt: clock.soon(45 + 180),
      kind: "virtual",
      access: "unlisted",
      quests: {
        first: word(
          t("The first riddle", "اللغز الأول"),
          t("How many minutes are there in one day?", "كم دقيقة في اليوم الواحد؟"),
          30,
          "1440",
        ),
        second: word(
          t("The second riddle", "اللغز الثاني"),
          t(
            "A caravan has 12 camels, and each one carries 90 dates. How many dates in all?",
            "قافلة فيها 12 جملًا، ويحمل كل جمل 90 تمرة. كم تمرة معها؟",
          ),
          40,
          "1080",
        ),
      },
    },
    crew: {
      by: "owner",
      name: t("Lantern Crew Evening", "أمسية فريق الفوانيس"),
      venue: t("Craft Pavilion, Riyadh", "جناح الحرف، الرياض"),
      code: "CREW26",
      startsAt: clock.at(5, "18:00"),
      endsAt: clock.at(5, "22:30"),
      cityId: "sa-riyadh",
      kind: "workplace",
      access: "private",
      quests: {
        welcome: visit(
          t("Welcome a new crew member", "رحّب بعضو جديد في الفريق"),
          t("Share one tip from your first event.", "شارك نصيحة من أول فعالية لك."),
          30,
        ),
      },
    },
    stories: {
      by: "coast",
      name: t("Storytellers’ Circle", "حلقة الحكواتي"),
      venue: t("Mist Garden, Abha", "حديقة الضباب، أبها"),
      code: "STORIES",
      startsAt: clock.at(7, "19:00"),
      endsAt: clock.at(7, "23:00"),
      cityId: "sa-abha",
      interests: ["culture"],
      access: "private",
      quests: {
        listen: visit(
          t("Listen to the first story", "استمع إلى الحكاية الأولى"),
          t("Sit by the fire until the story ends.", "اجلس بجانب النار حتى تنتهي الحكاية."),
          40,
        ),
      },
    },
  }) as const satisfies Record<string, SideEvent>;
export type ComingEventKey = keyof ReturnType<typeof comingEvents>;

/** Drafts: two wait for Questify, one was sent back with a note, and one is only an idea so far. */
export const draftEvents = (clock: Clock) =>
  ({
    kites: {
      by: "owner",
      name: t("Desert Kite Day", "يوم الطائرات الورقية"),
      venue: t("Red Sands Field, Riyadh", "ميدان الرمال الحمراء، الرياض"),
      code: "KITES",
      startsAt: clock.at(20, "14:00"),
      endsAt: clock.at(20, "21:00"),
      cityId: "sa-riyadh",
      interests: ["family", "sport"],
      quests: {
        build: visit(
          t("Build a kite", "اصنع طائرة ورقية"),
          t("Paper, two sticks and a tail.", "ورق وعودان وذيل."),
          40,
        ),
        fly: visit(
          t("Keep it up for a minute", "أبقِها في السماء دقيقة"),
          t("Ask a guide to time you.", "اطلب من المرشد أن يحسب لك الوقت."),
          60,
        ),
      },
    },
    dunes: {
      by: "dunes",
      name: t("Dune Sunset Ride", "رحلة غروب الكثبان"),
      venue: t("Golden Dunes Camp, Al-Ahsa", "مخيم الكثبان الذهبية، الأحساء"),
      code: "DUNES",
      startsAt: clock.at(10, "15:30"),
      endsAt: clock.at(10, "20:00"),
      cityId: "sa-al-ahsa",
      interests: ["sport", "travel"],
      quests: {
        crest: visit(
          t("Reach the high crest", "اصعد إلى القمة العالية"),
          t("Watch the sun go down from the top.", "شاهد الغروب من أعلى الكثيب."),
          50,
        ),
      },
    },
    camp: {
      by: "dunes",
      name: t("Family Camp Days", "أيام المخيم العائلي"),
      venue: t("Golden Dunes Camp, Al-Ahsa", "مخيم الكثبان الذهبية، الأحساء"),
      code: "FAMCAMP",
      startsAt: clock.at(34, "15:00"),
      endsAt: clock.at(35, "22:00"),
      cityId: "sa-al-ahsa",
      quests: {},
    },
    flowers: {
      by: "owner",
      name: t("Spring Rose Walk", "مسار ورد الربيع"),
      venue: t("Rose Terraces, Taif", "مدرجات الورد، الطائف"),
      code: "ROSES",
      startsAt: clock.at(75, "16:00"),
      endsAt: clock.at(77, "22:00"),
      cityId: "sa-taif",
      quests: {
        petal: visit(
          t("Find the first petal", "اعثر على أول بتلة"),
          t("Look under the oldest rose bush.", "ابحث أسفل أقدم شجيرة ورد."),
          30,
        ),
      },
    },
  }) as const satisfies Record<string, SideEvent>;
export type DraftEventKey = keyof ReturnType<typeof draftEvents>;

/** What the crew answers when they ask to join. */
export const CREW_FIELDS = [
  { kind: "department", required: true },
  {
    kind: "custom",
    label: t("Which job do you prefer?", "أي مهمة تفضّل؟"),
    required: true,
    options: [
      t("The gate", "البوابة"),
      t("The prize desk", "مكتب الجوائز"),
      t("Hanging the lanterns", "تعليق الفوانيس"),
    ],
  },
] as const;
/** Each one's department and the place of the job they picked. */
export const CREW_REQUESTS = [
  ["Noura", "التصميم", 2],
  ["Layan", "Guest care", 0],
  ["Omar_Q", "Logistics", 1],
] as const satisfies readonly (readonly [PlayerName, department: string, job: number])[];
