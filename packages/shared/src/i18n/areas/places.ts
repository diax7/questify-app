/**
 * Words of where and when things are in an event, as a player sees them: the map, the agenda, the event's own page, the
 * organizer's page and a sponsor's page. Every key starts with `places.` and has both languages (`areas.test.ts`).
 */
export const PLACES_WORDS = {
  "places.closer": { ar: "تقريب", en: "Zoom in" },
  "places.wider": { ar: "تبعيد", en: "Zoom out" },
  "places.places": { ar: "الأماكن", en: "Places" },
  "places.services": { ar: "الخدمات", en: "Services" },
  // Several pins that lie on the same spot of the map: the title of the list that opens.
  "places.sameSpot": { ar: "في هذا الموضع: {count}", en: "At this spot: {count}" },
  "places.lastScan": { ar: "آخر مسح: {time}", en: "Last scan: {time}" },
  "places.more": { ar: "عرض المزيد", en: "Show more" },
  "places.today": { ar: "اليوم", en: "Today" },
  "places.days": { ar: "الأيام", en: "Days" },
  "places.now": { ar: "الآن {time}", en: "Now {time}" },
  "places.over": { ar: "انتهت الجلسات", en: "All sessions are over" },
  // On the card of a session, which says itself what one registers for.
  "places.register": { ar: "سجّل", en: "Register" },
  // In the place of that button: a seat of one's own, and a session where nobody needs one.
  "places.registered": { ar: "مسجّل", en: "Registered" },
  "places.forAll": { ar: "للجميع", en: "Open to all" },
  "places.newTime": { ar: "موعد جديد", en: "New time" },
  "places.newPlace": { ar: "مكان جديد", en: "New place" },
  "places.sponsorGone": { ar: "لم يعد هذا الراعي هنا", en: "This sponsor isn't here anymore" },
} as const;
