/**
 * Words of an organizer's office pages: rewards, prizes, joining, invitations, reports, history, team and account.
 * Every key starts with `office.` and has both languages (`areas.test.ts`).
 */
export const OFFICE_WORDS = {
  // The rewards shop: a reward, its stock, the prize desk and the shop's settings.
  /** The line under the shop's name: when it closes, or since when it is closed. */
  "office.shopCloses": { ar: "إغلاق المتجر: {date}", en: "Shop closes {date}" },
  "office.shopClosed": { ar: "أُغلق المتجر: {date}", en: "Shop closed {date}" },
  "office.newReward": { ar: "جائزة جديدة", en: "New reward" },
  "office.rewardAdded": { ar: "أُضيفت الجائزة", en: "Reward added" },
  "office.rewardRemoved": { ar: "أُزيلت الجائزة", en: "Reward removed" },
  "office.removeReward": { ar: "إزالة الجائزة؟", en: "Remove this reward?" },
  "office.kind.item": { ar: "جائزة عينية", en: "Item" },
  "office.kind.experience": { ar: "تجربة", en: "Experience" },
  "office.kind.digital": { ar: "جائزة رقمية", en: "Digital" },
  "office.kindInfo": {
    ar: "تُستلم الجائزة العينية من مكتب الجوائز، وتأكيد التجربة على {operatorOne}، ويظهر رمز الجائزة الرقمية فور الاستبدال.",
    en: "Items wait at the prize desk. The {operatorOne} confirms an experience. A digital reward shows its code at once.",
  },
  /** Under a field that takes a whole number: the smallest and the largest. */
  "office.between": { ar: "أدخل رقمًا من {min} إلى {max}", en: "Enter {min} to {max}" },
  /** Under a date field that holds no date somebody can mean: the year 26. */
  "office.notATime": { ar: "أدخل تاريخًا ووقتًا صحيحين", en: "Enter a valid date and time" },
  "office.perPlayer": { ar: "الحد لكل {playerOne}", en: "Limit per {playerOne}" },
  "office.noLimit": { ar: "بلا حد", en: "No limit" },
  "office.labels": { ar: "علامات", en: "Labels" },
  /** The two parts of the shelf: what is taken or soon will be, then everything else. */
  "office.runningOut": { ar: "توشك على النفاد", en: "Running out" },
  "office.otherRewards": { ar: "بقية الجوائز", en: "Other rewards" },
  /** Where the pieces of a reward are: on the shelf, at the desk for somebody, with somebody. */
  "office.leftCount": { ar: "المتبقي: {count}", en: "{count} left" },
  "office.reservedCount": { ar: "المحجوز: {count}", en: "{count} reserved" },
  "office.collectedCount": { ar: "المُسلّم: {count}", en: "{count} collected" },
  "office.noStock": { ar: "بلا مخزون", en: "No stock" },
  "office.noCodes": { ar: "بلا رموز", en: "No codes" },
  "office.codesFile": { ar: "ملف نص أو CSV", en: "Text or CSV file" },
  /** On a row whose thing has no value yet: the prize desk's place. */
  "office.notSet": { ar: "غير محدد", en: "Not set" },
  "office.deskPlaceMissing": { ar: "اكتب مكان المكتب", en: "Write the desk's place" },
  "office.deskAlways": { ar: "مفتوح طوال الوقت", en: "Always open" },
  "office.deskOver": { ar: "انتهت ساعات العمل", en: "Hours are over" },
  "office.deskOpenUntil": { ar: "مفتوح حتى {time}", en: "Open until {time}" },
  "office.deskOpensAt": { ar: "يفتح {time}", en: "Opens {time}" },
  "office.deskClosesFirst": { ar: "يُغلق قبل المتجر", en: "Closes before the shop" },
  "office.deskAppFirst": { ar: "يبدأ من التطبيق", en: "The {playerOne} starts in the app" },
  "office.deskDeskFirst": { ar: "يبدأ من المكتب", en: "The desk starts" },
  "office.window": { ar: "الفترة {n}", en: "Window {n}" },
  "office.pickupTime": { ar: "مهلة الاستلام", en: "Pickup time" },
  "office.pickupInfo": {
    ar: "مدة حفظ الجائزة المحجوزة في المكتب. بعدها يعود ثمنها إلى الرصيد.",
    en: "How long a reserved reward waits at the desk. After that its price goes back to the balance.",
  },
  "office.openAfter": { ar: "أيام بقاء المتجر بعد الفعالية", en: "Days open after the event" },

  // The event on paper: one sheet for a sponsor, and the tables behind it.
  "office.withTables": { ar: "مع الجداول", en: "With tables" },
  "office.tables": { ar: "الجداول", en: "Tables" },
  "office.paperLanguage": { ar: "لغة التقرير", en: "Report language" },
  /** Beside the event's days while it still runs: the moment its numbers go up to. */
  "office.through": { ar: "حتى {moment}", en: "Through {moment}" },
  /** Of everybody who joined, how many finished something. */
  "office.tookPart": { ar: "شاركوا", en: "Took part" },
  "office.prizesCollected": { ar: "الجوائز المُسلّمة", en: "Prizes collected" },
  "office.hourByHour": {
    ar: "ما أُنجز من {questMany} ساعة بساعة",
    en: "{questCap} done, hour by hour",
  },
  "office.dayByDay": {
    ar: "ما أُنجز من {questMany} يومًا بيوم",
    en: "{questCap} done, day by day",
  },
  "office.mostDone": { ar: "الأكثر إنجازًا", en: "Most completed" },
  "office.leastDone": { ar: "الأقل إنجازًا", en: "Least completed" },
  "office.thanks": { ar: "شكرًا لرعاتنا", en: "With thanks to our sponsors" },
  /** Under a sponsor's logo: what came of the things it is linked to. */
  "office.completions": { ar: "الإنجازات: {count}", en: "{count} completions" },
  "office.recipients": { ar: "المستلمون: {count}", en: "{count} recipients" },
  /** The heads of the tables' columns. */
  "office.collected": { ar: "المُسلّم", en: "Collected" },
  "office.reserved": { ar: "المحجوز", en: "Reserved" },
  "office.left": { ar: "المتبقي", en: "Left" },
  /** After the last row that fits. */
  "office.andMore": { ar: "غيرها: {count}", en: "{count} more" },

  // Analytics: the event in four numbers, its two lines and how long one step of them is, and where a route loses people.
  "office.totals": { ar: "إجمالي الفعالية", en: "Event totals" },
  "office.hourly": { ar: "ساعة بساعة", en: "hour by hour" },
  "office.daily": { ar: "يومًا بيوم", en: "day by day" },
  "office.weekly": { ar: "أسبوعًا بأسبوع", en: "week by week" },
  "office.daysPlayed": { ar: "أيام اللعب", en: "Days they played" },
  "office.oneDay": { ar: "يوم واحد", en: "One day" },
  "office.moreDays": { ar: "يومان أو أكثر", en: "Two days or more" },
  /** Of everybody who rated it. */
  "office.liked": { ar: "الإعجاب: {count} من {all}", en: "{count} of {all} liked it" },
  /** Between two steps of a route: of those who had come this far. */
  "office.stopped": { ar: "توقف {count} من {all}", en: "{count} of {all} stopped" },

  // Winners and results: the places, what is left to do once the event is over, and what the reveal does.
  "office.placesNow": { ar: "المراكز الآن", en: "Places right now" },
  /** The three steps after an event, each in a third of a phone: to do, and done. */
  "office.step.confirm": { ar: "التأكيد", en: "Confirm" },
  "office.step.confirmed": { ar: "أُكّدت", en: "Confirmed" },
  "office.step.reveal": { ar: "الإعلان", en: "Reveal" },
  "office.step.revealed": { ar: "أُعلنت", en: "Revealed" },
  "office.step.handOver": { ar: "التسليم", en: "Handover" },
  /** Under the large number of prizes nobody has collected yet. */
  "office.waiting": { ar: "بانتظار الاستلام", en: "Waiting" },
  "office.doneOf": { ar: "{done} من {all}", en: "{done} of {all}" },
  "office.collectBy": { ar: "الاستلام حتى {date}", en: "Collect by {date}" },
  /** Under the steps while none of them can begin. */
  "office.eventEnds": { ar: "تنتهي {date}", en: "Event ends {date}" },
  "office.openDesk": { ar: "فتح مكتب الجوائز · {count}", en: "Open prize desk · {count}" },
  /** Beside equal points. */
  "office.tie": { ar: "تعادل", en: "Tie" },
  /** How many pieces of a prize to have ready, and what became of them. */
  "office.needed": { ar: "المطلوب: {count}", en: "Needed: {count}" },
  "office.waitingCount": { ar: "بانتظار الاستلام: {count}", en: "{count} waiting" },
  /** Why the results cannot be confirmed for a moment. */
  "office.lastAnswers": {
    ar: "تُحتسب الآن آخر الإجابات. حاول بعد نصف دقيقة.",
    en: "The last answers are still being counted. Try again in half a minute.",
  },
  "office.whatHappens": { ar: "ماذا سيحدث", en: "What happens" },
  "office.everyPlace": {
    ar: "مركز كل {playerOne} على شاشته",
    en: "Every {playerOne} sees their place",
  },
  "office.toWinners": { ar: "رسائل إلى الفائزين: {count}", en: "Messages to winners: {count}" },
  "office.prizeAndDate": {
    ar: "الجائزة وآخر موعد للاستلام",
    en: "Their prize and the last day to collect it",
  },
  "office.lastToFirst": { ar: "من المركز الأخير إلى الأول", en: "From the last place to the first" },
  "office.rightAway": { ar: "فورًا", en: "Right away" },

  // Rank prizes, quest items and the event's own rules.
  "office.newPrize": { ar: "جائزة ترتيب جديدة", en: "New rank prize" },
  "office.prizeAdded": { ar: "أُضيفت الجائزة", en: "Prize added" },
  "office.prizeRemoved": { ar: "أُزيلت الجائزة", en: "Prize removed" },
  "office.ranksWrong": {
    ar: "أدخل مركزين من 1 إلى {max}، الأصغر أولًا",
    en: "Enter two ranks from 1 to {max}, the smaller first",
  },
  "office.ranksTaken": { ar: "لهذا المركز جائزة أخرى", en: "One of these ranks has another prize" },
  "office.newItem": { ar: "هدية جديدة", en: "New item" },
  "office.itemAdded": { ar: "أُضيفت الهدية", en: "Item added" },
  "office.itemRemoved": { ar: "أُزيلت الهدية", en: "Item removed" },
  "office.givenBy": { ar: "تُمنح عند", en: "Given by" },
  "office.stillGivenBy": { ar: "ما زالت تُمنح عند: {names}", en: "Still given by: {names}" },
  "office.itemRemoveBody": {
    ar: "تبقى الهدايا المحجوزة كما هي.",
    en: "Items already reserved stay reserved.",
  },
  "office.ownRules": { ar: "قواعدك", en: "Your own rules" },
  // Souvenirs.
  "office.newSouvenir": { ar: "تذكار جديد", en: "New souvenir" },
  "office.souvenirAdded": { ar: "أُضيف التذكار", en: "Souvenir added" },
  "office.souvenirActive": { ar: "فُعّل التذكار", en: "Souvenir activated" },
  "office.souvenirStopped": { ar: "أُوقف منح التذكار", en: "Souvenir stopped" },
  "office.twoNames": { ar: "اكتب الاسم باللغتين", en: "Write the name in both languages" },
  /** Who gets a souvenir, with the name of the stage they finished. */
  "office.finishersOf": { ar: "من أكمل: {name}", en: "Finishers of {name}" },
  "office.receivedBy": { ar: "حصلوا عليه: {count}", en: "Received by {count}" },
  "office.waitsResults": { ar: "بانتظار النتائج", en: "Awaiting results" },
  /** What the server could not send by itself: the button that tries again, and what it has done. */
  "office.sendWaiting": { ar: "إرسال المنتظرة: {count}", en: "Send {count} waiting" },
  "office.sent": { ar: "أُرسلت: {count}", en: "Sent: {count}" },
  "office.deleteDraft": { ar: "حذف المسودة؟", en: "Delete this draft?" },
  "office.nobodyYet": { ar: "لم يحصل عليه أحد بعد.", en: "Nobody has received it yet." },
  "office.draftDeleted": { ar: "حُذفت المسودة", en: "Draft deleted" },

  // Joining: the invitation, who may join, the questions, the guest list and who sees what.
  "office.invitation": { ar: "لوحة الانضمام", en: "Join poster" },
  "office.posterLanguage": { ar: "لغة اللوحة", en: "Poster language" },
  "office.poster": { ar: "لوحة للطباعة", en: "Print poster" },
  "office.downloadQr": { ar: "تنزيل رمز QR", en: "Download QR" },
  /** On the invitation of an event Questify has not activated: its link and code lead nowhere yet. */
  "office.opensLater": { ar: "تُفتح بعد التفعيل", en: "Opens after activation" },
  "office.anyEmail": { ar: "أي بريد", en: "Any email" },
  "office.noBonus": { ar: "بلا مكافأة", en: "No bonus" },
  "office.fixed": { ar: "مثبَّتة", en: "Fixed" },
  "office.notDomain": { ar: "ليس نطاقًا: {name}", en: "Not a domain: {name}" },
  "office.mostDomains": { ar: "النطاقات: {max} على الأكثر", en: "{max} domains at most" },
  "office.questions": { ar: "أسئلة الانضمام", en: "Questions when joining" },
  "office.noQuestions": { ar: "بلا أسئلة", en: "No questions" },
  "office.addQuestion": { ar: "إضافة سؤال", en: "Add a question" },
  "office.newQuestion": { ar: "سؤال جديد", en: "New question" },
  "office.question": { ar: "السؤال", en: "Question" },
  "office.ownQuestion": { ar: "سؤال من عندك", en: "Your own question" },
  "office.optional": { ar: "اختياري", en: "Optional" },
  "office.choices": { ar: "الخيارات: {count}", en: "Choices: {count}" },
  "office.writeQuestion": { ar: "اكتب السؤال", en: "Write the question" },
  "office.writeChoice": { ar: "اكتب هذا الخيار", en: "Write this choice" },
  /** The same words as a choice above it. */
  "office.otherChoice": { ar: "اكتب خيارًا مختلفًا", en: "Write a different choice" },
  "office.questionAdded": { ar: "أُضيف السؤال", en: "Question added" },
  "office.questionRemoved": { ar: "حُذف السؤال", en: "Question removed" },
  "office.removeQuestion": { ar: "حذف السؤال؟", en: "Remove this question?" },
  "office.answersGo": { ar: "تُحذف إجاباته أيضًا.", en: "Its answers are deleted too." },
  "office.answersAndNamesGo": {
    ar: "تُحذف إجاباته أيضًا، وتظهر الأسماء باسم المستخدم.",
    en: "Its answers are deleted too, and names show as usernames.",
  },
  "office.mostQuestions": { ar: "الأسئلة: {max} على الأكثر", en: "{max} questions at most" },
  /** Beside the choice of a full name in an event that does not ask for it yet. */
  "office.addsQuestion": { ar: "يُضاف سؤال: {name}", en: "Adds a question: {name}" },
  /** Under the lines of the guest list that were left in the box. */
  "office.notAdded": {
    ar: "لم تُضف: {count}. اكتب في كل سطر رقم جوال سعوديًا أو بريدًا.",
    en: "Not added: {count}. Write a Saudi mobile number or an email in each line.",
  },
  "office.writeGuests": {
    ar: "اكتب رقم جوال سعوديًا أو بريدًا",
    en: "Write a Saudi mobile number or an email",
  },
  "office.guestRemoved": { ar: "أُزيل المدعو", en: "Guest removed" },
  /** Once only people on the guest list come in: how many those are. */
  "office.onlyGuests": {
    ar: "الانضمام لمن في قائمة المدعوين فقط: {count}",
    en: "Only people on the guest list can join: {count}",
  },
  "office.everyoneSees": { ar: "الجميع يرى كل شيء", en: "Everyone sees everything" },
  "office.keepForGroup": { ar: "تخصيص لمجموعة", en: "Keep for a group" },
  "office.chooseGroup": { ar: "اختر مجموعة واحدة على الأقل", en: "Choose at least one group" },
  /** Neither a question with choices nor a tag on the guest list: nobody to keep anything for. */
  "office.noGroups": { ar: "لا مجموعات بعد", en: "No groups yet" },
  "office.forEveryone": { ar: "إتاحة للجميع", en: "Show to everyone" },
  "office.rewardOr": { ar: "جائزة أو {categoryOne}", en: "A reward or {categoryOne}" },

  // Questify invitations: a request, what was decided and what came of it.
  "office.notOpenYet": { ar: "غير متاحة بعد", en: "Not open yet" },
  "office.price": { ar: "السعر", en: "Price" },
  /** Beside "Price" in a request: a person at Questify agrees it with the owner before anything goes out. */
  "office.priceFirst": { ar: "يُتفق عليه معك أولًا", en: "Agreed with you first" },
  "office.outcome": { ar: "النتيجة", en: "Results" },
  "office.request": { ar: "الطلب", en: "Request" },
  "office.decision": { ar: "قرار Questify", en: "Questify's decision" },
  "office.approvedCount": { ar: "العدد المعتمد", en: "Approved number" },
  "office.fromQuestify": { ar: "ملاحظة من Questify", en: "Note from Questify" },
  "office.invitedCount": { ar: "الدعوات: {count}", en: "Invitations: {count}" },
  "office.joinedCount": { ar: "انضموا: {count}", en: "Joined: {count}" },
  "office.withdraw": { ar: "سحب الطلب؟", en: "Withdraw this request?" },
  "office.askAgain": { ar: "يمكنك تقديم طلب جديد لاحقًا.", en: "You can ask again later." },
  "office.withdrawn": { ar: "سُحب الطلب", en: "Request withdrawn" },

  // History: changes that were prepared for the event and wait for a yes.
  "office.prepared": { ar: "تغييرات مُعدّة", en: "Prepared changes" },
  /** In place of a value too long for a line: a picture, the questions of a quiz. */
  "office.included": { ar: "مُدرج", en: "Included" },
  // Every kind of change to the event in words of its own, by the name it is recorded under; what it was about stands below.
  /** How often one person did the same to the same thing within a minute. */
  "office.times": { ar: "المرات: {count}", en: "{count} times" },
  "office.log.category.create": { ar: "إضافة {categoryOne}", en: "{categoryOneCap} added" },
  "office.log.category.update": { ar: "تعديل {categoryOne}", en: "{categoryOneCap} edited" },
  "office.log.category.delete": { ar: "حذف {categoryOne}", en: "{categoryOneCap} deleted" },
  "office.log.category.reorder": {
    ar: "إعادة ترتيب {categoryMany}",
    en: "{categoryCap} reordered",
  },
  "office.log.quest.update": { ar: "تعديل {questOne}", en: "{questOneCap} edited" },
  "office.log.quest.reorder": { ar: "إعادة ترتيب {questMany}", en: "{questCap} reordered" },
  "office.log.reward.create": { ar: "أُضيفت جائزة", en: "Reward added" },
  "office.log.reward.update": { ar: "عُدّلت جائزة", en: "Reward edited" },
  "office.log.reward.remove": { ar: "أُزيلت جائزة", en: "Reward removed" },
  "office.log.reward.codes.add": { ar: "أُضيفت رموز إلى جائزة", en: "Codes added to a reward" },
  "office.log.rank_prize.create": { ar: "أُضيفت جائزة ترتيب", en: "Rank prize added" },
  "office.log.rank_prize.update": { ar: "عُدّلت جائزة ترتيب", en: "Rank prize edited" },
  "office.log.rank_prize.remove": { ar: "أُزيلت جائزة ترتيب", en: "Rank prize removed" },
  "office.log.map.create": { ar: "أُضيفت خريطة", en: "Map added" },
  "office.log.map.save": { ar: "عُدّلت خريطة", en: "Map edited" },
  "office.log.map.order": { ar: "أُعيد ترتيب الخرائط", en: "Maps reordered" },
  "office.log.map.pin_create": { ar: "أُضيف دبوس إلى خريطة", en: "Pin added to a map" },
  "office.log.map.pin_save": { ar: "عُدّل دبوس على خريطة", en: "Pin edited on a map" },
  "office.log.map.pin_delete": { ar: "حُذف دبوس من خريطة", en: "Pin deleted from a map" },
  "office.log.session.create": { ar: "أُضيفت جلسة", en: "Session added" },
  "office.log.session.save": { ar: "عُدّلت جلسة", en: "Session edited" },
  "office.log.session.import": { ar: "استُوردت جلسات", en: "Sessions imported" },
  "office.log.session.delete": { ar: "حُذفت جلسة", en: "Session deleted" },
  "office.log.session.registration": {
    ar: "عُدّل التسجيل في جلسة",
    en: "Session registration changed",
  },
  "office.log.sponsor.create": { ar: "أُضيف راعٍ", en: "Sponsor added" },
  "office.log.sponsor.save": { ar: "عُدّل راعٍ", en: "Sponsor edited" },
  "office.log.sponsor.delete": { ar: "حُذف راعٍ", en: "Sponsor deleted" },
  "office.log.sponsor.tag": { ar: "عُدّلت الرعاية", en: "Sponsorship changed" },
  "office.log.announcement.send": { ar: "أُرسل إعلان", en: "Announcement sent" },
  "office.log.announcement.schedule": { ar: "جُدول إعلان", en: "Announcement scheduled" },
  "office.log.boost.create": { ar: "أُضيفت نقاط مضاعفة", en: "Double points added" },
  "office.log.boost.update": { ar: "عُدّلت نقاط مضاعفة", en: "Double points edited" },
  "office.log.boost.delete": { ar: "حُذفت نقاط مضاعفة", en: "Double points deleted" },
  "office.log.community.goal_create": { ar: "أُضيف هدف جماعي", en: "Community goal added" },
  "office.log.community.goal_update": { ar: "عُدّل هدف جماعي", en: "Community goal edited" },
  "office.log.community.goal_delete": { ar: "حُذف هدف جماعي", en: "Community goal deleted" },
  "office.log.souvenir.create": { ar: "أُضيف تذكار", en: "Souvenir added" },
  "office.log.souvenir.update": { ar: "عُدّل تذكار", en: "Souvenir edited" },
  "office.log.souvenir.activate": { ar: "فُعّل تذكار", en: "Souvenir activated" },
  "office.log.souvenir.stop": { ar: "أُوقف منح تذكار", en: "Souvenir stopped" },
  "office.log.souvenir.delete": { ar: "حُذف تذكار", en: "Souvenir deleted" },

  // Team: who works on the organizer's events, and who was asked to.
  "office.eventsCount": { ar: "الفعاليات: {count}", en: "Events: {count}" },
  /** Beside somebody who was asked by email and has not said yes yet, and the day that ends. */
  "office.invited": { ar: "بانتظار القبول", en: "Invited" },
  "office.expires": { ar: "تنتهي: {date}", en: "Expires: {date}" },
  /** The same column for everybody who is on it already. */
  "office.onTeam": { ar: "في الفريق", en: "On the team" },
  "office.makeOwner": { ar: "نقل الملكية", en: "Make owner" },
  "office.memberRemoved": { ar: "أُزيل من الفريق", en: "Removed from the team" },
  /** Beside the email alerts while Questify does not send them. */
  "office.notSentYet": { ar: "لا تُرسل بعد", en: "Not sent yet" },

  // The account of somebody on a team: signing up, signing in, and the devices signed in to it.
  "office.passwordAgain": { ar: "أعد كتابة كلمة المرور", en: "Type the password again" },
  "office.checkEmail": { ar: "تحقق من بريدك", en: "Check your email" },
  "office.passwordSaved": { ar: "حُفظت كلمة المرور الجديدة", en: "Your new password is saved" },
  "office.writePassword": {
    ar: "اكتب كلمة المرور الحالية",
    en: "Enter your current password",
  },
  "office.signedIn": { ar: "تسجيل الدخول: {date}", en: "Signed in: {date}" },
  /** Before all other devices are signed out at once. */
  "office.needNewCode": {
    ar: "يحتاج كل جهاز منها إلى رمز جديد للدخول.",
    en: "Each of them needs a new code to sign in.",
  },
} as const;
