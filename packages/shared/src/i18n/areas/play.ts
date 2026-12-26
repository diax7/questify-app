/** Words of one quest: its page, its games, proof, scanning and live moments. Every key starts with `moment.` and has both languages (`areas.test.ts`). */
export const PLAY_AREA_WORDS = {
  "moment.backToTrail": { en: "Back to the trail", ar: "عُد إلى الدرب" },
  "moment.photoFailed": {
    en: "Couldn't open it. Try again, or add the photo another way.",
    ar: "تعذّر الفتح. حاول مرة أخرى، أو أضف الصورة بطريقة أخرى.",
  },
  "moment.first": { en: "Among the first {slots}", ar: "من أول {slots}" },
  // For a bonus that only the first player gets.
  "moment.theFirst": { en: "The first", ar: "الأول فقط" },
  // Beside the points, for a player who still saw the bonus for the first and came too late for it.
  "moment.bonusGone": { en: "The bonus is gone", ar: "نفدت المكافأة" },
  "moment.streak": { en: "{days}-day streak", ar: "سلسلة الأيام: {days}" },
  "moment.notAccepted": { en: "Not accepted", ar: "لم تُقبل إجابتك" },
  "moment.notSent": { en: "Your answer wasn't sent", ar: "لم تُرسل إجابتك" },
  "moment.answerRemoved": { en: "Answer and points removed", ar: "أُزيلت إجابتك ونقاطها" },
  "moment.tip": { en: "Tip", ar: "تلميح" },
  "moment.nextTry": { en: "Next try in {span}", ar: "المحاولة التالية بعد {span}" },
  "moment.tryAgainIn": { en: "Try again in {span}", ar: "أعد المحاولة بعد {span}" },
  "moment.playAgain": { en: "Play again", ar: "العب مرة أخرى" },
  "moment.resultWaits": {
    en: "Your result is saved. We'll keep sending it for {span}, so keep the app open.",
    ar: "نتيجتك محفوظة، وسنواصل إرسالها لمدة {span}. أبقِ التطبيق مفتوحًا.",
  },
} as const;
