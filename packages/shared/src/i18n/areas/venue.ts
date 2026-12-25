/**
 * Words of the screens at the venue: the big screen, the kiosk, the station and pairing. Every key starts with `venue.`
 * and has both languages (`areas.test.ts`). `{name}` is a username, `{questMany}` the event's own word.
 */
export const VENUE_WORDS = {
  "venue.join": { ar: "انضم الآن", en: "Join now" },
  "venue.leads": { ar: "{name} في الصدارة", en: "{name} takes the lead" },
  "venue.top": { ar: "{name} ضمن أفضل 10", en: "{name} is in the top 10" },
  "venue.climb": { ar: "{name} في المركز {place}", en: "{name} is now in place {place}" },
  // `{quests}` is the event's own word: the plural in Arabic, and in English the form that goes with the number.
  "venue.recent": {
    ar: "{quests} في آخر 10 دقائق: {count}",
    en: "{count} {quests} in 10 minutes",
  },
  "venue.paused": { ar: "توقّف التحديث مؤقتًا", en: "Updates paused" },
  "venue.sponsors": { ar: "برعاية", en: "Sponsored by" },
  // The organizer's page: the screens that are paired, and the page a further one opens.
  "venue.screens": { ar: "الشاشات", en: "Screens" },
  "venue.openScreen": { ar: "فتح الشاشة", en: "Open screen" },
  "venue.scene.join": { ar: "الانضمام", en: "Join" },
  "venue.scene.sponsors": { ar: "الرعاة", en: "Sponsors" },
  // The list of scenes on the organizer's page: where a scene stands among those that show, and why one cannot.
  "venue.scene.up": { ar: "نقل لأعلى", en: "Move up" },
  "venue.scene.down": { ar: "نقل لأسفل", en: "Move down" },
  "venue.scene.place": { ar: "{scene}: {place} من {total}", en: "{scene}: {place} of {total}" },
  "venue.scene.missing": { ar: "مشاهد لا تظهر الآن", en: "Scenes that can't show now" },
  "venue.scene.joinOff": { ar: "رمز QR والرابط متوقفان", en: "QR code and link are off" },
  // Where a device is paired: with its QR in the app's staff mode, or with its letters on the team's Devices page.
  // A path that needs a second line goes on after an arrow, and its last step stays whole.
  "venue.pairApp": {
    ar: "Questify\u00A0← الأدوات\u00A0← ربط\u00A0جهاز",
    en: "Questify\u00A0→ Tools\u00A0→ Pair\u00A0a\u00A0device",
  },
  "venue.pairPath": { ar: "لوحة التحكم\u00A0← الأجهزة", en: "Dashboard\u00A0→ Devices" },
  "venue.wrongCode": { ar: "رمز غير صحيح", en: "Wrong code" },
  "venue.cameraBlocked": { ar: "الكاميرا محظورة", en: "Camera blocked" },
  "venue.cameraPath": {
    ar: "إعدادات المتصفح\u00A0← الكاميرا\u00A0← السماح",
    en: "Browser settings\u00A0→ Camera\u00A0→ Allow",
  },
} as const;
