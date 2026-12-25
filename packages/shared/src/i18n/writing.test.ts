import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Language } from "./digits";
import { isLockedText } from "./locked";
import { MESSAGES } from "./messages";

/**
 * How every text is written, in both languages: its marks, its numbers and its words (`docs/design/ARABIC_GLOSSARY.md`,
 * the copy audit of December 2026). The words an event renames are checked by `event-words.test.ts`, the digits by
 * `translate.test.ts`.
 */

type Key = keyof typeof MESSAGES;
/** A key, or the start of several when it ends in a dot, and why the rule does not hold for it. */
type Reasons = Readonly<Record<string, string>>;

const LANGUAGES = ["ar", "en"] as const;
const KEYS = Object.keys(MESSAGES) as Key[];

const starts = (key: string, entry: string): boolean =>
  entry.endsWith(".") ? key.startsWith(entry) : key === entry;

/** The words of a text: its places hold values, not words. */
const words = (key: Key, language: Language): string =>
  MESSAGES[key][language].replaceAll(/\{\w+\}/g, "…");

const breaking = (wrong: (text: string) => boolean, languages: readonly Language[] = LANGUAGES) =>
  KEYS.flatMap((key) =>
    languages
      .filter((language) => wrong(MESSAGES[key][language]))
      .map((language) => `${key} (${language}): ${MESSAGES[key][language]}`),
  );

/** A text without what is no mark between words: the commas of 100,000 and of "24.71, 46.67", and the columns of a file. */
const betweenWords = (text: string): string =>
  text.replaceAll(/\d,(?=\d{3}| \d+\.\d)/g, "").replace(/: type.*\./, "");

describe("the marks of a text", () => {
  it("has words, and no space at either end", () => {
    expect(breaking((text) => text.trim() === "" || text !== text.trim())).toEqual([]);
  });

  it("never ends in two marks", () => {
    expect(breaking((text) => /[.…،,؛;:؟?!]\s*[.…،,؛;:؟?!]$/.test(text))).toEqual([]);
  });

  it("gives the line that stands for an empty list no full stop: it is a title", () => {
    expect(breaking((text) => /^(?:No|Nothing)\b[^.?!]* yet\.$/.test(text), ["en"])).toEqual([]);
    expect(breaking((text) => /^لا [^.؟!:]* بعد\.$/.test(text), ["ar"])).toEqual([]);
  });

  it("uses each language's own comma, semicolon and question mark", () => {
    expect(breaking((text) => /[,;?]/.test(betweenWords(text)), ["ar"])).toEqual([]);
    expect(breaking((text) => /[،؛؟]/.test(text), ["en"])).toEqual([]);
  });

  it("puts a left-to-right mark before a plus sign in Arabic, so the sign stays with its number", () => {
    expect(breaking((text) => /(?<!\u200E)\+/.test(text), ["ar"])).toEqual([]);
  });

  it("writes an invisible sign as its escape: nobody sees one in the file, and the next edit loses it", () => {
    const files = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" });
    const hidden = files
      .filter((file) => file.endsWith(".ts"))
      .filter((file) =>
        /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/.test(
          readFileSync(join(import.meta.dirname, file), "utf8"),
        ),
      );
    expect(hidden).toEqual([]);
  });

  it("has straight apostrophes", () => {
    expect(breaking((text) => /[‘’]/.test(text))).toEqual([]);
  });
});

describe("a number in an Arabic text", () => {
  /** The places that hold a word, a name or a moment. */
  const WORDS =
    "(?:quest|category|player|operator)(?:One|Many|OneCap|Cap|Heading)|name|names|title|titles|label|text|note|reason|item|event|quest|category|player|reward|prize|session|sponsor|organizer|organizers|booth|station|host|feature|device|client|picture|scene|city|username|email|contact|code|key|word|letter|mark|language|currency|tier|field|fields|value|values|option|answer|state|status|kind|action|channel|metric|goal|issue|part|page|area|access|list|lines|facts|domains|interests|version|sentTo|place|where|by|grant|old|new|ar|en|when|at|time|date|day|weekday|month|period|cadence|start|end|deadline|span|zone|firstTime|lastTime|firstValue|lastValue";
  /** The places whose number says which one, not how many: «المركز {rank}». */
  const WHICH = "level|rank|position|step|row|column|line|attempt|current|from|to";
  /** What may follow an amount, which is every other place: a word it does not count, or the short sign of a unit. */
  const FREE =
    "من|ممن|في|على|إلى|عند|حتى|أو|مع|عن|كحد|خلال|بانتظار|بسبب|بعد|قبل|لكل|لك|لا|لأن|لمدة|لهذه|لأعلى|لأسفل|لتجنّب|لل\\S+|هذه|اليوم|أخرى|تحتاج|يحتاج|صحيحة|جاهزة|و\\S*|بال\\S+|د|ث|س|ي|م|كم|ميغابايت";
  const COUNTED = new RegExp(
    `\\{(?!(?:${WORDS}|${WHICH})\\})\\w+\\}%? (?!(?:${FREE})(?![\\u0621-\\u0652]))[\\u0621-\\u064A{]`,
  );

  const FIXED: Reasons = {
    "games.target.": "the numbers of the levels, fixed in code",
    "play.game.timeLimit": "the seconds of a level, fixed in code",
    "daily.word.cardProgress": "six tries, fixed in code",
    "joinFields.choiceHint": "a limit fixed in code",
    "guests.tooMany": "a limit fixed in code",
    "interests.limit": "a limit fixed in code",
    "layout.cardsFull": "a limit fixed in code",
    "layout.partsFull": "a limit fixed in code",
    "hq.addon.again": "a wait fixed in code",
  };

  // The noun changes with its number (3 أيام, 11 يومًا, 100 يوم): «النقاط: 40» is right for every one of them (ADR-058).
  it("never stands before the noun it counts, except where the text has a form for each number", () => {
    const wrong = KEYS.filter((key) => COUNTED.test(MESSAGES[key].ar))
      .filter((key) => !/few$|many$/i.test(key))
      .filter((key) => !Object.keys(FIXED).some((entry) => starts(key, entry)));
    expect(
      wrong.map((key) => `${key}: ${MESSAGES[key].ar}`),
      "say «النقاط: {count}»; a new place that holds a word or a name goes into WORDS",
    ).toEqual([]);
  });
});

describe("a large number", () => {
  // As `formatNumber` writes the amounts beside it. A year has no comma, nor has a number inside a date or a code.
  it("has its comma from a thousand on", () => {
    const bare = /(?<![\w,.:/-])(?!20[2-9]\d(?!\d))\d{4,}(?![\w,:/-])/;
    expect(breaking((text) => bare.test(text))).toEqual([]);
  });
});

/** Whole Arabic words, also behind «و», «ف», the article and the one-letter prepositions. */
const ar = (...forms: string[]): RegExp =>
  new RegExp(
    `(?<![\\u0621-\\u0652])[وف]?(?:ال|لل|بال|كال|[لبك])?(?:${forms.join("|")})(?![\\u0621-\\u0652])`,
  );
/** Whole English words, whatever their case. */
const en = (...forms: string[]): RegExp => new RegExp(`\\b(?:${forms.join("|")})\\b`, "i");

type Rule = Readonly<{
  /** The word of the glossary. */
  say: string;
  never: readonly RegExp[];
  /** The texts the rule is about, when the word is right elsewhere. */
  only?: readonly string[];
  except?: Reasons;
}>;

const LAWYER = "legal wording: the lawyer changes it";

/** The "Never write" column of the glossary, and the forms no text of ours uses. */
const RULES: readonly Rule[] = [
  { say: "الفعالية", never: [/(?:ال|لل)(?:حدث|أحداث)(?![\u0621-\u0652])/] },
  { say: "quest", never: [en("landmarks?")] },
  { say: "تحدي اليوم", never: [/التحدي اليومي/] },
  {
    say: "النقاط, points",
    never: [ar("عملة"), en("currency")],
    except: { "terms.": "the form that names the currency and picks its picture" },
  },
  { say: "الخبرة, or XP beside a number", never: [/نقطة خبرة/] },
  { say: "الإنجاز, achievement", never: [ar("شارة", "شارات"), en("badges?")] },
  {
    say: "الترتيب, ranking",
    never: [en("leaderboards?", "boards?", "standings")],
    except: {
      "maps.page.board": "the picture a map is drawn on",
      "maps.page.boardHint": "the picture a map is drawn on",
      "maps.issue.place": "the picture a map is drawn on",
    },
  },
  {
    say: "المركز, for one person's number",
    never: [/المرتبة/, /ترتيبك/],
    except: { "shop.lowersRank": "«نقاط ترتيبك»", "design.yourOrder": "the order of a list" },
  },
  {
    say: "الجائزة",
    never: [
      ar("قطعة", "قطع", "غرض", "أغراض"),
      /ملموس/,
      /\bphysical (?:rewards?|prizes?|items?)\b/i,
    ],
    except: { "play.game.": "the pieces of the picture puzzle" },
  },
  {
    say: "الاستبدال, redeem or get: points buy nothing, and the prize desk sells nothing",
    never: [
      ar("شراء", "اشترى", "اشتريت", "يشتري", "تشتري\\S*", "بيع", "باع", "[يت]بيع", "مبيعات?"),
      en("buy", "buys", "buying", "bought", "purchases?", "sells?", "selling", "sales?"),
      /\bsold\b(?! out)/i,
    ],
    except: {
      "rules.free": "taking part in a contest costs no money",
      "wizard.quests.nfcHint": "tags bought with money",
      "console.addons": "what an organizer pays for",
    },
  },
  {
    say: "مكتب الجوائز",
    never: [/منصة الجوائز/],
    except: { "rules.claimLater": LAWYER, "rules.claimBy": LAWYER },
  },
  { say: "الفائزون والنتائج", never: [/الجوائز والنتائج/] },
  { say: "رمزي, الرمز, code", never: [/رمز My QR/, ar("كود"), /الرمز المباشر/, en("live codes?")] },
  { say: "الحذف, الإزالة", never: [ar("محو"), en("erased?", "erasing", "erasure", "wiped?")] },
  {
    say: "بطاقة NFC, tag",
    never: [/ملصق/, ar("وسم", "وسوم"), en("stickers?")],
    except: {
      "guests.": "the mark beside a name on the guest list",
      "audience.": "the mark beside a name on the guest list",
      "changeSets.field.tags": "the mark beside a name on the guest list",
    },
  },
  {
    say: "المدعو, guest",
    never: [ar("ضيف", "ضيوف")],
    except: { "guests.tagHint": "«كبار الضيوف», an example of a mark" },
  },
  {
    say: "قائمة الاستبعاد, exclusion list",
    never: [/قائمة المنع/, /خارج الترتيب/, en("not ranked")],
    except: { "passport.unranked": "an event without a place" },
  },
  {
    say: "the event's word for its players",
    never: [ar("مشارك", "مشاركون", "مشاركين"), en("participants?")],
    except: {
      "community.measure.players": "how many people took part",
      "community.unlock.players": "how many people took part",
    },
  },
  {
    say: "the event's word for its operators, or فريق الفعالية, the event team",
    never: [ar("طاقم", "موظف", "موظفون", "موظفين"), en("staff", "crew")],
    except: {
      "rules.howWinners": LAWYER,
      "joinCard.nameStaff": LAWYER,
      "names.audience.staff": LAWYER,
    },
  },
  {
    say: "Questify, in Latin letters",
    never: [/كويست[ي]?فاي/],
    except: {
      "console.messages.issue.brandMissing": "the sender name of the SMS (CW-21, the owner)",
    },
  },
  { say: "لوحة Questify", never: [/لوحة الإدارة/] },
  {
    say: "الدرب, trail",
    never: [ar("مسار", "مسارات")],
    except: { "maps.page.intro": "routes on a map", "analytics.funnel": "the steps people got to" },
  },
  { say: "القصة, story", never: [/ملخ[ّ]?ص/, en("recaps?")] },
  {
    say: "الهدف الجماعي, community goal",
    never: [/مهمة للجميع/, ar("مجتمع"), en("community quests?")],
    except: {
      "console.legal.doc.communityGuidelines": "«إرشادات المجتمع»",
    },
  },
  { say: "المرحلة", never: [ar("محطة", "محطات")], only: ["community."] },
  { say: "الهدف الختامي", never: [/[ال]?دفعة [ال]*أخيرة/] },
  { say: "بوقت محدود, flash", never: [/خاطف/, /\btimed (?!out)\w+/i] },
  { say: "التصويت المباشر, الاستبيان", never: [ar("استطلاع", "استطلاعات")] },
  {
    say: "الإجابة, for what a player sends and the team reviews",
    never: [ar("مشاركة", "مشاركات", "مشاركت\\S*")],
    only: ["submissions.", "submission.", "operator.review."],
  },
  { say: "بانتظار المراجعة", never: [/قيد المراجعة/] },
  { say: "الجدول, agenda", never: [ar("برنامج"), en("program", "programme", "programs")] },
  { say: "أنواع الإشعارات, notification types", never: [ar("موضوع", "مواضيع"), en("topics?")] },
  {
    say: "طلب المساعدة, help request",
    never: [ar("تذكرة", "تذاكر"), en("tickets?")],
    except: { "joinField.ticketNumber": "the number on a person's event ticket" },
  },
  {
    say: "الحالة, case",
    never: [ar("إشارة", "إشارات"), /\b(?:an?|the|this|each|every|open) flags?\b/i],
  },
  {
    say: "تأكيد النتائج",
    never: [ar("اعتماد")],
    except: {
      "invCampaign.": "Questify approves an invitation request",
      "console.invCampaign.": "Questify approves an invitation request",
      "hq.invitation.": "Questify approves an invitation request",
    },
  },
  {
    say: "الحملة, campaign",
    never: [ar("موسم", "مواسم"), en("seasons?")],
    only: ["console.questify."],
  },
  { say: "تصميم الشاشات", never: [ar("تخطيط")] },
  { say: "التغييرات, changes", never: [/مجموع(?:ة|ات) (?:ال)?تغييرات/, en("change sets?")] },
  {
    say: "الجوال",
    // «رقم الهاتف» is the name of a number a person writes down.
    never: [/(?<!أرقام |رقم |[\u0621-\u0652])[وف]?(?:ال|لل|بال|[لبك])?(?:هاتف|هواتف)/],
    except: { "contact.phone": "a way to reach the organizer" },
  },
  { say: "جارية, live", never: [ar("مباشرة")], only: ["hq.", "console.health."] },
  { say: "إلغاء الربط, unpair", never: [en("revoked?")], only: ["devices."] },
  {
    say: "iPhone, Android and App Store, in Latin letters",
    never: [/[آا]يفون|[أا]ندرويد|[آأ]بل(?![\u0621-\u0652])/],
  },
  {
    say: "المنظِّم, الجهة المنظِّمة",
    never: [ar("منظّ?م", "منظّ?مة", "منظّ?مين")],
    except: {
      "rules.howWinners": LAWYER,
      "rules.claimLater": LAWYER,
      "play.survey.private": LAWYER,
    },
  },
  {
    say: "a verb of its own: «حُفظ», «أرسلنا», «احفظ», «حسابك»",
    never: [
      ar("تمّ?", "تمّ?ت", "يتم", "سيتم"),
      ar("قم"),
      /القيام ب/,
      /الخاصة? ب(?:ك|هم?|نا)(?![\u0621-\u0652])/,
      ar("يرجى", "الرجاء"),
    ],
  },
  {
    // An event may call its quest «التحدي»: what is said of it without the noun must fit that too (ADR-253).
    say: "nothing feminine for a quest or a category without its noun: «هذا غير متاح الآن»",
    never: [
      ar("متاحة", "مقفلة", "مخفية", "ظاهرة", "موقوفة", "مغلقة", "مفتوحة"),
      /(?:أنجز|أوقف|أكمل|يكمل|إكمال|إنجاز|تلعب|بدؤ|منح|تستأنف)(?:ت|وا|ون)?ها(?![\u0621-\u0652])/,
      /(?:تبدأ|تنتهي|تُفتح|تُغلق|تفتح|تغلق) (?:…|بعد)|تتجدد|ستُحذف|لم تُ|(?:انتهت|^متخطّ?اة)$/,
    ],
    only: [
      "questsTab.",
      "quests.opens",
      "quests.closes",
      "quests.flash.",
      "quests.category.",
      "quests.field.",
      "quests.hidden",
      "quests.points.",
      "quests.deletePlayed.",
      "quests.deleteBody",
      "quests.deleteCategoryBody",
      "quests.needsApp",
      "quests.needsAppHint",
      "builder.firstBonus.",
      "mapsView.status.",
      "kiosk.",
      "device.shut.",
      "control.quests.",
      "control.pause.",
      "control.resume.",
      "liveOps.flash",
      "eventHome.",
      "audience.",
    ],
  },
  { say: "الحد الأقصى", never: [/الحد الأعلى/] },
  { say: "color, meters", never: [/colour|metres?\b/i] },
  {
    say: "a short form: isn't, can't, won't",
    never: [
      en("cannot", "(?:do|does|did|is|are|was|were|has|have|had|will|would|could|should|can) not"),
    ],
    except: { "rules.howWinners": LAWYER, "rules.notSponsors": LAWYER },
  },
];

const broken = ({ never, only }: Rule): Key[] =>
  KEYS.filter((key) => only === undefined || only.some((entry) => starts(key, entry)))
    .filter((key) => !isLockedText(key))
    .filter((key) =>
      LANGUAGES.some((language) => never.some((word) => word.test(words(key, language)))),
    );

describe("the words of a text", () => {
  it.each(RULES)("says $say", (rule) => {
    const wrong = broken(rule).filter(
      (key) => !Object.keys(rule.except ?? {}).some((entry) => starts(key, entry)),
    );
    expect(wrong.map((key) => `${key}: ${MESSAGES[key].ar} / ${MESSAGES[key].en}`)).toEqual([]);
  });

  it("leaves a text out only for a reason that still holds", () => {
    const idle = RULES.flatMap((rule) => {
      const keys = broken(rule);
      return Object.keys(rule.except ?? {})
        .filter((entry) => !keys.some((key) => starts(key, entry)))
        .map((entry) => `${rule.say}: ${entry}`);
    });
    expect(idle).toEqual([]);
  });
});
