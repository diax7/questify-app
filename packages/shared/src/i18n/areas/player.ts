/** Words of a player outside one event: discovery, the journey, the locker, daily play, notices and settings. Every key starts with `me.` and has both languages (`areas.test.ts`). */
export const PLAYER_WORDS = {
  "me.updateTitle": { ar: "الإصدار الجديد جاهز", en: "A new version is ready" },
  "me.update": { ar: "حدّث التطبيق", en: "Update the app" },
  "me.notFound": { ar: "الصفحة غير موجودة", en: "Page not found" },
  "me.signIn": { ar: "سجّل الدخول للمتابعة", en: "Sign in to continue" },
  "me.online": { ar: "عاد الاتصال", en: "Back online" },
  "me.lightOn": { ar: "شغّل الإضاءة", en: "Turn on the light" },
  "me.lightOff": { ar: "أطفئ الإضاءة", en: "Turn off the light" },
  "me.cameraFailed": { ar: "تعذّر تشغيل الكاميرا", en: "Couldn't start the camera" },
  "me.cameraBrowser": {
    ar: "اسمح بالكاميرا من إعدادات المتصفح.",
    en: "Allow the camera in your browser's settings.",
  },
  // Signing out in a browser without a connection: the button beside it is `common.retry`.
  "me.signOutFailed": { ar: "تعذّر تسجيل الخروج", en: "Couldn't sign out" },
  // A daily game that stands for the whole week (CW-19); for one day it is `daily.challenge.title`, `daily.word.title`.
  "me.challengeWeek": { ar: "تحدي الأسبوع", en: "This week's challenge" },
  "me.wordWeek": { ar: "كلمة الأسبوع", en: "This week's word" },
  // Home: the one way into the event that is on now.
  "me.continue": { ar: "تابع", en: "Continue" },
  // Explore: what is on in the city the player chose, and the public events beside the ones picked for them.
  "me.inCity": { ar: "في {city}", en: "In {city}" },
  "me.moreEvents": { ar: "فعاليات أخرى", en: "More events" },
  // When the next daily game opens: its name, and a day with its hour (ADR-300: a date, never a timer).
  "me.nextWord": { ar: "الكلمة التالية", en: "Next word" },
  "me.nextChallenge": { ar: "التحدي التالي", en: "Next challenge" },
  "me.todayAt": { ar: "اليوم، {time}", en: "Today, {time}" },
  "me.tomorrowAt": { ar: "غدًا، {time}", en: "Tomorrow, {time}" },
  // You: the level and what comes next, the book of stamps, and the way out of an event (FR-1703).
  "me.toGo": { ar: "بقي {xp}\u00a0XP", en: "{xp}\u00a0XP to go" },
  "me.of": { ar: "{done} من {total}", en: "{done} of {total}" },
  // Of the events, cities or quests a Questify quest counts: each of them is feminine in Arabic.
  "me.oneLeft": { ar: "بقيت واحدة", en: "1 left" },
  "me.wear": { ar: "غيّر مظهرك الآن", en: "Wear it now" },
  "me.wearing": { ar: "في مظهرك الآن", en: "In your look now" },
  "me.new": { ar: "جديد", en: "New" },
  "me.reached": { ar: "بلغته", en: "Reached" },
  "me.locked": { ar: "مقفل", en: "Locked" },
  "me.undo": { ar: "تراجع", en: "Undo" },
  "me.levels": { ar: "المستويات", en: "Levels" },
  "me.stamps": { ar: "الأختام: {count}", en: "Stamps: {count}" },
  "me.leave": { ar: "غادر الفعالية", en: "Leave this event" },
  "me.leaveTitle": { ar: "مغادرة {event}؟", en: "Leave {event}?" },
  "me.leaveBody": {
    ar: "لن تتمكن من اللعب فيها، وستتوقف إشعاراتها، ولن يُحتسب ما هو بانتظار المراجعة. وإن انضممت مجددًا عادت إليك نقاطك.",
    en: "You can't play in it anymore, its notifications stop, and what is waiting for review won't count. If you join again, your points are back.",
  },
  "me.nameFrom": {
    ar: "يمكنك تغييره مجددًا ابتداءً من {date}",
    en: "You can change it again from {date}",
  },
  "me.leaveFailed": { ar: "تعذّرت مغادرة الفعالية", en: "Couldn't leave the event" },
  // Notifications, in groups by day.
  "me.today": { ar: "اليوم", en: "Today" },
  "me.yesterday": { ar: "أمس", en: "Yesterday" },
  "me.earlier": { ar: "أقدم", en: "Earlier" },
  // The account: how you sign in, what is yours to decide, and the code that proves it is you.
  "me.signInSection": { ar: "الدخول", en: "Sign-in" },
  "me.privacySection": { ar: "الخصوصية", en: "Privacy" },
  "me.sendCodeTo": { ar: "أرسل الرمز إلى", en: "Send the code to" },
  "me.codeOver": {
    ar: "لم يعد هذا الرمز صالحًا. أرسل رمزًا جديدًا.",
    en: "This code no longer works. Send a new one.",
  },
  // Who a request goes to, by the event's own name; and what is new on this phone alone.
  "me.eventTeam": { ar: "فريق {event}", en: "{event} team" },
  "me.onThisDevice": { ar: "على هذا الجهاز", en: "On this device" },
  // A device of which only the sign-in is known.
  "me.device": { ar: "جهاز", en: "Device" },
  // A long list to choose one from, such as the cities.
  "me.search": { ar: "بحث", en: "Search" },
  "me.nothingFound": { ar: "لا نتائج", en: "No results" },
  "me.helpOther": { ar: "شيء آخر", en: "Something else" },
  "me.requestsClosed": { ar: "طلبات الفعالية مغلقة", en: "Event requests closed" },
  "me.newReply": { ar: "ردّ جديد", en: "New reply" },
  "me.fileHolds": { ar: "محتوى الملف", en: "What is in the file" },
  "me.version": { ar: "الإصدار {version}", en: "Version {version}" },
} as const;
