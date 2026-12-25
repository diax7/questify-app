/** Words of an event's programme on the organizer's pages: its agenda, its maps and its sponsors. Every key starts with `program.` and has both languages (`areas.test.ts`). */
export const PROGRAM_WORDS = {
  /* ---------------------------------------------------------------- the agenda */
  "program.agenda.paste": { ar: "لصق قائمة أو استيرادها", en: "Paste or import a list" },
  "program.agenda.rows": { ar: "الصفوف", en: "Rows" },
  "program.agenda.unread": { ar: "صفوف لم تُقرأ: {count}", en: "Rows not read: {count}" },
  "program.agenda.noPlace": { ar: "بلا مكان", en: "No place yet" },
  "program.agenda.otherPlace": { ar: "مكان آخر", en: "Another place" },
  "program.agenda.days": { ar: "الأيام", en: "Days" },
  "program.agenda.at": { ar: "إضافة جلسة: {time}", en: "Add a session at {time}" },
  "program.agenda.atIn": {
    ar: "إضافة جلسة: {time}، {place}",
    en: "Add a session at {time}, {place}",
  },
  "program.agenda.free": { ar: "لا جلسات من {from} إلى {to}", en: "Nothing from {from} to {to}" },
  "program.agenda.show": { ar: "عرض الساعات", en: "Show hours" },
  "program.agenda.hide": { ar: "إخفاء الساعات", en: "Hide hours" },
  "program.agenda.clash": {
    ar: "في المكان والوقت نفسيهما: {title}",
    en: "Same place, same time: {title}",
  },
  "program.agenda.door": { ar: "الحضور عند الباب", en: "At the door" },
  "program.agenda.send": { ar: "إرسال إلى {count}", en: "Send to {count}" },
  "program.agenda.gone": {
    ar: "لن تظهر الجلسة في الجدول بعد الآن.",
    en: "It no longer shows on the agenda.",
  },
  "program.agenda.goneSeats": {
    ar: "عدد من سيفقدون مقاعدهم: {count}.",
    en: "People who lose their seat: {count}.",
  },

  /* ---------------------------------------------------------------- the maps */
  "program.map.unplaced": { ar: "ليست على الخريطة بعد", en: "Not on the map yet" },
  "program.map.put": { ar: "وضع «{name}» على الخريطة", en: "Put {name} on the map" },
  "program.map.more": { ar: "عرض المزيد ({count})", en: "Show {count} more" },
  "program.map.services": { ar: "الخدمات", en: "Services" },
  "program.map.new": { ar: "مكان جديد", en: "New place" },
  "program.map.left": { ar: "نقل لليسار", en: "Move left" },
  "program.map.right": { ar: "نقل لليمين", en: "Move right" },
  "program.map.pin": { ar: "{name}، {kind}", en: "{name}, {kind}" },
  "program.map.where": { ar: "المكان على الخريطة", en: "Place on the map" },
  "program.map.at": {
    ar: "{name}: أفقيًا {x}%، رأسيًا {y}%",
    en: "{name}: across {x}%, down {y}%",
  },

  /* ---------------------------------------------------------------- the sponsors */
  "program.sponsor.presents": { ar: "يرعى", en: "Presents" },
  "program.sponsor.presentsNone": { ar: "لا يرعى شيئًا بعد", en: "Presents nothing yet" },
  "program.sponsor.give": { ar: "إضافة ما يرعاه", en: "Add what they present" },
  "program.sponsor.take": { ar: "إزالة «{name}»", en: "Remove {name}" },
  "program.sponsor.souvenir": { ar: "تذكار", en: "Souvenir" },
  "program.sponsor.place": { ar: "تحديد على الخريطة", en: "Place on the map" },
} as const;
