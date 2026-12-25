import { DEFAULT_LAYOUT } from "@questify/shared";
import { t } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";

/** The words, places and numbers of the live event. All of it is made up; only `.test` addresses are used. */

export const TRAIL = {
  name: t("Riyadh Lantern Trail", "درب الفوانيس بالرياض"),
  venue: t("Wadi Hanifah, Riyadh", "وادي حنيفة، الرياض"),
  pin: { lat: 24.6603, lng: 46.6135 },
} as const;

export const STAGES = {
  gate: { name: t("The Lantern Gate", "بوابة الفوانيس") },
  souk: { name: t("The Night Souk", "السوق الليلي") },
  oasis: {
    name: t("The Oasis of Stars", "واحة النجوم"),
    rules: { orderMode: "in_order", completionBonus: 50 },
  },
  secret: { name: t("The Hidden Palm", "النخلة الخفية"), rules: { hidden: true } },
} as const;
export type StageKey = keyof typeof STAGES;

const choice = (id: string, en: string, ar: string) => ({ id, text: t(en, ar) });

/** Where a quest is, in the words of the signs on the way. */
const PLACES = {
  gate: t("The lantern gate", "بوابة الفوانيس"),
  crafts: t("Craft pavilion", "جناح الحرف"),
  coffee: t("Coffee stall", "ركن القهوة"),
  sky: t("The sky deck", "شرفة النجوم"),
  tent: t("Falcon tent", "خيمة الصقور"),
} as const;

/**
 * The 15 quests: every type once, two more submissions (the flash quest and the photo) and a second vote (the closed poll).
 * Most say where they are and how long they take; a few leave it open, as a team in a hurry does.
 */
export const questsOf = (clock: Clock) =>
  ({
    gate: {
      stage: "gate",
      type: "scan_qr",
      title: t("Light the first lantern", "أضئ أول فانوس"),
      description: t(
        "Scan the code on the screen under the gate lantern.",
        "امسح الرمز على الشاشة أسفل فانوس البوابة.",
      ),
      points: 30,
      verification: ["my_qr", "screen_qr", "kiosk"],
      placeName: PLACES.gate,
      minutes: 2,
      difficulty: "easy",
    },
    password: {
      stage: "gate",
      type: "enter_code",
      title: t("The lantern password", "كلمة سر الفانوس"),
      description: t(
        "At the entrance, the sign reads “Guide Lights Over Wadi”. Enter the first letter of each word.",
        "كُتب على لافتة المدخل «Guide Lights Over Wadi». أدخل الحرف الأول من كل كلمة بالإنجليزية.",
      ),
      points: 50,
      config: { code: "GLOW", hint: t("The lantern reads GLOW", "على الفانوس كلمة GLOW") },
      placeName: PLACES.gate,
      minutes: 5,
      difficulty: "medium",
      tip: t("The sign hangs above your head.", "اللافتة معلّقة فوق رأسك."),
    },
    friend: {
      stage: "gate",
      type: "meet",
      title: t("Meet a fellow traveler", "تعرّف على رفيق درب"),
      description: t("Show your meet code or scan theirs.", "اعرض رمز اللقاء أو امسح رمز رفيقك."),
      points: 25,
      repeatCap: 6,
      config: { dailyCap: 3 },
    },
    survey: {
      stage: "gate",
      type: "survey",
      title: t("Tell us about your visit", "حدّثنا عن زيارتك"),
      description: t("Three quick questions.", "ثلاثة أسئلة سريعة."),
      points: 20,
      config: {
        questions: [
          {
            id: "rate",
            kind: "rating",
            text: t("How is the trail so far?", "ما تقييمك للدرب حتى الآن؟"),
          },
          {
            id: "best",
            kind: "choice",
            text: t("What did you enjoy most?", "ما أكثر شيء أعجبك؟"),
            choices: [
              choice("lights", "The lights", "الأضواء"),
              choice("food", "The food", "المأكولات"),
              choice("crafts", "The crafts", "الحرف اليدوية"),
              choice("stars", "The stargazing", "رصد النجوم"),
            ],
          },
          {
            id: "wish",
            kind: "text",
            required: false,
            text: t("What should we add next year?", "ماذا نضيف العام القادم؟"),
          },
        ],
      },
    },
    souk: {
      stage: "souk",
      type: "game",
      title: t("Souk memory match", "ذاكرة السوق"),
      description: t(
        "Turn over the cards and find each pair.",
        "اقلب البطاقات واعثر على كل زوج متطابق.",
      ),
      points: 35,
      config: { game: "memory_match", level: "easy", attempts: null, cooldownMinutes: 1 },
      minutes: 3,
      difficulty: "easy",
    },
    passport: {
      stage: "souk",
      type: "passport",
      title: t("Souk stamp passport", "جواز أختام السوق"),
      description: t("Collect any 3 of the 4 stamps.", "اجمع 3 أختام من أصل 4."),
      points: 80,
      config: { needed: 3 },
      steps: [
        { name: t("Spice alley", "ممر البهارات") },
        { name: t("Weaver’s loom", "نول السدو") },
        { name: t("Pottery corner", "ركن الفخار") },
        { name: t("Coffee roaster", "محمصة القهوة") },
      ],
      firstBonus: { points: 40, slots: 5 },
      placeName: PLACES.crafts,
      minutes: 25,
      difficulty: "medium",
      tip: t("The pottery corner is behind the looms.", "ركن الفخار خلف أنوال السدو."),
    },
    coffee: {
      stage: "souk",
      type: "challenge",
      title: t("Pour coffee the Najdi way", "صُبّ القهوة على الطريقة النجدية"),
      description: t(
        "Pour a cup for a guest, then show your QR code to the guide.",
        "صُبّ فنجانًا لضيف، ثم اعرض رمزك على المرشد.",
      ),
      points: 40,
      verification: ["my_qr"],
      opensAt: clock.local(clock.soon(105)),
      closesAt: clock.local(clock.soon(285)),
      placeName: PLACES.coffee,
      minutes: 10,
      difficulty: "medium",
      tip: t("Pour with your left hand.", "صُبّ بيدك اليسرى."),
    },
    lens: {
      stage: "souk",
      type: "submission",
      title: t("Your favorite lantern", "فانوسك المفضّل"),
      description: t(
        "Send a photo of the lantern you like most.",
        "أرسل صورة الفانوس الذي أعجبك أكثر.",
      ),
      points: 35,
      config: { accepts: ["photo"], autoApprove: false, resubmit: true },
      minutes: 5,
      tip: t("Step back until the light fills the frame.", "ابتعد قليلًا حتى يملأ الضوء الصورة."),
    },
    falcon: {
      stage: "souk",
      type: "submission",
      title: t("Name the falcon", "سمِّ الصقر"),
      description: t(
        "Suggest a name for the young falcon before the show ends.",
        "اقترح اسمًا للصقر الصغير قبل انتهاء العرض.",
      ),
      points: 60,
      flash: true,
      visible: false,
      config: { accepts: ["text"], autoApprove: false, resubmit: true },
      placeName: PLACES.tent,
      minutes: 2,
    },
    sky: {
      stage: "souk",
      type: "vote",
      title: t("Choose a sky color", "اختر لون السماء"),
      description: t("Pick a color for the lantern parade.", "اختر لونًا لموكب الفوانيس."),
      points: 15,
      visible: false,
      config: {
        options: [
          choice("gold", "Honey gold", "ذهبي"),
          choice("teal", "Turquoise", "فيروزي"),
          choice("ruby", "Ruby red", "ياقوتي"),
        ],
        live: { choices: "one", results: "after_vote", minutes: 1440 },
      },
    },
    tune: {
      stage: "souk",
      type: "vote",
      title: t("Pick the parade tune", "اختر لحن الموكب"),
      description: t("The winning tune opens the parade.", "اللحن الفائز يفتتح الموكب."),
      points: 15,
      visible: false,
      config: {
        options: [
          choice("samri", "Samri drums", "إيقاع السامري"),
          choice("oud", "Oud at dusk", "عود الغروب"),
          choice("flute", "Desert flute", "ناي الصحراء"),
        ],
        live: { choices: "one", results: "after_vote", minutes: 450 },
      },
    },
    starlight: {
      stage: "oasis",
      type: "quiz",
      title: t("Navigate by starlight", "اهتدِ بالنجوم"),
      description: t("Three questions under the night sky.", "ثلاثة أسئلة تحت سماء الليل."),
      points: 20,
      placeName: PLACES.sky,
      minutes: 3,
      difficulty: "medium",
      config: {
        timerSeconds: 30,
        questions: [
          {
            id: "q1",
            text: t("Which way does the sun set?", "في أي اتجاه تغرب الشمس؟"),
            choices: [choice("a", "East", "الشرق"), choice("b", "West", "الغرب")],
            right: "b",
          },
          {
            id: "q2",
            text: t("What lights the Moon?", "ما الذي يضيء القمر؟"),
            choices: [choice("a", "The Sun", "الشمس"), choice("b", "Lanterns", "الفوانيس")],
            right: "a",
          },
          {
            id: "q3",
            text: t("Which star points north?", "أي نجم يدلّ على الشمال؟"),
            choices: [
              choice("a", "Canopus", "سهيل"),
              choice("b", "Polaris", "الجدي"),
              choice("c", "Sirius", "الشعرى"),
            ],
            right: "b",
          },
        ],
      },
    },
    wish: {
      stage: "oasis",
      type: "submission",
      title: t("A wish for the oasis", "أمنية للواحة"),
      description: t(
        "Leave a wish for the next traveler. The team will review it.",
        "اكتب أمنية للمسافر التالي ليراجعها الفريق.",
      ),
      points: 30,
      minutes: 2,
      difficulty: "easy",
      config: { accepts: ["text"], autoApprove: false, resubmit: true },
    },
    share: {
      stage: "oasis",
      type: "share",
      title: t("Invite a fellow traveler", "ادعُ رفيقًا للدرب"),
      description: t("Share the trail with someone you miss.", "شارك الدرب مع شخص تشتاق إليه."),
      points: 20,
      config: {
        message: t(
          "Walk the Riyadh Lantern Trail with me tonight.",
          "تعال نمشي درب الفوانيس بالرياض معًا هذه الليلة.",
        ),
      },
    },
    palms: {
      stage: "secret",
      type: "location",
      title: t("Find the hidden palm", "اعثر على النخلة الخفية"),
      description: t(
        "Follow the seventh lantern past the wadi bridge.",
        "اتبع الفانوس السابع بعد جسر الوادي.",
      ),
      points: 45,
      verification: ["quest_qr"],
      place: { lat: 24.6618, lng: 46.6121, radiusM: 60 },
      placeName: t("Past the wadi bridge", "بعد جسر الوادي"),
      minutes: 15,
      difficulty: "hard",
      tip: t("Count the lanterns from the gate.", "عُدّ الفوانيس من البوابة."),
    },
  }) as const;
export type QuestKey = keyof ReturnType<typeof questsOf>;

/** The shop: plenty, a few left, sold out, a timed one, a limit for each player, and one nobody can afford yet. */
export const rewardsOf = (clock: Clock) =>
  ({
    pin: {
      kind: "item",
      name: t("Brass lantern pin", "دبوس فانوس نحاسي"),
      description: t("Made by hand in the craft pavilion.", "مصنوع يدويًا في جناح الحرف."),
      price: 40,
      stock: 60,
      section: "featured",
      perPlayerLimit: 1,
    },
    seats: {
      kind: "experience",
      name: t("Front-row parade seats", "مقاعد الصف الأول للموكب"),
      description: t("Two seats beside the gate.", "مقعدان بجانب البوابة."),
      price: 90,
      stock: 20,
      section: "featured",
      tags: { new: true },
    },
    coffee: {
      kind: "item",
      name: t("Cardamom coffee", "قهوة بالهيل"),
      description: t("A fresh cup with a date.", "فنجان طازج مع حبة تمر."),
      price: 25,
      stock: 120,
      section: "food",
      perPlayerLimit: 2,
    },
    dates: {
      kind: "item",
      name: t("Box of Sukkari dates", "علبة تمر سكري"),
      description: t("Half a kilo from this season.", "نصف كيلو من تمر هذا الموسم."),
      price: 60,
      stock: 5,
      section: "food",
    },
    scarf: {
      kind: "item",
      name: t("Sadu scarf", "وشاح سدو"),
      description: t("Woven on the loom in the souk.", "منسوج على نول السوق."),
      price: 120,
      stock: 3,
      section: "merch",
      tags: { limited: true },
    },
    tote: {
      kind: "item",
      name: t("Lantern tote bag", "حقيبة فوانيس قماشية"),
      description: t("Natural cotton with the trail’s map.", "قطن طبيعي عليه خريطة الدرب."),
      price: 75,
      stock: 40,
      section: "merch",
      tags: { new: true },
    },
    tour: {
      kind: "experience",
      name: t("Stargazing tour", "جولة لرصد النجوم"),
      description: t("Half an hour with a guide and a telescope.", "نصف ساعة مع مرشد وتلسكوب."),
      price: 100,
      stock: 8,
      section: "experiences",
      perPlayerLimit: 1,
      opensAt: clock.local(clock.soon(135)),
      closesAt: clock.local(clock.at(1, "21:00")),
      tags: { limited: true },
    },
    camp: {
      kind: "experience",
      name: t("Desert camp night for two", "ليلة في مخيم صحراوي لشخصين"),
      description: t("Dinner, a fire and a sky full of stars.", "عشاء ونار وسماء مليئة بالنجوم."),
      price: 1500,
      stock: 1,
      section: "experiences",
    },
    wallpaper: {
      kind: "digital",
      name: t("Lantern wallpapers", "خلفيات الفوانيس"),
      description: t("Six pictures for your phone.", "ست صور لجوالك."),
      price: 15,
      section: "featured",
    },
  }) as const;
export type RewardKey = keyof ReturnType<typeof rewardsOf>;

/** What the coffee challenge gives, besides its points. */
export const CUP = {
  name: t("Clay coffee cup", "فنجان قهوة فخاري"),
  description: t("Painted by hand. Yours to keep.", "مرسوم يدويًا، وهو لك."),
  stockTotal: 30,
} as const;

/** One-use codes behind the digital reward. */
export const WALLPAPER_CODES = Array.from(
  { length: 30 },
  (_, index) => `GLOW-SKY-${String(index + 101)}`,
);

export const RANK_PRIZES = [
  { from: 1, to: 1, name: t("The golden lantern", "الفانوس الذهبي") },
  { from: 2, to: 3, name: t("The silver lantern", "الفانوس الفضي") },
  { from: 4, to: 10, name: t("Trail gift box", "صندوق هدايا الدرب") },
] as const;

export const RULES = t(
  "Play each quest once unless it says otherwise. The quiz pays 20 points for each right answer. The team reviews every wish before its points are added. Spending points never lowers your place. Collect a reserved prize within 24 hours. The top 10 when the trail ends win the ranking prizes. In a tie, the player who got there first is ahead.",
  "أنجز كل مهمة مرة واحدة ما لم يُذكر غير ذلك. يمنحك الاختبار 20 نقطة لكل إجابة صحيحة. يراجع الفريق كل أمنية قبل إضافة نقاطها. لا يؤثر صرف النقاط في ترتيبك. استلم جائزتك المحجوزة خلال 24 ساعة. يفوز أول 10 لاعبين عند انتهاء الدرب بجوائز الترتيب، وعند التعادل يتقدّم من وصل أولًا.",
);

export const SHOP = {
  pickupMinutes: 1440,
  daysAfter: 2,
  spendLowersRank: false,
  reservation: true,
  handoverConfirm: "collect_first",
  rules: t(
    "Collect at the Prize desk (pin 2 on the map) within 24 hours.",
    "استلم جائزتك من مكتب الجوائز (رقم 2 على الخريطة) خلال 24 ساعة.",
  ),
} as const;

/** The three sponsors and what each one presents. */
export const SPONSORS = [
  {
    logo: "sponsor-lamps.png",
    nameEn: "Seven Lamps Coffee",
    nameAr: "قهوة سبعة فوانيس",
    tier: "platinum",
    booth: "A3",
    tag: { kind: "category", target: "souk" },
  },
  {
    logo: "sponsor-sands.png",
    nameEn: "Sands Observatory",
    nameAr: "مرصد الرمال",
    tier: "gold",
    booth: "S12",
    tag: { kind: "quest", target: "starlight" },
  },
  {
    logo: "sponsor-palm.png",
    nameEn: "Palm & Thread",
    nameAr: "نخلة وخيط",
    tier: "partner",
    booth: "C4",
    tag: { kind: "reward", target: "scarf" },
  },
] as const;

/** Home, the information page and the event's own page, with the pictures the team uploaded for its slides. */
export const layoutOf = (
  clock: Clock,
  quests: Readonly<Record<QuestKey, string>>,
  pictures: Readonly<{ parade: string; souk: string }>,
) => ({
  ...DEFAULT_LAYOUT,
  home: {
    order: [...DEFAULT_LAYOUT.home.order, "card:goodtoknow", "card:closing"],
    hidden: DEFAULT_LAYOUT.home.hidden,
  },
  looks: { ...DEFAULT_LAYOUT.looks, ranking: { layout: "podium", scores: "shown" } },
  info: { ...DEFAULT_LAYOUT.info, hidden: [] },
  content: {
    ...DEFAULT_LAYOUT.content,
    banner: [
      {
        title: t("Today: the lantern parade", "اليوم: موكب الفوانيس"),
        subtitle: t("Bring your paper lantern to the gate", "أحضر فانوسك الورقي إلى البوابة"),
        action: { type: "agenda" },
        image: pictures.parade,
      },
      {
        title: t("Three stamps, one souk", "ثلاثة أختام في سوق واحد"),
        subtitle: t("Find the makers and fill your passport", "زُر الحرفيين واملأ جوازك"),
        action: { type: "quest", questId: quests.passport },
        image: pictures.souk,
      },
    ],
    quickLinks: [
      { label: t("Map", "الخريطة"), icon: "map", action: { type: "maps" } },
      { label: t("Agenda", "الجدول"), icon: "calendar", action: { type: "agenda" } },
      { label: t("Prizes", "الجوائز"), icon: "gift", action: { type: "shop" } },
      {
        label: t("Getting here", "الوصول"),
        icon: "compass",
        action: { type: "link", url: "https://trail.lantern.test/visit" },
      },
    ],
    featured: { kind: "quest", id: quests.passport },
    cards: [
      {
        id: "goodtoknow",
        kind: "text",
        title: t("Good to know", "معلومات تهمّك"),
        body: t(
          "The prayer room is beside the craft pavilion. The Prize desk stays open until the trail closes.",
          "المصلى بجانب جناح الحرف. يبقى مكتب الجوائز مفتوحًا حتى إغلاق الدرب.",
        ),
      },
      {
        id: "closing",
        kind: "countdown",
        label: t("Until the closing night", "حتى ليلة الختام"),
        at: clock.at(1, "22:00").toISOString(),
        atZero: "message",
        message: t("The closing night is here", "بدأت ليلة الختام"),
      },
    ],
    about: t(
      "Follow the lanterns through Wadi Hanifah. Read the gate lantern, play a round in the souk and meet the guide at the falcon tent. The sky deck overlooks the parade.",
      "تتبّع الفوانيس في وادي حنيفة. اقرأ كلمة السر على فانوس البوابة، والعب جولة في السوق، ثم التقِ بالمرشد عند خيمة الصقور. شرفة النجوم تطل على الموكب.",
    ),
    contacts: [
      { label: t("Write to us", "راسلنا"), kind: "email", value: "hello@lantern.test" },
      {
        label: t("Trail website", "موقع الدرب"),
        kind: "link",
        value: "https://trail.lantern.test",
      },
    ],
    page: {
      title: t("Parade guide", "دليل الموكب"),
      blocks: [
        { kind: "heading", text: t("The route", "المسار") },
        {
          kind: "text",
          text: t(
            "Start at the lantern gate. Cross the bridge and follow the lights to the sky deck.",
            "ابدأ من بوابة الفوانيس. اعبر الجسر واتبع الأضواء حتى شرفة النجوم.",
          ),
        },
        { kind: "heading", text: t("What to bring", "ما تحتاج إليه") },
        {
          kind: "list",
          items: t(
            "A paper lantern\nComfortable shoes\nA light jacket",
            "فانوس ورقي\nحذاء مريح\nسترة خفيفة",
          ),
        },
        {
          kind: "text",
          text: t(
            "Pick up paper and a light at the craft pavilion. The falcon tent is our meeting point after the parade.",
            "استلم الورق والمصباح من جناح الحرف. نلتقي عند خيمة الصقور بعد الموكب.",
          ),
        },
      ],
    },
    faq: [
      {
        question: t("Where do I collect my prize?", "أين أستلم جائزتي؟"),
        answer: t(
          "Go to the Prize desk (pin 2 on the map) within 24 hours of reserving. Tap Collect when you reach the guide.",
          "توجّه إلى مكتب الجوائز (رقم 2 على الخريطة) خلال 24 ساعة من الحجز. اضغط على زر الاستلام عند وصولك إلى المرشد.",
        ),
      },
      {
        question: t("How can I join the workshop?", "كيف أشارك في الورشة؟"),
        answer: t(
          "Reserve a free seat in the agenda. Show your QR code at the craft pavilion.",
          "احجز مقعدًا مجانيًا من جدول الفعالية، ثم اعرض رمزك عند جناح الحرف.",
        ),
      },
      {
        question: t("Can children play?", "هل يمكن للأطفال المشاركة؟"),
        answer: t(
          "Yes, with an adult. The treasure hunt on the last day is made for families.",
          "نعم، برفقة شخص بالغ. رحلة الكنز في اليوم الأخير مخصّصة للعائلات.",
        ),
      },
      {
        question: t("Is there parking?", "هل توجد مواقف؟"),
        answer: t(
          "Park at the north lot. A shuttle leaves for the gate every 10 minutes.",
          "تتوفر المواقف في الجهة الشمالية، وتنطلق حافلة إلى البوابة كل 10 دقائق.",
        ),
      },
    ],
  },
});
