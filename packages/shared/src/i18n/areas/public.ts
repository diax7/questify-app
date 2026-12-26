/**
 * Words of the public pages: the landing page, an event's invitation, the links people open and the states of all of
 * them. Every key starts with `visit.` and has both languages (`areas.test.ts`). The venue's screens are in `venue.ts`.
 */
export const PUBLIC_WORDS = {
  // The landing page.
  "visit.headline": { ar: "أكمل المهام، واربح الجوائز", en: "Complete quests. Win real prizes." },
  "visit.join": { ar: "انضم", en: "Join" },
  "visit.clear": { ar: "إفراغ الحقل", en: "Clear the field" },
  "visit.noEvent": { ar: "لم نجد فعالية بهذا الرمز", en: "No event with this code" },
  "visit.scan": { ar: "امسح", en: "Scan" },
  "visit.play": { ar: "العب", en: "Play" },
  "visit.win": { ar: "اربح", en: "Win" },
  "visit.open": { ar: "فعاليات مفتوحة", en: "Open events" },
  "visit.more": { ar: "فعاليات أخرى", en: "More events" },
  "visit.run": { ar: "نظّم فعاليتك", en: "Run your own event" },
  "visit.create": { ar: "أنشئ فعالية", en: "Create event" },
  "visit.appStore": { ar: "حمّله من App Store", en: "Download on the App Store" },
  "visit.organizers": { ar: "للمنظِّمين", en: "Organizers" },

  // An event's invitation. The quests carry the event's own word; the short names stand side by side on a phone.
  "visit.joinEvent": { ar: "انضم إلى الفعالية", en: "Join the event" },
  "visit.by": { ar: "تنظيم {name}", en: "By {name}" },
  "visit.questCount": { ar: "{questMany}: {count}", en: "{count} {questMany}" },
  "visit.questCountOne": { ar: "{questMany}: {count}", en: "{count} {questOne}" },
  "visit.calendar": { ar: "التقويم", en: "Calendar" },
  "visit.share": { ar: "مشاركة", en: "Share" },
  "visit.app": { ar: "التطبيق", en: "App" },
  "visit.copyLink": { ar: "انسخ الرابط", en: "Copy link" },
  "visit.linkCopied": { ar: "نُسخ الرابط", en: "Link copied" },
  "visit.spend": { ar: "استبدل نقاطك", en: "Spend points" },
  "visit.welcome": { ar: "نقاط الترحيب", en: "Welcome points" },
  "visit.sponsors": { ar: "الرعاة", en: "Sponsors" },

  // A guest who has to wait because of others on the same network. The time counts down: "2:31".
  "visit.wait": { ar: "انتظر قليلًا", en: "One moment" },
  "visit.retryIn": { ar: "إعادة المحاولة بعد {time}", en: "Try again in {time}" },

  // Pages that have nothing to show, and the one way on.
  "visit.lost": { ar: "هذه الصفحة غير موجودة", en: "This page doesn't exist" },
  "visit.home": { ar: "الصفحة الرئيسية", en: "Home" },
  "visit.enterCode": { ar: "أدخل رمز الفعالية", en: "Enter an event code" },
  "visit.unpublished": { ar: "لم تُنشر بعد", en: "Not published yet" },
  "visit.noContact": { ar: "التواصل غير متاح", en: "Contact isn't available yet" },
  "visit.noQuestions": { ar: "لا أسئلة بعد", en: "No questions yet" },
  "visit.noAnswers": { ar: "لا إجابات بعد", en: "No answers yet" },

  // The topics of the common questions, each with its picture.
  "visit.topic.question": { ar: "أسئلة عامة", en: "General questions" },
  "visit.topic.problem": { ar: "المشكلات", en: "Problems" },
  "visit.topic.prize": { ar: "الجوائز", en: "Prizes" },
  "visit.topic.report": { ar: "البلاغات", en: "Reports" },
  "visit.topic.app": { ar: "التطبيق", en: "The app" },

  // An invitation that no longer works: what is wrong with it is the page's title.
  "visit.inviteGone": { ar: "دعوة الفريق غير متاحة", en: "Team invite unavailable" },
  "visit.operatorLink": { ar: "رابط المشغّل غير مكتمل", en: "Incomplete operator link" },
  "visit.invitationLink": { ar: "رابط الدعوة غير مكتمل", en: "Incomplete invitation link" },
  "visit.invitationOver": { ar: "انتهت هذه الدعوة", en: "This invitation has ended" },
  "visit.support": { ar: "تواصل مع الدعم", en: "Contact support" },
  "visit.emailUs": { ar: "راسلنا", en: "Email us" },

  // The page that deletes an account, before anything is done.
  "visit.deleteTitle": { ar: "حذف الحساب", en: "Delete your account" },

  // Organizers: the way in, and the way to an account.
  "visit.emailCode": { ar: "أرسل رمز الدخول بالبريد", en: "Email sign-in code" },
  "visit.createAccount": { ar: "إنشاء حساب", en: "Create account" },
  "visit.organizer": { ar: "منظِّم", en: "Organizer" },
  // Under a field of signing in or up that was left empty.
  "visit.passwordMissing": { ar: "أدخل كلمة المرور", en: "Enter your password" },
  "visit.consentMissing": { ar: "وافق للمتابعة", en: "Agree to continue" },

  // A legal document: the version in force with its day, and the list that leads to its sections.
  "visit.version": { ar: "الإصدار {version} · {date}", en: "Version {version} · {date}" },
  "visit.contents": { ar: "المحتويات", en: "Contents" },

  // A team invite opened by somebody who is signed in as somebody else.
  "visit.otherAccount": { ar: "أنت مسجّل بحساب آخر", en: "You are signed in with another account" },

  // The way back to an account, once support opened it for an earlier phone number or email.
  "visit.back.title": { ar: "استرجاع حسابك", en: "Get your account back" },
  "visit.back.what": {
    ar: "يعود {contact} إلى حسابك، وتنتهي جلسات الدخول على كل الأجهزة.",
    en: "{contact} goes back on your account, and every device is signed out.",
  },
  "visit.back.button": { ar: "استرجاع حسابي", en: "Get my account back" },
  "visit.back.taken": {
    ar: "{contact} مستخدَم الآن في حساب آخر. احذف ذلك الحساب أولًا، ثم افتح الرابط من جديد.",
    en: "Another account uses {contact} now. Delete that account first, then open this link again.",
  },
  "visit.back.noLink": { ar: "لم يعد هذا الرابط صالحًا.", en: "This link no longer works." },
  "visit.back.done": { ar: "عاد حسابك إليك", en: "Your account is yours again" },
  "visit.back.open": { ar: "افتح التطبيق", en: "Open the app" },

  // What a search engine or a shared link shows under a page's title. Never drawn on the page itself.
  "visit.meta.site": {
    ar: "مهام ونقاط وجوائز حقيقية في الفعاليات.",
    en: "Quests, points and real prizes at events.",
  },
  "visit.meta.questions": {
    ar: "إجابات الأسئلة الشائعة عن Questify.",
    en: "Answers to common questions about Questify.",
  },
  "visit.meta.contact": {
    ar: "طرق التواصل مع فريق Questify.",
    en: "Ways to reach the Questify team.",
  },
  "visit.meta.legal": {
    ar: "شروط Questify وسياساتها.",
    en: "Questify's terms and policies.",
  },
  "visit.meta.delete": {
    ar: "احذف حسابك في Questify وبياناته.",
    en: "Delete your Questify account and its data.",
  },
  "visit.meta.signIn": {
    ar: "دخول المنظِّمين إلى لوحة تحكم Questify.",
    en: "Organizer sign-in to the Questify dashboard.",
  },
} as const;
