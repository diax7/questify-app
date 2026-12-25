/** Words of what points buy and where things are: rewards, passes, the map, the programme and event help. Every key starts with `souk.` and has both languages (`areas.test.ts`). */
export const SOUK_WORDS = {
  "souk.placeCount": { ar: "الأماكن: {count}", en: "Places: {count}" },
  "souk.cancelled": { ar: "أُلغي الحجز", en: "Reservation cancelled" },
  "souk.keep": { ar: "إبقاء الحجز", en: "Keep it" },
  "souk.pickedUp": { ar: "استلمتها", en: "Picked up" },
  "souk.confirmed": { ar: "أُكّدت التجربة", en: "Experience confirmed" },
  "souk.ranOut": { ar: "انتهت مهلة الاستلام", en: "Pickup time ran out" },
  "souk.over": { ar: "انتهى الحجز", en: "Reservation ended" },
  "souk.returned": { ar: "عاد إلى رصيدك: {amount}", en: "{amount} back in your balance" },
  "souk.reserve": { ar: "احجز", en: "Reserve" },
  "souk.redeem": { ar: "استبدل", en: "Redeem" },
  "souk.earn": { ar: "اكسب المزيد", en: "Earn more" },
  // On the flag of the prize the player saves for; on another one it says `goal.pin`.
  "souk.goal": { ar: "هدفي", en: "Goal" },
  "souk.after": { ar: "يبقى لك", en: "After" },
  "souk.timeLeft": { ar: "المتبقي: {time}", en: "{time} left" },
  "souk.pickup": { ar: "مهلة الاستلام: {time}", en: "{time} to pick up" },
  "souk.pickupInfo": {
    ar: "إذا انتهت المهلة قبل الاستلام، عاد رصيدك تلقائيًا.",
    en: "If the time runs out, your balance comes back by itself.",
  },
  "souk.codeNow": { ar: "يظهر الرمز فورًا", en: "The code shows right away" },
  "souk.final": { ar: "لا يمكن الإلغاء", en: "Can't be cancelled" },
  "souk.rulePay": {
    ar: "يُخصم السعر من رصيدك عند الحجز",
    en: "Reserving takes the price from your balance",
  },
  "souk.ruleTime": {
    ar: "استلمها خلال {time}، وإلا عاد رصيدك",
    en: "Pick it up within {time}, or your balance comes back",
  },
  "souk.ruleCancel": {
    ar: "يمكنك إلغاء الحجز قبل الاستلام",
    en: "You can cancel before pickup",
  },
  "souk.copyCode": { ar: "نسخ الرمز", en: "Copy code" },
  "souk.copied": { ar: "نُسخ", en: "Copied" },
  // What became of a prize, under its name in the points history.
  "souk.lineReserved": { ar: "حجز", en: "Reserved" },
  "souk.linePickedUp": { ar: "استلام", en: "Picked up" },
  "souk.lineReturned": { ar: "استرداد", en: "Returned" },
} as const;
