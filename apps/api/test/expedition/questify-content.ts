import { t, type Bilingual } from "#test/expedition/client";

/** What Questify itself publishes around the events: its quests, a season of them, and the daily word and challenge. */

/** Always-on quests with somewhere left to go. The two a new platform starts with are done after three events. */
export const ALWAYS_ON = [
  { metric: "events", target: 6, xp: 300, title: t("Attend 6 events", "شارك في 6 فعاليات") },
  { metric: "cities", target: 4, xp: 300, title: t("Play in 4 cities", "العب في 4 مدن") },
] as const;

export const WINTER = {
  name: t("Winter of Lanterns", "شتاء الفوانيس"),
  quests: [
    {
      metric: "quests",
      target: 10,
      xp: 200,
      title: t("Finish 10 quests this winter", "أكمل 10 مهام هذا الشتاء"),
    },
    {
      metric: "events",
      target: 3,
      xp: 150,
      title: t("Visit 3 events this winter", "زُر 3 فعاليات هذا الشتاء"),
    },
  ],
} as const;
export const SPRING = {
  name: t("Season of Gardens", "موسم الحدائق"),
  quests: [
    {
      metric: "cities",
      target: 2,
      xp: 150,
      title: t("Play in 2 garden cities", "العب في مدينتين من مدن الحدائق"),
    },
  ],
} as const;

/** The help pages everyone reads, and one still being written. */
export const HELP = {
  "earn-points": {
    question: t("How do I earn points?", "كيف أكسب النقاط؟"),
    answer: t(
      "Finish quests. Each one shows its points before you start.",
      "أكمل المهام. تظهر نقاط كل مهمة قبل أن تبدأها.",
    ),
    published: true,
  },
  "points-and-balance": {
    question: t(
      "What is the difference between points and balance?",
      "ما الفرق بين النقاط والرصيد؟",
    ),
    answer: t(
      "Your points decide your place. Your balance is what you can spend on prizes.",
      "نقاطك تحدد مركزك، ورصيدك هو ما تنفقه على الجوائز.",
    ),
    published: true,
  },
  "collect-a-prize": {
    question: t("How do I collect a prize?", "كيف أستلم جائزتي؟"),
    answer: t(
      "Reserve it on the prizes page, then show your code at the prize desk.",
      "احجزها من صفحة الجوائز، ثم أظهر رمزك في مكتب الجوائز.",
    ),
    published: true,
  },
  "daily-streak": {
    question: t("How does the daily streak work?", "كيف تُحسب الأيام المتتالية؟"),
    answer: t(
      "Finish something every day. A new day starts at 04:00, Riyadh time.",
      "أكمل مهمة كل يوم. يبدأ اليوم الجديد الساعة 04:00 بتوقيت الرياض.",
    ),
    published: true,
  },
  "change-username": {
    question: t("Can I change my username?", "هل يمكنني تغيير اسم المستخدم؟"),
    answer: t("Yes, from your profile.", "نعم، من ملفك الشخصي."),
    published: false,
  },
} as const;

/** Waits for next week on everyone's home screen. */
export const NEXT_BANNER = t("New Questify quests are here.", "وصلت مهام كويستفاي الجديدة.");

type Question = Readonly<{ prompt: Bilingual; options: readonly Bilingual[]; answer: number }>;
/** Three for each week from this one on, and three more waiting in the bank. */
export const QUESTIONS: readonly Question[] = [
  {
    prompt: t("Which animal is called the ship of the desert?", "أي حيوان يُلقّب بسفينة الصحراء؟"),
    options: [t("The falcon", "الصقر"), t("The camel", "الجمل"), t("The fox", "الثعلب")],
    answer: 2,
  },
  {
    prompt: t("What is the desert’s striped weaving called?", "ما اسم النسيج المخطط في البادية؟"),
    options: [t("Sadu", "السدو"), t("Batik", "الباتيك"), t("Lace", "الدانتيل")],
    answer: 1,
  },
  {
    prompt: t(
      "How many hours does the Earth take to turn once?",
      "كم ساعة تستغرق الأرض لتدور حول نفسها؟",
    ),
    options: [t("12", "12"), t("36", "36"), t("24", "24")],
    answer: 3,
  },
  {
    prompt: t("Which planet is closest to the Sun?", "ما أقرب كوكب إلى الشمس؟"),
    options: [t("Mercury", "عطارد"), t("Venus", "الزهرة"), t("Mars", "المريخ")],
    answer: 1,
  },
  {
    prompt: t("How many colors does a rainbow have?", "كم لونًا في قوس قزح؟"),
    options: [t("5", "5"), t("7", "7"), t("9", "9")],
    answer: 2,
  },
  {
    prompt: t("Which tree gives us dates?", "أي شجرة تعطينا التمر؟"),
    options: [t("The olive", "الزيتون"), t("The fig", "التين"), t("The palm", "النخلة")],
    answer: 3,
  },
  {
    prompt: t("Which sea lies west of Saudi Arabia?", "أي بحر يقع غرب السعودية؟"),
    options: [
      t("The Red Sea", "البحر الأحمر"),
      t("The Black Sea", "البحر الأسود"),
      t("The Caspian Sea", "بحر قزوين"),
    ],
    answer: 1,
  },
  {
    prompt: t("How many legs does a spider have?", "كم رجلًا للعنكبوت؟"),
    options: [t("6", "6"), t("8", "8"), t("10", "10")],
    answer: 2,
  },
  {
    prompt: t("What do we call camels traveling together?", "ماذا نسمّي الإبل المسافرة معًا؟"),
    options: [t("A fleet", "أسطول"), t("A flock", "سرب"), t("A caravan", "قافلة")],
    answer: 3,
  },
  {
    prompt: t("Which of these has strings?", "أي آلة من هذه لها أوتار؟"),
    options: [t("The oud", "العود"), t("The flute", "الناي"), t("The drum", "الطبل")],
    answer: 1,
  },
  {
    prompt: t("How many minutes are there in a day?", "كم دقيقة في اليوم؟"),
    options: [t("1240", "1240"), t("1440", "1440"), t("1640", "1640")],
    answer: 2,
  },
  {
    prompt: t("Which metal is liquid in a warm room?", "أي معدن يكون سائلًا في غرفة دافئة؟"),
    options: [t("Iron", "الحديد"), t("Silver", "الفضة"), t("Mercury", "الزئبق")],
    answer: 3,
  },
];
/** Who presents next week's challenge. */
export const DAILY_SPONSOR = t("Dune & Ember Roastery", "محمصة كثيب وجمر");

/** One word a day in each language, from this week's Sunday to two weeks from today (21 at most). */
export const WORDS = {
  en: [
    "light",
    "trail",
    "oasis",
    "camel",
    "spice",
    "drums",
    "stars",
    "pearl",
    "weave",
    "flute",
    "amber",
    "water",
    "cloud",
    "honey",
    "night",
    "torch",
    "crown",
    "tower",
    "bread",
    "river",
    "dunes",
  ],
  ar: [
    "فانوس",
    "قافلة",
    "صحراء",
    "مسافر",
    "ليالي",
    "كثبان",
    "بوابة",
    "حديقة",
    "مدينة",
    "أغنية",
    "حكاية",
    "رسالة",
    "سفينة",
    "لؤلؤة",
    "مفتاح",
    "سجادة",
    "نافذة",
    "قنديل",
    "مزرعة",
    "ساقية",
    "خريطة",
  ],
} as const;
