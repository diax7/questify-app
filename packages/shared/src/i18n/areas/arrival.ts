/** Words of arriving: the opening, sign-in, choosing a player, the camp and joining. Every key starts with `arrival.` and has both languages (`areas.test.ts`). */
export const ARRIVAL_WORDS = {
  // One tap accepts the terms, whose two links stand above the button, and asks for the code (locked: `locked.ts`).
  "arrival.acceptAndSend": { en: "Accept and send the code", ar: "أوافق وأطلب الرمز" },
  // What belongs in the field: an example, the same in both languages.
  "arrival.phoneExample": { en: "05X XXX XXXX", ar: "05X XXX XXXX" },
  "arrival.emailExample": { en: "name@example.com", ar: "name@example.com" },
  "arrival.sendIn": { en: "Send the code in {time}", ar: "اطلب الرمز بعد {time}" },
  "arrival.newCodeIn": { en: "New code in {time}", ar: "رمز جديد بعد {time}" },
  // A code that was not right, with the tries that are left: it is one short line over the keyboard. The server allows three.
  "arrival.wrongCodeFew": {
    en: "Wrong code · {count} tries left",
    ar: "رمز غير صحيح · بقيت {count} محاولات",
  },
  "arrival.wrongCodeTwo": {
    en: "Wrong code · 2 tries left",
    ar: "رمز غير صحيح · بقيت محاولتان",
  },
  "arrival.wrongCodeOne": {
    en: "Wrong code · 1 try left",
    ar: "رمز غير صحيح · بقيت محاولة واحدة",
  },
  "arrival.anotherName": { en: "Another name", ar: "اسم آخر" },
  // The first part of a suggested player name, such as Explorer_4821: one word, because a name holds no spaces.
  "arrival.explorer": { en: "Explorer", ar: "مستكشف" },
  "arrival.goIn": { en: "Go to the event", ar: "انتقل إلى الفعالية" },
  // It takes the place of "Live now" at the moment a person is let in.
  "arrival.inside": { en: "You're in", ar: "انضممت" },
  // The first line of what the organizer sees, when the card asks for a full name and says beside it who will see it.
  "arrival.fullNameStaff": {
    en: "Your full name, for the event's team only",
    ar: "اسمك الكامل، لفريق الفعالية فقط",
  },
  "arrival.fullNameEveryone": {
    en: "Your full name, for everyone in the event",
    ar: "اسمك الكامل، لكل من في الفعالية",
  },
  // Why the gate stays shut, in as few words as a person reads at once.
  "arrival.tooMany": { en: "Too many tries", ar: "محاولات كثيرة" },
  "arrival.tryIn": { en: "Try again in {time}", ar: "حاول مرة أخرى بعد {time}" },
  "arrival.backSoon": { en: "Back soon", ar: "نعود قريبًا" },
  "arrival.inviteOnly": { en: "By invitation only", ar: "بدعوة فقط" },
  "arrival.inviteGone": {
    en: "This invitation is no longer open",
    ar: "لم تعد هذه الدعوة متاحة",
  },
  // Under the camera that reads an event's code, for a person whose camera cannot.
  "arrival.typeCode": { en: "Type the code", ar: "اكتب الرمز" },
  // The story's one button that is only read aloud: a pause and a play sign are drawn.
  "arrival.pause": { en: "Pause", ar: "إيقاف مؤقت" },
  "arrival.play": { en: "Play", ar: "تشغيل" },
} as const;
