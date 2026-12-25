/** Words of running a live event: reviews, desk, help, announcements, people and insights. Every key starts with `liveOps.` and has both languages (`areas.test.ts`). */
export const LIVE_OPS_WORDS = {
  "liveOps.bulkWho": { ar: "لمن؟", en: "Who gets it?" },
  /** The page with every gift and every removal; its button is "Give points". */
  "liveOps.given": { ar: "النقاط الممنوحة", en: "Points given" },
  "liveOps.giveTo": { ar: "منح {name} نقاطًا", en: "Give {name} points" },
  /** Under a field that takes a whole number: the smallest and the largest. */
  "liveOps.numberWrong": { ar: "أدخل رقمًا من 1 إلى {max}", en: "Enter 1 to {max}" },
  /** A change was sent and no answer came: it may have gone through, and sending it again is the same request. */
  "liveOps.noAnswer": {
    ar: "لم يصل رد. تحقق من اتصالك وحاول مرة أخرى، فلن يتكرر شيء.",
    en: "No answer came. Check your connection and try again: nothing is done twice.",
  },
  /** The limit of an editor's gift to many, which does not count towards the day. */
  "liveOps.capEach": { ar: "الحد: {each} للمنح الواحد.", en: "Limit: {each} per award." },

  // A help request: its answer, closing it as solved, and passing it on.
  "liveOps.reply": { ar: "رد", en: "Reply" },
  "liveOps.replyLabel": { ar: "الرد", en: "Reply" },
  "liveOps.replyInfo": {
    ar: "يظهر باسم فريق الفعالية.",
    en: "The {playerOne} sees it from the event team.",
  },
  "liveOps.replyMissing": { ar: "اكتب الرد", en: "Write a reply" },
  "liveOps.replySent": { ar: "أُرسل الرد", en: "Reply sent" },
  "liveOps.solved": { ar: "تحديد كمحلول", en: "Mark solved" },
  "liveOps.solvedTitle": { ar: "إغلاق الطلب دون رد؟", en: "Close without a reply?" },
  "liveOps.solvedBody": {
    ar: "يُغلق الطلب ويظهر لصاحبه أنه حُلّ.",
    en: "The request closes and shows as solved.",
  },
  "liveOps.solvedGo": { ar: "إغلاق الطلب", en: "Close the request" },
  "liveOps.requestClosed": { ar: "أُغلق الطلب", en: "Request closed" },
  "liveOps.askQuestify": { ar: "إحالة إلى Questify", en: "Ask Questify" },
  "liveOps.askTried": { ar: "ماذا جرّبت؟", en: "What did you try?" },
  "liveOps.askInfo": {
    ar: "يقرؤه فريق Questify، ولا يراه صاحب الطلب.",
    en: "Questify reads this. The {playerOne} doesn't.",
  },
  "liveOps.askMissing": { ar: "اكتب ما جرّبته", en: "Write what you tried" },
  "liveOps.asked": { ar: "أُحيل إلى Questify", en: "Sent to Questify" },
  "liveOps.openPerson": { ar: "فتح صفحة {name}", en: "Open {name}" },
  "liveOps.openCase": { ar: "فتح الحالة", en: "Open the case" },
  /** A row's button for a screen reader: what it does, and to whom. */
  "liveOps.rowAction": { ar: "{action}: {name}", en: "{action}: {name}" },

  // Reviewing what was sent: a look at it, the decision, and why.
  "liveOps.review": { ar: "مراجعة", en: "Review" },
  "liveOps.approved": { ar: "قُبلت الإجابة", en: "Approved" },
  "liveOps.rejected": { ar: "رُفضت الإجابة", en: "Rejected" },
  "liveOps.removed": { ar: "أُزيلت الإجابة", en: "Removed" },
  "liveOps.photo": { ar: "صورة", en: "Photo" },
  /** Whoever sent the photo allows it on the big screen; the team has not decided anything yet. */
  "liveOps.mayShow": { ar: "موافق على العرض", en: "May be shown" },
  "liveOps.reason": { ar: "السبب", en: "Reason" },
  "liveOps.reasonInfo": { ar: "يراه صاحب الإجابة.", en: "The {playerOne} sees it." },
  "liveOps.reasonMissing": { ar: "اكتب السبب", en: "Write the reason" },
  "liveOps.rejectTitle": { ar: "رفض الإجابة؟", en: "Reject this submission?" },
  "liveOps.removeTitle": { ar: "إزالة الإجابة؟", en: "Remove this submission?" },
  "liveOps.removeBody": {
    ar: "تُخصم نقاطها أيضًا: {points}.",
    en: "Its points go too: {points}.",
  },
  "liveOps.removeGo": { ar: "إزالة", en: "Remove" },
  "liveOps.markRead": { ar: "اعتبارها مقروءة", en: "Mark as read" },
  "liveOps.markedRead": { ar: "عُدّت مقروءة", en: "Marked as read" },

  // A flagged case: what was seen, what the desk holds, and what the team does about it.
  "liveOps.holdPrizes": {
    ar: "تعليق جوائز أصحاب النشاط المريب",
    en: "Hold prizes of flagged {playerMany}",
  },
  "liveOps.holdOne": { ar: "عددهم الآن: {count}", en: "{count} {playerOne} now" },
  "liveOps.holdMany": { ar: "عددهم الآن: {count}", en: "{count} {playerMany} now" },
  "liveOps.holdOffTitle": { ar: "إيقاف تعليق الجوائز؟", en: "Stop holding prizes?" },
  "liveOps.holdOffBody": {
    ar: "يستلم أصحاب النشاط المريب جوائزهم فورًا. عددهم الآن: {count}",
    en: "Flagged {playerMany} can collect their prizes at once. Flagged now: {count}",
  },
  "liveOps.holdOff": { ar: "إيقاف التعليق", en: "Stop holding" },
  "liveOps.holdInfo": {
    ar: "لا يستلم صاحب حالة مفتوحة جوائزه حتى تُغلق.",
    en: "Nobody with an open case collects prizes until it closes.",
  },
  "liveOps.heldPrizes": { ar: "جوائز معلّقة", en: "Prizes on hold" },
  "liveOps.until": { ar: "حتى {time}", en: "Until {time}" },
  "liveOps.lastScan": { ar: "آخر مسح: {time}", en: "Last scan: {time}" },
  "liveOps.scannedBy": { ar: "مسحه {name}", en: "Scanned by {name}" },
  "liveOps.reported": { ar: "البلاغ عن: {name}", en: "Reported: {name}" },
  "liveOps.closeCase": { ar: "إغلاق الحالة", en: "Close the case" },
  "liveOps.caseClosed": { ar: "أُغلقت الحالة", en: "Case closed" },

  // Letting somebody in who asked to join.
  "liveOps.accepted": { ar: "قُبل الطلب", en: "Accepted" },
  "liveOps.declined": { ar: "رُفض الطلب", en: "Declined" },

  /** At the end of a heading in the Inbox: since when the one that has waited longest does. */
  "liveOps.oldest": { ar: "الأقدم: {time}", en: "Oldest: {time}" },

  // The people of the event.
  "liveOps.joinedAt": { ar: "الانضمام: {time}", en: "Joined {time}" },
  "liveOps.askedAt": { ar: "طلب الانضمام: {time}", en: "Asked {time}" },
  "liveOps.phoneMissing": { ar: "أدخل رقم الجوال", en: "Enter a mobile number" },
  "liveOps.domainMissing": { ar: "أدخل نطاق البريد", en: "Enter an email domain" },

  // Giving points by hand.
  "liveOps.onePerson": { ar: "شخص واحد", en: "One {playerOne}" },
  "liveOps.choose": { ar: "اختر", en: "Choose" },
  "liveOps.chooseOne": { ar: "اختر من القائمة", en: "Choose one" },
  "liveOps.choosePerson": { ar: "اختر من يحصل عليها", en: "Choose who gets it" },
  "liveOps.linesMissing": {
    ar: "اكتب اسمًا أو رقمًا واحدًا على الأقل",
    en: "Write at least one name or number",
  },
  "liveOps.oneGets": {
    ar: "يحصل شخص واحد على {points}. السبب: {reason}",
    en: "One {playerOne} gets {points}. Reason: {reason}",
  },

  // Double points for one category.
  "liveOps.boostWhen": { ar: "موعد البدء", en: "When to start" },
  "liveOps.boostMinutes": { ar: "المدة بالدقائق", en: "Minutes" },
  "liveOps.boostStartWrong": {
    ar: "اختر وقتًا من الآن حتى نهاية الفعالية",
    en: "Choose a time from now until the event ends",
  },
  "liveOps.stopBoostTitle": { ar: "إيقاف النقاط المضاعفة؟", en: "Stop double points?" },
  "liveOps.deleteBoostTitle": { ar: "حذف المضاعفة؟", en: "Delete this boost?" },
  "liveOps.doubled": { ar: "مرات المضاعفة: {count}", en: "Doubled: {count}" },

  // Operators: the codes and invites that make somebody one, and what is written to them.
  "liveOps.showCode": { ar: "عرض الرمز", en: "Show code" },
  "liveOps.codes": { ar: "الرموز: {count}", en: "Codes: {count}" },
  "liveOps.pastCodes": { ar: "رموز سابقة", en: "Past codes" },
  "liveOps.permissions": { ar: "الصلاحيات: {count}", en: "Permissions: {count}" },
  "liveOps.nameMissing": { ar: "اكتب الاسم", en: "Enter a name" },
  "liveOps.emailWrong": { ar: "أدخل بريدًا إلكترونيًا صحيحًا", en: "Enter a valid email" },
  "liveOps.cancelCodeTitle": { ar: "إلغاء الرمز «{name}»؟", en: "Cancel the code “{name}”?" },
  "liveOps.cancelCodeBody": { ar: "يتوقف عن العمل فورًا.", en: "It stops working at once." },
  "liveOps.codeCancelled": { ar: "أُلغي الرمز", en: "Code cancelled" },
  "liveOps.cancelInvite": { ar: "إلغاء الدعوة", en: "Cancel invite" },
  "liveOps.cancelInviteTitle": { ar: "إلغاء دعوة {name}؟", en: "Cancel the invite to {name}?" },
  "liveOps.cancelInviteBody": {
    ar: "يتوقف رابطها عن العمل فورًا.",
    en: "Its link stops working at once.",
  },
  "liveOps.inviteCancelled": { ar: "أُلغيت الدعوة", en: "Invite cancelled" },
  "liveOps.personRemoved": { ar: "أُزيل {name}", en: "{name} removed" },
  "liveOps.messagesSent": {
    ar: "الرسائل إلى كل {operatorOne}",
    en: "{operatorOneCap} messages",
  },
  /** What an operator did, and for whom: "Handed over: Coffee → @noura". */
  "liveOps.didFor": { ar: "{facts} ← {name}", en: "{facts} → {name}" },
  "liveOps.did.scan": { ar: "مسح", en: "Scanned" },
  "liveOps.did.checkIn": { ar: "تسجيل حضور", en: "Checked in" },
  "liveOps.did.award": { ar: "منح نقاط", en: "Gave points" },
  "liveOps.did.handOver": { ar: "تسليم جائزة", en: "Handed over" },
  "liveOps.did.cancel": { ar: "إلغاء حجز", en: "Cancelled" },
  "liveOps.did.review": { ar: "مراجعة إجابة", en: "Reviewed" },
  "liveOps.did.answer": { ar: "رد على طلب", en: "Replied" },
  /** Under a message that is still being written: how many it will go to. */
  "liveOps.willReach": { ar: "ستصل إلى: {count}", en: "Will reach: {count}" },
  "liveOps.copyFailed": { ar: "تعذّر النسخ", en: "Couldn't copy" },

  // Stations, kiosks and big screens.
  "liveOps.devicePages": { ar: "صفحات الأجهزة", en: "Device pages" },
  "liveOps.paired": { ar: "المرتبطة", en: "Paired" },
  /** Every device that was paired is unpaired by now. */
  "liveOps.nonePaired": { ar: "لا أجهزة مرتبطة", en: "No paired devices" },
  "liveOps.unpaired": { ar: "أُلغي ربطها", en: "Unpaired" },
  /** A paired screen that has gone quiet while people play. */
  "liveOps.silentSince": { ar: "بلا اتصال منذ {time}", en: "Not seen since {time}" },
  "liveOps.pairingWrong": {
    ar: "أدخل الرمز الظاهر على الشاشة كاملًا",
    en: "Enter the whole code from the screen",
  },

  // The big screen's photo wall, cheers moment and finale.
  "liveOps.addPhotos": { ar: "إضافة صور", en: "Add photos" },
  "liveOps.onWall": { ar: "على الجدار: {count} من {max}", en: "On the wall: {count} of {max}" },
  "liveOps.wallFull": {
    ar: "امتلأ الجدار. أزِل صورة أولًا",
    en: "The wall is full. Remove a photo first",
  },
  "liveOps.photoPlace": { ar: "الصورة {number}", en: "Photo {number}" },
  "liveOps.photoOf": { ar: "صورة من «{quest}»", en: "Photo from “{quest}”" },
  "liveOps.earlier": { ar: "تقديم", en: "Move earlier" },
  "liveOps.later": { ar: "تأخير", en: "Move later" },
  "liveOps.stopCheersTitle": { ar: "إيقاف لحظة التشجيع؟", en: "Stop the cheers moment?" },
  "liveOps.stopCheersBody": {
    ar: "يختفي زر التشجيع من التطبيق فورًا.",
    en: "The cheer button leaves the app at once.",
  },
  "liveOps.setFinale": { ar: "تحديد وقت الختام", en: "Set the finale" },
  "liveOps.noFinale": { ar: "لم يُحدَّد وقت الختام بعد", en: "No finale yet" },
  "liveOps.finaleStarted": { ar: "بدأ", en: "Started" },
  "liveOps.lastPush": { ar: "الهدف الختامي: {goal}", en: "Last push: {goal}" },

  // The control room: what runs right now, and what happens to a quest while people play.
  "liveOps.runningNow": { ar: "جارٍ الآن", en: "Running now" },
  /** Before the number of those who finished a quest, in its row. */
  "liveOps.finishers": { ar: "المنجزون:", en: "Done:" },
  /** Beside "Until 00:57": how long that still is. */
  "liveOps.timeLeft": { ar: "ينتهي بعد {time}", en: "{time} left" },
  "liveOps.livePoll": { ar: "تصويت مباشر", en: "Live poll" },
  /** The clock of a quest in one line: what it is and until when. The whole date stands where the quest is opened. */
  "liveOps.flashDraft": { ar: "بوقت محدود · بانتظار الإطلاق", en: "Flash · not launched" },
  "liveOps.flashFrom": { ar: "بوقت محدود · من {time}", en: "Flash · from {time}" },
  "liveOps.flashUntil": { ar: "بوقت محدود · حتى {time}", en: "Flash · until {time}" },
  "liveOps.flashOver": { ar: "بوقت محدود · انتهت المدة", en: "Flash · ended" },
  "liveOps.pollDraft": { ar: "تصويت · لم يُرسل", en: "Poll · not sent" },
  "liveOps.pollUntil": { ar: "تصويت مباشر · حتى {time}", en: "Live poll · until {time}" },
  "liveOps.pollOver": { ar: "تصويت · مغلق", en: "Poll · closed" },
  "liveOps.launched": { ar: "بدأ الظهور", en: "Launched" },
  "liveOps.flashEnded": { ar: "انتهى الظهور", en: "Ended" },
  "liveOps.pollSent": { ar: "أُرسل التصويت", en: "Poll sent" },
  "liveOps.pollClosed": { ar: "أُغلق التصويت", en: "Poll closed" },
  "liveOps.questPaused": { ar: "أُوقف الإنجاز مؤقتًا", en: "Paused" },
  "liveOps.questResumed": { ar: "استؤنف الإنجاز", en: "Resumed" },
  "liveOps.stepSkipped": { ar: "تُخطّيت الخطوة", en: "Step skipped" },
  "liveOps.stepRestored": { ar: "أُعيدت الخطوة", en: "Step restored" },
  "liveOps.unpublished": { ar: "أُلغي نشره", en: "Unpublished" },
  "liveOps.unpin": { ar: "إزالة التثبيت", en: "Unpin" },
  "liveOps.unpinned": { ar: "أُزيل التثبيت", en: "Unpinned" },
} as const;
