/**
 * Words of the Design pages: an event's look, layout and words, beside the live phone. Every key starts with `design.`
 * and has both languages (`areas.test.ts`).
 */
export const DESIGN_WORDS = {
  "design.title": { ar: "التصميم", en: "Design" },
  "design.look": { ar: "المظهر", en: "Look" },
  "design.layout": { ar: "الشاشات", en: "Layout" },
  "design.words": { ar: "الكلمات", en: "Words" },
  "design.styles": { ar: "الأنماط", en: "Styles" },
  // Beside the heading of the styles, once the look is none of them.
  "design.custom": { ar: "مخصّص", en: "Custom" },
  "design.colour": { ar: "اللون", en: "Color" },
  "design.currency": { ar: "النقاط", en: "Points" },
  "design.pictures": { ar: "الشعار والغلاف", en: "Logo and cover" },
  "design.cover": { ar: "صورة الغلاف", en: "Cover" },
  "design.editName": { ar: "تعديل الاسم", en: "Edit name" },
  // The two boxes of one of the event's words; the switch above them says in which language.
  "design.form.one": { ar: "مفرد", en: "Singular" },
  "design.form.many": { ar: "جمع", en: "Plural" },
  // One switch for the boxes to write in and the live phone together.
  "design.language": { ar: "اللغة", en: "Language" },

  // The parts of the app that have more than one look, and the looks.
  "design.views": { ar: "طريقة العرض", en: "Views" },
  "design.ranking": { ar: "الترتيب", en: "Ranking" },
  "design.quests": { ar: "{questHeading}", en: "{questCap}" },
  "design.shop": { ar: "المتجر", en: "Shop" },
  "design.list": { ar: "قائمة", en: "List" },
  "design.podium": { ar: "منصة التتويج", en: "Podium" },
  "design.grid": { ar: "شبكة", en: "Grid" },
  "design.placesOnly": { ar: "المراكز فقط", en: "Places only" },
  "design.celebration": { ar: "الاحتفال", en: "Celebration" },
  "design.celebration.calm": { ar: "هادئ", en: "Calm" },
  "design.celebration.classic": { ar: "كلاسيكي", en: "Classic" },
  "design.celebration.festive": { ar: "احتفالي", en: "Festive" },
  "design.play": { ar: "شغّل الاحتفال", en: "Play the celebration" },
  "design.style.lantern": { ar: "ليلة الفوانيس", en: "Lantern night" },
  "design.style.race": { ar: "السباق", en: "Race" },
  "design.style.souk": { ar: "السوق", en: "Souk" },
  "design.style.calm": { ar: "هدوء", en: "Calm" },

  // The part of the layout that never moves, the part the organizer orders, and the bar's names.
  "design.alwaysFirst": { ar: "أولًا دائمًا", en: "Always first" },
  "design.yourOrder": { ar: "بترتيبك", en: "In your order" },
  "design.nameAndLanterns": { ar: "الاسم والفوانيس", en: "Name and lanterns" },
  "design.suggest": { ar: "اقترح التالي", en: "Suggest the next {questOne}" },
  "design.pointsAndRank": { ar: "النقاط والمركز", en: "Points and rank" },
  "design.prizesAndAnswers": { ar: "الجوائز والردود", en: "Prizes and answers" },
  "design.position": {
    ar: "{item}، {position} من {total}",
    en: "{item}, {position} of {total}",
  },
  "design.barNames": { ar: "أسماء الشريط", en: "Bar names" },
  "design.pages": { ar: "الصفحات", en: "Pages" },
  "design.empty": { ar: "فارغ", en: "Empty" },
  "design.pictureMissing": { ar: "اختر صورة.", en: "Choose an image." },

  "design.reset": { ar: "إعادة التعيين", en: "Reset" },
  "design.up": { ar: "نقل لأعلى", en: "Move up" },
  "design.down": { ar: "نقل لأسفل", en: "Move down" },
  "design.resetTitle": { ar: "إعادة تعيين الشاشات؟", en: "Reset the layout?" },
  "design.resetBody": {
    ar: "يعود الشريط والشاشة الرئيسية إلى ترتيب Questify. تبقى بطاقاتك وكلماتك وصورك كما هي.",
    en: "The bar and Home go back to Questify's order. Your cards, words and pictures stay as they are.",
  },
  "design.wordInvalid": {
    ar: "اكتبها بالحروف، دون أرقام أو أقواس. الحد الأقصى: {max}.",
    en: "Use letters, no digits or brackets. At most {max}.",
  },
  "design.wordsFailed": { ar: "لم تُحفظ الكلمات", en: "Words weren't saved" },
  "design.partFailed": { ar: "لم يُحفظ: {part}", en: "{part} wasn't saved" },

  // The live phone beside every editor.
  "design.phone.title": { ar: "التطبيق", en: "The app" },
  "design.phone.preview": { ar: "معاينة", en: "Preview" },
  "design.phone.show": { ar: "عرض", en: "Show" },
  "design.phone.before": { ar: "قبل البدء", en: "Before it starts" },
  "design.phone.first": { ar: "أول زيارة", en: "First visit" },
  "design.phone.halfway": { ar: "في المنتصف", en: "Halfway" },
  "design.phone.allDone": { ar: "أُنجز كل شيء", en: "All {questMany} done" },
  "design.phone.after": { ar: "بعد الانتهاء", en: "After the end" },
  "design.phone.failed": { ar: "تعذّرت المعاينة", en: "Couldn't show the preview" },
} as const;
