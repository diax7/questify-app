/**
 * Words of the Questify console. Every key starts with `hq.` and has both languages (`areas.test.ts`). A count reads
 * "label: number", so an Arabic plural is never wrong.
 */
export const CONSOLE_WORDS = {
  // The name of these pages beside Questify's own.
  "hq.mark": { ar: "الإدارة", en: "Console" },

  // Today, the console's first page.
  "hq.today": { ar: "اليوم", en: "Today" },
  "hq.needs": { ar: "بانتظارك", en: "Needs attention" },
  "hq.live": { ar: "جارية الآن", en: "Live now" },
  "hq.soon": { ar: "تبدأ قريبًا", en: "Starting soon" },
  "hq.system": { ar: "حالة النظام", en: "System" },
  "hq.recent": { ar: "آخر إجراءات المشرفين", en: "Recent admin actions" },
  "hq.clear": { ar: "لا شيء بانتظارك", en: "All clear" },
  "hq.noLive": { ar: "لا فعاليات جارية", en: "No live events" },
  "hq.noSoon": { ar: "لا فعاليات قريبة", en: "No events soon" },
  "hq.oldest": { ar: "الأقدم: {time}", en: "Oldest: {time}" },
  "hq.next": { ar: "الأقرب: {time}", en: "Next: {time}" },
  "hq.since": { ar: "منذ {time}", en: "since {time}" },
  "hq.players": { ar: "{count} من {limit}", en: "{count} of {limit}" },
  "hq.lastHour": { ar: "آخر ساعة", en: "Last hour" },
  "hq.left": { ar: "المتبقي", en: "To do" },
  "hq.queue.activation": { ar: "طلبات تفعيل", en: "Activation requests" },
  "hq.queue.features": { ar: "طلبات إضافات", en: "Add-on requests" },
  "hq.queue.invitations": { ar: "دعوات للمراجعة", en: "Invitations to review" },
  "hq.queue.reports": { ar: "بلاغات", en: "Reports" },
  "hq.queue.flags": { ar: "حالات للمراجعة", en: "Cases to review" },
  "hq.queue.tickets": { ar: "طلبات المساعدة", en: "Help requests" },
  "hq.queue.readiness": { ar: "فعاليات غير جاهزة", en: "Events not ready" },
  "hq.queue.content": { ar: "محتوى ناقص", en: "Content missing" },
  // They stand beside any noun, so the Arabic words have no gender.
  "hq.state.ok": { ar: "بخير", en: "Working" },
  "hq.state.warning": { ar: "للمتابعة", en: "Needs a look" },
  "hq.state.down": { ar: "عطل", en: "Down" },
  "hq.system.down.one": { ar: "عطل واحد", en: "1 down" },
  "hq.system.down.two": { ar: "عطلان", en: "2 down" },
  "hq.system.down.few": { ar: "{count} أعطال", en: "{count} down" },
  "hq.system.check": { ar: "{count} للمتابعة", en: "{count} to check" },
  "hq.fact": { ar: "{name}: {value}", en: "{name}: {value}" },

  // The search on every page (Ctrl K).
  "hq.search": { ar: "صفحة أو جهة أو رمز", en: "Page, organizer, code" },
  "hq.noResults": { ar: "لا نتائج", en: "No results" },
  "hq.find.place": { ar: "البحث عن جهة أو فعالية", en: "Find organizer or event" },
  "hq.find.player": { ar: "البحث عن لاعب", en: "Find player" },
  // A list that a search left empty.
  "hq.search.clear": { ar: "مسح البحث", en: "Clear the search" },

  // The menu: six groups, and the tabs that join two pages.
  "hq.group.today": { ar: "اليوم", en: "Today" },
  "hq.group.organizers": { ar: "الجهات المنظِّمة", en: "Organizers" },
  "hq.group.players": { ar: "اللاعبون والسلامة", en: "Players and safety" },
  "hq.group.app": { ar: "تطبيق اللاعبين", en: "Player app" },
  "hq.group.texts": { ar: "النصوص والوثائق", en: "Texts and legal" },
  "hq.group.system": { ar: "النظام", en: "System" },
  "hq.tab.blocked": { ar: "المحظورة", en: "Blocked" },
  "hq.tab.allowed": { ar: "المسموحة", en: "Allowed" },
  "hq.tab.words": { ar: "الكلمات", en: "Words" },
  "hq.tab.addons": { ar: "الإضافات", en: "Add-ons" },
  "hq.tab.features": { ar: "الميزات", en: "Features" },
  "hq.tab.numbers": { ar: "الأرقام", en: "Numbers" },

  // Names of the numbers added since the word files were split; the older ones are `console.switches.number.…`.
  "hq.number.guestListDays": {
    ar: "أيام بقاء قائمة المدعوين بعد نهاية الفعالية",
    en: "Days a guest list stays after the event",
  },

  // The session, the admin log, the legal texts.
  "hq.ended": { ar: "انتهت جلستك", en: "Your session ended" },
  "hq.log": { ar: "سجل المشرفين", en: "Admin log" },
  "hq.clock": { ar: "بتوقيت الرياض", en: "Riyadh time" },
  "hq.history.organizerRename": { ar: "تغيّر اسم الجهة المنظِّمة", en: "Organizer renamed" },
  "hq.noLog": { ar: "لا إجراءات بعد", en: "No actions yet" },
  "hq.legal.unpublished": { ar: "غير منشورة", en: "Not published" },
  "hq.legal.new": { ar: "إصدار جديد", en: "New version" },
  "hq.legal.read": { ar: "قراءة النص", en: "Read the text" },
  "hq.legal.version": { ar: "الإصدار {version}", en: "Version {version}" },
  "hq.legal.versionWrong": { ar: "اكتب رقم إصدار مثل 1.2.", en: "Write a version like 1.2." },
  "hq.legal.open": {
    ar: "أكمل هذه المواضع في النص أولًا: {names}",
    en: "Fill these places in the text first: {names}",
  },
  "hq.legal.publish.title": {
    ar: "نشر {name}، الإصدار {version}؟",
    en: "Publish {name}, version {version}?",
  },
  "hq.legal.publish.players": {
    ar: "يسري الآن، ويُطلب من اللاعبين الموافقة عليه. لا يمكن تعديله بعد النشر.",
    en: "It is in force at once, and players are asked to accept it. It can't be edited afterwards.",
  },
  "hq.legal.publish.organizers": {
    ar: "يسري الآن، ويُطلب من المنظِّمين الموافقة عليه. لا يمكن تعديله بعد النشر.",
    en: "It is in force at once, and organizers are asked to accept it. It can't be edited afterwards.",
  },
  "hq.legal.publish.done": { ar: "نُشر الإصدار {version}", en: "Version {version} published" },
  "hq.text.digits": { ar: "اكتب الأرقام هكذا: 0 إلى 9.", en: "Write the digits as 0 to 9." },
  "hq.text.signs": {
    ar: "في النص رموز مخفية. الصقه نصًا بلا تنسيق.",
    en: "The text holds hidden signs. Paste it as plain text.",
  },
  "hq.help.answerAr": { ar: "الجواب بالعربية", en: "Answer in Arabic" },
  "hq.help.answerEn": { ar: "الجواب بالإنجليزية", en: "Answer in English" },
  "hq.help.edit": { ar: "تعديل المقال", en: "Edit article" },
  "hq.help.none": { ar: "لا مقالات بعد", en: "No articles yet" },
  "hq.help.only.ar": { ar: "بالعربية فقط", en: "Arabic only" },
  "hq.help.only.en": { ar: "بالإنجليزية فقط", en: "English only" },
  "hq.help.topic": { ar: "القسم", en: "Section" },

  // Platform settings: what is off for every player, the numbers, and what stands in the way of play.
  "hq.settings.off.title": { ar: "إيقاف {name}؟", en: "Switch off {name}?" },
  "hq.settings.off.body": {
    ar: "لن يرى أي لاعب هذه الميزة، في كل الفعاليات.",
    en: "No player sees it any more, in any event.",
  },
  "hq.settings.off.go": { ar: "إيقاف الميزة", en: "Switch off" },
  "hq.settings.message": { ar: "الرسالة للاعبين", en: "Message for players" },
  "hq.settings.message.edit": { ar: "تعديل الرسالة", en: "Edit the message" },
  "hq.settings.message.ar": { ar: "الرسالة بالعربية", en: "Message in Arabic" },
  "hq.settings.message.en": { ar: "الرسالة بالإنجليزية", en: "Message in English" },
  "hq.settings.message.arFree": {
    ar: "الرسالة بالعربية (اختيارية)",
    en: "Message in Arabic (optional)",
  },
  "hq.settings.message.enFree": {
    ar: "الرسالة بالإنجليزية (اختيارية)",
    en: "Message in English (optional)",
  },
  "hq.settings.message.isOn": {
    ar: "لم تُحفظ الرسالة، فقد شُغّلت ميزة {name} من جديد.",
    en: "Message not saved: {name} is on again.",
  },
  "hq.settings.message.playing": {
    ar: "لم تُحفظ الرسالة، فقد عاد اللعب.",
    en: "Message not saved: play is on again.",
  },
  "hq.settings.number": { ar: "الرقم (من {min} إلى {max})", en: "Number ({min} to {max})" },
  "hq.settings.range": {
    ar: "اكتب عددًا صحيحًا من {min} إلى {max}.",
    en: "Enter a whole number from {min} to {max}.",
  },
  "hq.settings.original": { ar: "العودة إلى {value}", en: "Back to {value}" },
  "hq.settings.isOn": { ar: "شُغّلت ميزة {name}", en: "{name}: switched on" },
  "hq.settings.isOff": { ar: "أُوقفت ميزة {name}", en: "{name}: switched off" },
  "hq.settings.maintenance": { ar: "الصيانة", en: "Maintenance" },
  "hq.settings.play": { ar: "اللعب في الفعاليات", en: "Play in events" },
  "hq.settings.everywhere": { ar: "كل الفعاليات", en: "Every event" },
  "hq.settings.playing": { ar: "اللعب جارٍ", en: "Play is on" },
  "hq.settings.resumed": { ar: "عاد اللعب", en: "Play is on again" },
  "hq.settings.resume": { ar: "استئناف اللعب", en: "Resume play" },
  "hq.settings.pause.all": {
    ar: "لن يستطيع أحد المسح أو التصويت أو الانضمام أو حجز جائزة في أي فعالية حتى تستأنف اللعب.",
    en: "Nobody can scan, vote, join or reserve a reward in any event until you resume play.",
  },
  "hq.settings.pause.one": { ar: "إيقاف اللعب في فعالية", en: "Pause an event" },
  "hq.settings.pause.title": { ar: "إيقاف اللعب في {name}؟", en: "Pause play in {name}?" },
  "hq.settings.pause.event": {
    ar: "لن يستطيع لاعبوها المسح أو التصويت أو الانضمام أو حجز جائزة حتى تستأنف اللعب.",
    en: "Its players can't scan, vote, join or reserve a reward until you resume play.",
  },
  "hq.settings.paused": { ar: "توقف اللعب في {name}", en: "Play is paused in {name}" },
  "hq.settings.paused.all": {
    ar: "توقف اللعب في كل الفعاليات",
    en: "Play is paused in every event",
  },
  "hq.settings.banner.new": { ar: "لافتة جديدة", en: "New banner" },
  "hq.settings.banner.startsAt": {
    ar: "تبدأ (بتوقيت الرياض)",
    en: "Starts (Riyadh time)",
  },
  "hq.settings.banner.endsAt": { ar: "تنتهي (بتوقيت الرياض)", en: "Ends (Riyadh time)" },
  "hq.settings.banner.none": { ar: "لا لافتة", en: "No banner" },
  "hq.settings.banner.on": { ar: "ظاهرة الآن", en: "Showing now" },
  "hq.settings.banner.soon": { ar: "مجدولة", en: "Scheduled" },
  "hq.settings.banner.over": { ar: "منتهية", en: "Over" },

  // The Admin log: what narrows it.
  "hq.log.admin": { ar: "المشرف", en: "Admin" },
  "hq.log.anyone": { ar: "كل المشرفين", en: "All admins" },
  "hq.log.action": { ar: "الإجراء", en: "Action" },
  "hq.log.from": { ar: "من يوم", en: "From" },
  "hq.log.to": { ar: "إلى يوم", en: "To" },
  "hq.log.views": { ar: "مع مرات الاطّلاع", en: "Views included" },
  "hq.log.show": { ar: "عرض", en: "Show" },
  "hq.log.drop": { ar: "إزالة التصفية: {filter}", en: "Remove the filter: {filter}" },
  "hq.log.only.admin": { ar: "هذا المشرف فقط", en: "Only this admin" },
  "hq.log.only.organizer": { ar: "هذه الجهة فقط", en: "Only this organizer" },
  "hq.log.only.event": { ar: "هذه الفعالية فقط", en: "Only this event" },
  "hq.log.only.action": { ar: "هذا الإجراء فقط", en: "Only this action" },

  // The event Apple's and Google's reviewers play.
  "hq.demo.change": {
    ar: "تُغلق النافذة ويُسجَّل خروج المراجع.",
    en: "The window closes and the reviewer is signed out.",
  },
  "hq.demo.none": { ar: "لا عرض تجريبي بعد", en: "No demo yet" },
  "hq.demo.prepare.title": { ar: "التجهيز للمراجعة؟", en: "Prepare for review?" },
  "hq.demo.prepare.body": {
    ar: "يُعاد ضبط حساب المراجع، ويحل رمز جديد محل القديم.",
    en: "The reviewer's account is reset, and a new code replaces the old one.",
  },
  "hq.demo.version": { ar: "اكتب رقم الإصدار، مثل 1.4.0.", en: "Enter the version, like 1.4.0." },
  "hq.demo.days": { ar: "المدة بالأيام (من {min} إلى {max})", en: "Days open ({min} to {max})" },
  "hq.demo.phone": {
    ar: "اكتب رقم جوال سعوديًا، مثل 05XXXXXXXX.",
    en: "Enter a Saudi mobile number, like 05XXXXXXXX.",
  },
  "hq.demo.close.title": { ar: "إغلاق نافذة المراجعة؟", en: "Close the review window?" },
  "hq.demo.close.body": {
    ar: "يتوقف رمز الدخول الثابت ويُسجَّل خروج المراجع.",
    en: "The fixed code stops working and the reviewer is signed out.",
  },
  "hq.demo.until": { ar: "حتى {time}", en: "Until {time}" },
  "hq.demo.signedIn": { ar: "آخر دخول", en: "Last sign-in" },
  "hq.demo.ends": { ar: "تنتهي", en: "Ends" },
  "hq.demo.fictional": { ar: "لاعبون وهميون", en: "Fictional players" },
  "hq.demo.missing": { ar: "الناقص: {count}", en: "Missing: {count}" },

  // Finding a player, and what is done with one.
  "hq.players.search": { ar: "اسم المستخدم أو الجوال أو البريد", en: "Username, mobile or email" },
  "hq.players.short": { ar: "3 أحرف على الأقل", en: "3 letters or more" },
  "hq.player.wholeContact": {
    ar: "اكتب الجوال أو البريد كاملًا",
    en: "Type the whole number or email",
  },
  "hq.player.notSame": { ar: "اسم المستخدم مختلف", en: "Not the same username" },
  "hq.player.points": { ar: "النقاط", en: "Points" },
  "hq.player.account": { ar: "الحساب", en: "Account" },
  "hq.player.since": { ar: "تاريخ الانضمام", en: "Joined" },
  "hq.player.devices": { ar: "الأجهزة المسجّل عليها", en: "Signed-in devices" },
  "hq.player.erased": { ar: "حُذف الحساب", en: "Account deleted" },
  "hq.player.erasedOn": { ar: "حُذف {date}", en: "Deleted {date}" },
  "hq.player.reveal.title": {
    ar: "إظهار وسائل تواصل {name} كاملة؟",
    en: "Show the full contacts of {name}?",
  },
  "hq.player.rename.title": {
    ar: "تغيير اسم المستخدم {name}؟",
    en: "Change the username {name}?",
  },
  "hq.player.revoke.title": { ar: "سحب درجات من {name}؟", en: "Revoke tiers of {name}?" },
  "hq.player.restore.title": { ar: "إعادة الدرجات إلى {name}؟", en: "Restore tiers of {name}?" },
  "hq.player.export.title": { ar: "تنزيل بيانات {name}؟", en: "Download the data of {name}?" },
  "hq.player.erase.title": {
    ar: "حذف حساب {name} نهائيًا؟",
    en: "Delete the account of {name} for good?",
  },
  "hq.pickOne": { ar: "اختر واحدة على الأقل", en: "Choose at least one" },

  // The organizers, and what is done with one of them or one of their events.
  "hq.organizers.search": {
    ar: "الاسم أو الرابط أو بريد المالك",
    en: "Name, link or owner email",
  },
  "hq.organizers.live": { ar: "جارية: {count}", en: "Live: {count}" },
  "hq.organizers.scheduled": { ar: "مجدولة: {count}", en: "Scheduled: {count}" },
  "hq.organizers.drafts": { ar: "مسودات: {count}", en: "Drafts: {count}" },
  "hq.suspend.title": { ar: "إيقاف {name}؟", en: "Suspend {name}?" },
  "hq.suspend.organizer": {
    ar: "لن يستطيع لاعبوها الانضمام أو كسب النقاط أو صرفها في أي فعالية لها، ويبقى لفريقها الاطلاع دون تعديل حتى تعيد تفعيلها.",
    en: "Its players can no longer join, earn or spend in any of its events, and its team can only read until you reactivate it.",
  },
  "hq.suspend.event": {
    ar: "لن يستطيع اللاعبون الانضمام أو كسب النقاط أو صرفها، ويبقى للفريق الاطلاع دون تعديل حتى تعيد تفعيلها.",
    en: "Players can no longer join, earn or spend, and the team can only read until you reactivate it.",
  },
  "hq.suspend.reader": {
    ar: "تراه الجهة المنظِّمة، ولا يراه اللاعبون.",
    en: "The organizer sees it, players don't.",
  },
  "hq.reactivate.title": { ar: "إعادة تفعيل {name}؟", en: "Reactivate {name}?" },
  "hq.reactivate.body": { ar: "يعود كل شيء كما كان.", en: "Everything comes back as it was." },
  "hq.sessions.title": { ar: "إنهاء كل جلسات {email}؟", en: "End all sessions of {email}?" },
  "hq.sessions.body": {
    ar: "سيحتاج إلى تسجيل الدخول من جديد.",
    en: "They will need to sign in again.",
  },
  "hq.session.title": { ar: "إنهاء الجلسة؟", en: "End the session?" },
  "hq.session.body": {
    ar: "يُسجَّل خروج {email} من {device}.",
    en: "{email} is signed out of {device}.",
  },
  "hq.organizer.off.title": {
    ar: "إيقاف {name} لدى {organizer}؟",
    en: "Switch off {name} for {organizer}?",
  },
  "hq.organizer.off.body": {
    ar: "لن يرى اللاعبون هذه الميزة في فعاليات هذه الجهة.",
    en: "Players no longer see it in this organizer's events.",
  },
  "hq.ownerEmail.title": {
    ar: "تغيير بريد الدخول لمالك {name}؟",
    en: "Change the owner's sign-in email for {name}?",
  },
  "hq.ownerEmail.body": {
    ar: "يصل رمز إلى البريد الجديد. وعندما يؤكده المالك يخرج من كل الأجهزة.",
    en: "A code goes to the new email. Once the owner confirms it, they are signed out everywhere.",
  },
  "hq.ownerEmail.others": {
    ar: "يتغيّر البريد أيضًا في: {organizers}",
    en: "The email also changes in: {organizers}",
  },
  "hq.ownerEmail.send": { ar: "إرسال الرمز", en: "Send the code" },
  "hq.ownerEmail.kept": {
    ar: "يبقى للمالك بريده الحالي.",
    en: "The owner keeps the current email.",
  },
  "hq.ownerEmail.drop": { ar: "التراجع عن التغيير", en: "Drop the change" },
  "hq.ownerEmail.drop.title": {
    ar: "التراجع عن تغيير البريد؟",
    en: "Drop the email change?",
  },

  // One event: what Questify decided about it.
  "hq.organizer": { ar: "الجهة المنظِّمة", en: "Organizer" },
  "hq.owner": { ar: "المالك", en: "Owner" },
  "hq.openEvent": { ar: "فتح الفعالية", en: "Open the event" },
  "hq.limit.none": { ar: "بلا حد", en: "No limit" },
  "hq.limit.soft": { ar: "تنبيه فقط", en: "Only warn" },
  "hq.limit.hard": { ar: "إيقاف الانضمام", en: "Stop joining" },
  "hq.limit.warned": {
    ar: "تُنبَّه الجهة المنظِّمة عند 80% و100%.",
    en: "The organizer is warned at 80% and 100%.",
  },
  "hq.limit.missing": { ar: "أدخل العدد", en: "Enter a number" },
  "hq.activate.title": { ar: "تفعيل {name}؟", en: "Activate {name}?" },
  "hq.activate.body": { ar: "يرى المالك ذلك فورًا.", en: "The owner sees it at once." },
  "hq.decision": { ar: "القرار", en: "Decision" },
  "hq.reject": { ar: "رفض", en: "Decline" },
  "hq.reject.title": { ar: "رفض طلب {name}؟", en: "Decline the request of {name}?" },
  "hq.reject.done": {
    ar: "رُفض الطلب، ويرى المالك ملاحظتك.",
    en: "Declined. The owner sees your note.",
  },
  "hq.reject.body": {
    ar: "تبقى الفعالية مسودة، ويقرأ المالك ملاحظتك.",
    en: "The event stays a draft, and the owner reads your note.",
  },
  "hq.reject.missing": { ar: "اكتب ملاحظة", en: "Write a note" },
  "hq.addon.again": {
    ar: "يمكن للجهة المنظِّمة طلبها مجددًا بعد {hours} ساعة.",
    en: "The organizer can ask again in {hours} hours.",
  },
  "hq.addon.allowed": { ar: "سُمح بالإضافة لفعالية {event}", en: "Add-on allowed for {event}" },
  "hq.addon.declined": { ar: "رُفض الطلب", en: "Request declined" },
  "hq.addon.remove.title": { ar: "إزالة {addons} من {name}؟", en: "Remove {addons} from {name}?" },
  "hq.addon.remove.body": {
    ar: "يتوقف ما تزيله عن العمل في الفعالية فورًا.",
    en: "What you remove stops working in the event at once.",
  },

  // Players to look at again, in the events they play.
  "hq.flags.info": {
    ar: "حالات مفتوحة في كل الفعاليات، ويحسمها فريق كل فعالية.",
    en: "Open cases across events. Each event's team settles them.",
  },

  // What was reported, and what was done about it.
  "hq.openPlayer": { ar: "فتح سجل اللاعب", en: "Open the player" },
  "hq.unpublish.quest": { ar: "إلغاء نشر المهمة", en: "Unpublish the quest" },
  "hq.unpublish.reward": { ar: "إلغاء نشر الجائزة", en: "Unpublish the reward" },
  "hq.unpublish.announcement": { ar: "إلغاء نشر الإعلان", en: "Unpublish the announcement" },
  "hq.unpublish.media": { ar: "إلغاء نشر الصورة", en: "Unpublish the photo" },
  "hq.unpublish.title": { ar: "إلغاء نشر {name}؟", en: "Unpublish {name}?" },
  "hq.unpublish.body": {
    ar: "يختفي عن اللاعبين، ويصل تنبيه إلى الجهة المنظِّمة، وتُغلق بلاغاته.",
    en: "Players stop seeing it, the organizer is alerted and its reports close.",
  },
  "hq.republish.title": { ar: "إعادة نشر {name}؟", en: "Publish {name} again?" },
  "hq.republish.body": { ar: "يراه اللاعبون من جديد.", en: "Players see it again." },
  "hq.republish.done": { ar: "أُعيد النشر", en: "Published again" },
  "hq.report.close.title": {
    ar: "إغلاق البلاغات عن {name}؟",
    en: "Close the reports about {name}?",
  },
  "hq.report.close.body": {
    ar: "تُغلق كل البلاغات المفتوحة عنه.",
    en: "Every open report about it closes.",
  },
  "hq.report.closed": { ar: "أُغلقت البلاغات", en: "Reports closed" },
  "hq.report.dismissed": { ar: "مرفوض", en: "Dismissed" },

  // A help request that Questify answers.
  "hq.tickets.closed": { ar: "مغلقة", en: "Closed" },
  "hq.ticket.text": { ar: "الطلب", en: "Request" },
  "hq.ticket.details": { ar: "التفاصيل", en: "Details" },
  "hq.ticket.reported": { ar: "البلاغ عن", en: "Reported" },
  "hq.ticket.sent": { ar: "أُرسل", en: "Sent" },
  "hq.ticket.seenAs": {
    ar: "يظهر باسم فريق Questify.",
    en: "The player sees it from the Questify team.",
  },
  "hq.ticket.fromTeam": { ar: "ملاحظة فريق الفعالية", en: "Note from the event team" },
  "hq.ticket.fromQuestify": { ar: "ملاحظة Questify", en: "Note from Questify" },
  "hq.ticket.sendBack": { ar: "إعادة الطلب", en: "Send back" },
  "hq.ticket.sendBack.title": {
    ar: "إعادة الطلب إلى فريق الفعالية؟",
    en: "Send it back to the event team?",
  },
  "hq.ticket.sentBack": { ar: "أُعيد الطلب إلى فريق الفعالية", en: "Sent back to the event team" },

  // What each organizer uses.
  "hq.usage.inEvents": { ar: "الفعاليات التي تستخدم كل ميزة", en: "Events using each feature" },
  "hq.usage.search": { ar: "اسم الجهة أو رابطها", en: "Organizer name or link" },

  // Words that names may not hold, words they may, and the names taken from players.
  "hq.words.findName": { ar: "اسم المستخدم", en: "Username" },
  "hq.words.allLanguages": { ar: "كل اللغات", en: "All languages" },
  "hq.words.allMatches": { ar: "أي مطابقة", en: "Any match" },
  "hq.words.short": { ar: "اكتب حرفين على الأقل.", en: "Type at least 2 letters." },
  "hq.words.removed.body": {
    ar: "تُقبل في أسماء المستخدم من جديد.",
    en: "Usernames may hold it again.",
  },
  "hq.words.release.title": { ar: "إتاحة الاسم {name}؟", en: "Release {name}?" },
  "hq.words.release.body": {
    ar: "يستطيع أي لاعب أن يأخذه بعد ذلك.",
    en: "Any player can take it then.",
  },
  "hq.words.retiredOn": { ar: "محجوز منذ {date}", en: "Retired on {date}" },
  "hq.words.stop.title": { ar: "إيقاف السماح بـ«{word}»؟", en: "Stop allowing “{word}”?" },
  "hq.words.stop.body": {
    ar: "قد تُرفض الأسماء التي تحملها وتُخفى من جديد.",
    en: "Names that hold it may be refused and hidden again.",
  },

  // The daily challenge and the daily words: what is planned, and for how long.
  "hq.daily.until": { ar: "جاهز حتى {date}", en: "Ready until {date}" },
  "hq.daily.untilIn": { ar: "{language}: جاهزة حتى {date}", en: "{language}: ready until {date}" },
  "hq.daily.nothing": { ar: "لا شيء في الجدول", en: "Nothing scheduled" },
  "hq.daily.nothingIn": { ar: "{language}: لا كلمات", en: "{language}: no words" },
  "hq.daily.editQuestion": { ar: "تعديل السؤال", en: "Edit question" },
  "hq.daily.options": {
    ar: "الإجابات، والصحيحة عليها علامة",
    en: "Answers, with the right one ticked",
  },
  "hq.daily.find": { ar: "سؤال أو إجابة", en: "Question or answer" },
  "hq.daily.free": { ar: "جاهزة", en: "Ready" },
  "hq.daily.used": { ar: "مستخدمة", en: "Used" },
  "hq.daily.retired": { ar: "متوقفة", en: "Retired" },
  "hq.daily.clear.title": { ar: "إزالة تحدي {period}؟", en: "Remove the challenge of {period}?" },
  "hq.daily.clear.body": { ar: "تعود أسئلته إلى البنك.", en: "Its questions go back to the bank." },
  "hq.daily.wordsOn": { ar: "كلمات {date}", en: "Words for {date}" },
  "hq.daily.remove.title": { ar: "إزالة «{name}»؟", en: "Remove “{name}”?" },
  "hq.daily.removeWord.body": {
    ar: "يبقى {date} بلا كلمة ({language}) حتى تُحدَّد غيرها.",
    en: "There is no {language} word on {date} until another is set.",
  },
  "hq.daily.removed": { ar: "أُزيل من الجدول", en: "Removed from the schedule" },
  "hq.daily.leftover.body": {
    ar: "لا يراه اللاعبون، لأن يومه لا تبدأ فيه فترة.",
    en: "Players don't see it: no period starts on its day.",
  },
  "hq.daily.few": {
    ar: "الأسئلة الجاهزة: {count}. يحتاج التحدي إلى 3 أسئلة.",
    en: "Questions ready: {count}. A challenge needs 3.",
  },
  "hq.daily.date": { ar: "التاريخ", en: "Date" },
  "hq.daily.import.do": { ar: "ما يحدث للكلمات", en: "What happens to the words" },
  "hq.daily.import.title": {
    ar: "إزالة هذه الكلمات من القائمة؟",
    en: "Remove these words from the list?",
  },
  "hq.daily.import.body": {
    ar: "عدد الأسطر: {count}. لن تُقبل في التخمين بعد ذلك.",
    en: "Lines: {count}. Players can't guess with them any more.",
  },

  // What players see outside an event, and before their first one: one document each.
  "hq.goBack": { ar: "التراجع عن آخر تغيير", en: "Undo the last change" },
  "hq.home.slides": { ar: "العدد: {count}", en: "Slides: {count}" },
  "hq.home.noSlides": { ar: "بلا لافتات", en: "No slides" },
  "hq.home.slide": { ar: "اللافتات", en: "Banner slides" },

  "hq.seasons.none": { ar: "لا مواسم بعد", en: "No seasons yet" },
  "hq.seasons.first": { ar: "أول {shown} من {count}", en: "First {shown} of {count}" },

  // Push to a group, its saved text, and where people reach Questify.
  "hq.push.new": { ar: "إشعار جديد", en: "New push" },
  "hq.push.tab": { ar: "الإشعارات", en: "Push" },
  "hq.push.contact": { ar: "التواصل", en: "Contact" },
  "hq.push.saved": { ar: "نص رسالة المجموعة", en: "Text of a group message" },
  "hq.push.useSaved": { ar: "استخدام النص المحفوظ", en: "Use the saved text" },
  "hq.push.everyone": { ar: "لاعبو فعالية", en: "An event's players" },
  "hq.push.optedIn": { ar: "المشتركون في العروض", en: "Opted in to offers" },
  "hq.push.needCode": {
    ar: "أدخل رمز الانضمام: من 4 إلى 12 حرفًا أو رقمًا.",
    en: "Enter the join code: 4 to 12 letters or numbers.",
  },
  "hq.push.noEvent": { ar: "لا فعالية بهذا الرمز.", en: "No event has this code." },
  "hq.push.nobody": {
    ar: "لا أحد يستقبل هذا الإشعار الآن. اختر لاعبين آخرين.",
    en: "Nobody would get this push now. Choose other players.",
  },
  "hq.push.reached": { ar: "وصل إلى: {count}", en: "Reached: {count}" },
  "hq.push.skipped": { ar: "حد الأسبوع: {count}", en: "Weekly limit: {count}" },
  "hq.push.send.event": {
    ar: "يصل إلى لاعبي {name}. العدد: {count}. لا يمكن سحبه بعد الإرسال.",
    en: "It goes to the players of {name}: {count}. It can't be recalled once sent.",
  },
  "hq.push.send.promo": {
    ar: "يصل إلى المشتركين في العروض ({where}). العدد: {count}. لا يمكن سحبه بعد الإرسال.",
    en: "It goes to players who opted in to offers ({where}): {count}. It can't be recalled once sent.",
  },
  "hq.push.overCap": { ar: "أكثر من {count}", en: "more than {count}" },
  "hq.contact.players": { ar: "دعم اللاعبين", en: "Player support" },
  "hq.contact.hidden": { ar: "لا يظهر", en: "Not shown" },
  "hq.contact.alerts": { ar: "بريد البلاغات العاجلة", en: "Urgent reports go to" },
  "hq.contact.appeals": { ar: "بريد مراجعة الحظر", en: "Ban appeals go to" },
  "hq.contact.number": {
    ar: "اكتب الرقم بالصيغة الدولية، مثل \u200e+9665XXXXXXXX.",
    en: "Write the number in its international form, like +9665XXXXXXXX.",
  },

  // The Questify team in an event: to look at it, or to change something for its organizer.
  "hq.support.view": { ar: "عرض ما يراه المنظِّم", en: "View as the organizer" },
  "hq.support.view.title": {
    ar: "عرض {name} كما يراها المنظِّم؟",
    en: "View {name} as the organizer?",
  },
  "hq.support.view.body": {
    ar: "للقراءة فقط، لمدة 15 دقيقة.",
    en: "Read-only, for 15 minutes.",
  },
  "hq.support.edit": { ar: "فتح للتعديل", en: "Open for editing" },
  "hq.support.edit.title": { ar: "فتح {name} للتعديل؟", en: "Open {name} for editing?" },
  "hq.support.edit.body": {
    ar: "يمكنك تعديل الفعالية لمدة 15 دقيقة، ويُسجَّل كل تغيير باسمك.",
    en: "You can change the event for 15 minutes. Every change is recorded with your name.",
  },
  "hq.support.info": {
    ar: "تُسجَّل كل صفحة تفتحها وكل تغيير في سجل المشرفين، ولا تُبلَّغ الجهة المنظِّمة.",
    en: "Every page you open and every change goes into the Admin log. The organizer isn't told.",
  },

  // An organizer asks Questify to invite players.
  "hq.invitation.asked": { ar: "وقت الطلب", en: "Requested" },
  "hq.invitation.size": { ar: "الدعوات المطلوبة", en: "Invitations asked for" },
  "hq.invitation.askedFor": { ar: "المطلوب: {count}", en: "Asked for {count}" },
  "hq.invitation.matchNow": { ar: "المطابقون الآن: {count}", en: "Match now {count}" },
  "hq.invitation.interests": { ar: "الاهتمامات", en: "Interests" },
  "hq.invitation.notBefore": { ar: "ليس قبل", en: "Not before" },
  "hq.invitation.name.ar": { ar: "الاسم بالعربية", en: "Arabic name" },
  "hq.invitation.name.en": { ar: "الاسم بالإنجليزية", en: "English name" },
  "hq.invitation.from": { ar: "بدء الإرسال", en: "Sending from" },
  "hq.invitation.ended": { ar: "سبب الانتهاء", en: "Why it ended" },
  "hq.invitation.forOrganizer": { ar: "ملاحظة للجهة المنظِّمة", en: "Note for the organizer" },
  "hq.invitation.sms": { ar: "رسالة نصية، الأجزاء: {parts}", en: "SMS, parts: {parts}" },
  "hq.invitation.noChannel": {
    ar: "الإشعارات والرسائل النصية غير مفعّلة على الخادم.",
    en: "Push and SMS aren't set up on this server.",
  },
  "hq.invitation.noName": {
    ar: "ليس للفعالية اسم يُرسل.",
    en: "The event has no name to send.",
  },
  "hq.invitation.approve.title": {
    ar: "اعتماد الدعوات إلى {name}؟",
    en: "Approve the invitations to {name}?",
  },
  "hq.invitation.approve.body": {
    ar: "يبدأ الإرسال {time}، وبحد أقصى {cap}. لا يتغيّر النص بعد ذلك.",
    en: "Up to {cap} messages go out from {time}. The text can't change after that.",
  },
  "hq.invitation.refuse.title": {
    ar: "رفض الدعوات إلى {name}؟",
    en: "Decline the invitations to {name}?",
  },
  "hq.invitation.refuse.body": {
    ar: "لا يُرسل شيء، وتقرأ الجهة المنظِّمة ملاحظتك.",
    en: "Nothing is sent, and the organizer reads your note.",
  },
  "hq.invitation.stop": { ar: "إيقاف الإرسال", en: "Stop sending" },
  "hq.invitation.stop.title": {
    ar: "إيقاف الدعوات إلى {name}؟",
    en: "Stop the invitations to {name}?",
  },
  "hq.invitation.stop.body": {
    ar: "تصل الرسائل التي سُلّمت، ولا يُرسل الباقي. وتقرأ الجهة المنظِّمة ملاحظتك.",
    en: "Messages already handed over still arrive, the rest don't go out. The organizer reads your note.",
  },
  "hq.invitation.stopped": { ar: "أُوقف الإرسال", en: "Sending stopped" },

  // One player: the changes of their contacts, and the way back for an earlier one.
  "hq.player.changed.phone.returned": {
    ar: "عاد رقم جوال سابق: {date}",
    en: "An earlier mobile number returned on {date}",
  },
  "hq.player.changed.phone.removed": {
    ar: "أُزيل رقم الجوال: {date}",
    en: "The mobile number was removed on {date}",
  },
  "hq.player.changed.email.returned": {
    ar: "عاد بريد سابق: {date}",
    en: "An earlier email returned on {date}",
  },
  "hq.player.changed.email.removed": {
    ar: "أُزيل البريد: {date}",
    en: "The email was removed on {date}",
  },
  "hq.player.giveBack": { ar: "إعادة وسيلة تواصل سابقة", en: "Give back an earlier contact" },
  "hq.player.giveBack.contact": {
    ar: "رقم الجوال أو البريد السابق",
    en: "Earlier mobile number or email",
  },
  "hq.player.giveBack.language": { ar: "لغة الرسالة", en: "Message language" },
  "hq.player.giveBack.send": { ar: "إرسال الرابط", en: "Send the link" },
  "hq.player.giveBack.title": {
    ar: "إعادة وسيلة تواصل سابقة إلى {name}؟",
    en: "Give {name} back an earlier contact?",
  },
  "hq.player.giveBack.body": {
    ar: "يصل رابط إلى وسيلة التواصل السابقة، ولا يتغيّر الحساب إلا حين يؤكّد اللاعب.",
    en: "The earlier contact gets a link, and the account changes only once the player confirms.",
  },
  "hq.player.giveBack.done": {
    ar: "أُرسل الرابط. يتغيّر الحساب حين يؤكّد اللاعب.",
    en: "Link sent. The account changes once the player confirms.",
  },
  "hq.player.action.giveBackContact": {
    ar: "إرسال رابط لإعادة وسيلة تواصل",
    en: "Return link sent",
  },
  "hq.history.playerGiveBack": {
    ar: "إعادة وسيلة تواصل سابقة للاعب",
    en: "Return of a player's earlier contact",
  },

  // Questify's own quests, outside every event: what players have, what comes, and what is over.
  "hq.questify.current": { ar: "الحالية", en: "Current" },
  "hq.questify.past": { ar: "السابقة", en: "Past" },
  "hq.questify.noPast": { ar: "لا مهام سابقة بعد", en: "No past quests yet" },
  "hq.questify.stopped": { ar: "المهام المتوقفة", en: "Retired quests" },
  "hq.questify.events": { ar: "الفعاليات: {count}", en: "Events: {count}" },
  "hq.questify.cities": { ar: "المدن: {count}", en: "Cities: {count}" },
  "hq.questify.quests": { ar: "المهام: {count}", en: "Quests: {count}" },
  "hq.questify.running": { ar: "جارية", en: "Live" },
  "hq.questify.upcoming": { ar: "مجدولة", en: "Scheduled" },
  "hq.questify.ended": { ar: "منتهية", en: "Ended" },
  "hq.questify.startsAt": { ar: "تبدأ (بتوقيت السعودية)", en: "Starts (Saudi time)" },
  "hq.questify.endsAt": { ar: "تنتهي (بتوقيت السعودية)", en: "Ends (Saudi time)" },
  "hq.questify.target": { ar: "الهدف", en: "Target" },
  "hq.questify.xp": { ar: "الخبرة (XP)", en: "XP" },
  "hq.questify.place": { ar: "الترتيب", en: "Place in the list" },
  "hq.questify.shown": { ar: "تظهر للاعبين", en: "Shown to players" },
  "hq.questify.info": { ar: "كل الأوقات بتوقيت السعودية.", en: "All times are in Saudi time." },
  "hq.questify.finished": { ar: "المنجزون: {count}", en: "Done: {count}" },
  // What a campaign brings once it is published: the noun goes with its number.
  "hq.questify.goes.one": { ar: "مهمة واحدة تبدأ في {time}", en: "1 quest from {time}" },
  "hq.questify.goes.two": { ar: "مهمتان تبدآن في {time}", en: "2 quests from {time}" },
  "hq.questify.goes.few": { ar: "{count} مهام تبدأ في {time}", en: "{count} quests from {time}" },
  "hq.questify.goes.many": { ar: "{count} مهمة تبدأ في {time}", en: "{count} quests from {time}" },
  "hq.questify.held": { ar: "لا تشمل: {names}", en: "Not included: {names}" },
  // What a save is about to do: its button, and whom it reaches.
  "hq.questify.saveDraft": { ar: "حفظ المسودة", en: "Save draft" },
  "hq.questify.quest.update": { ar: "تحديث المهمة الجارية", en: "Update live quest" },
  "hq.questify.quest.updateNext": { ar: "تحديث المهمة المجدولة", en: "Update scheduled quest" },
  "hq.questify.campaign.update": { ar: "تحديث الحملة الجارية", en: "Update live campaign" },
  "hq.questify.campaign.updateNext": {
    ar: "تحديث الحملة المجدولة",
    en: "Update scheduled campaign",
  },
  "hq.questify.reach.now": { ar: "كل اللاعبين، من الآن", en: "Every player, from now on" },
  "hq.questify.reach.paid": {
    ar: "من الآن، وما مُنح يبقى كما هو",
    en: "From now on; what was paid stays",
  },
  "hq.questify.reach.from": { ar: "كل اللاعبين، من {time}", en: "Every player, from {time}" },
  "hq.questify.reach.hidden": { ar: "لا يراها اللاعبون بعد", en: "Players don't see it yet" },
  "hq.questify.joins": { ar: "تُنشر مع الحملة", en: "Published with the campaign" },
  "hq.questify.starts": { ar: "تبدأ", en: "Starts" },
  "hq.questify.ends": { ar: "تنتهي", en: "Ends" },
  "hq.questify.live.title": { ar: "إظهار «{name}» للاعبين؟", en: "Show “{name}” to players?" },
  "hq.questify.live.body": {
    ar: "يكسب اللاعبون خبرتها (XP)، ولا يتغيّر ما تحسبه ولا هدفها بعد ذلك.",
    en: "Players earn its XP. What it counts and its target can't change after that.",
  },
  "hq.questify.live.go": { ar: "حفظ وإظهار", en: "Save and show" },
  "hq.questify.publish.title": { ar: "نشر «{name}»؟", en: "Publish “{name}”?" },
  "hq.questify.publish.body": {
    ar: "لا يمكن التراجع عن النشر.",
    en: "Publishing can't be undone.",
  },
  "hq.questify.retire.title": { ar: "إيقاف «{name}» نهائيًا؟", en: "Retire “{name}” for good?" },
  "hq.questify.retire.body": {
    ar: "تختفي من التطبيق ولا تعود. ما كسبه اللاعبون يبقى لهم.",
    en: "It leaves the app and can't come back. What players earned stays theirs.",
  },
  "hq.asSeen": { ar: "في التطبيق", en: "In the app" },
  // Somebody else saved something here since the page was opened: nothing was sent, and what is typed is still there.
  "hq.changedMeanwhile": {
    ar: "تغيّر هذا أثناء عملك. راجعه ثم حاول مرة أخرى.",
    en: "This changed while you worked. Check it and try again.",
  },

  // The catalog: achievements, the levels and what they give, Questify's items, event templates and the XP that is paid.
  "hq.catalog.search": { ar: "بحث في الكتالوج", en: "Search catalog" },
  "hq.catalog.found": { ar: "النتائج: {count}", en: "Results: {count}" },
  "hq.catalog.awards": { ar: "نقاط الخبرة الممنوحة", en: "XP awards" },
  "hq.catalog.levels": { ar: "المستويات والخبرة", en: "Levels and XP" },
  "hq.catalog.levels.range": { ar: "المستويات {from} إلى {to}", en: "Levels {from} to {to}" },
  "hq.catalog.chart": { ar: "منحنى الخبرة", en: "XP chart" },
  "hq.catalog.curve": {
    ar: "عدد المستويات: {count}. يبدأ الأخير عند {xp} XP.",
    en: "Levels: {count}. The last one starts at {xp} XP.",
  },
  "hq.catalog.same": { ar: "لا يتغيّر مستوى أي لاعب.", en: "No player changes level." },
  "hq.catalog.start.wrong": {
    ar: "اكتب عددًا أكبر من {xp}، بداية المستوى {level}.",
    en: "Write a number above {xp}, where level {level} starts.",
  },
  "hq.catalog.reward.wrong": { ar: "اختر جائزة.", en: "Choose a reward." },
  "hq.catalog.title.remove": { ar: "حذف اللقب", en: "Delete title" },
  "hq.catalog.levels.deleteTop": { ar: "حذف المستوى الأعلى", en: "Delete top level" },
  "hq.catalog.back": {
    ar: "التراجع عن آخر تغيير في المستويات؟",
    en: "Undo the last change to the levels?",
  },
  "hq.catalog.tiers.wrong": {
    ar: "اكتب أعدادًا صحيحة تتصاعد من البرونزية إلى الذهبية.",
    en: "Write whole numbers that rise from bronze to gold.",
  },
  "hq.catalog.amounts.wrong": {
    ar: "اكتب عددًا صحيحًا من {min} إلى {max}.",
    en: "Write a whole number from {min} to {max}.",
  },
  "hq.catalog.kind.character": { ar: "الشخصيات", en: "Characters" },
  "hq.catalog.kind.frame": { ar: "الإطارات", en: "Frames" },
  "hq.catalog.kind.title": { ar: "الألقاب", en: "Titles" },
  "hq.catalog.art.chest": { ar: "صندوق كنز", en: "Treasure chest" },
  "hq.catalog.art.sandCat": { ar: "قط الرمال", en: "Sand cat" },
  "hq.catalog.art.oryx": { ar: "المها", en: "Oryx" },
  "hq.catalog.art.horse": { ar: "حصان", en: "Horse" },
  "hq.catalog.art.frame": { ar: "الإطار {number}", en: "Frame {number}" },
  "hq.catalog.template.start": { ar: "يبدأ من", en: "Starts from" },
  "hq.catalog.template.seen": { ar: "كما يراه المنظِّمون", en: "As organizers see it" },
  "hq.catalog.template.broken": { ar: "يحتاج إلى إصلاح", en: "Needs a fix" },
  "hq.catalog.template.rewards": { ar: "الجوائز: {count}", en: "Rewards: {count}" },
  // What a save is about to do, over its button: what becomes what, and whom that reaches.
  "hq.becomes.then": { ar: "ثم", en: "then" },
  "hq.becomes.others": { ar: "تغييرات أخرى: {count}", en: "Other changes: {count}" },
  "hq.catalog.deleted": { ar: "يُحذف", en: "Deleted" },
  "hq.catalog.reach.next": {
    ar: "كل اللاعبين، عند فتح التطبيق",
    en: "Every player, when they next open the app",
  },
  "hq.catalog.reach.all": { ar: "كل اللاعبين", en: "Every player" },
  "hq.catalog.reach.unreached": { ar: "لم يبلغه أحد بعد", en: "Nobody has reached it yet" },
  "hq.catalog.reach.levels": { ar: "كل لاعب في هذه المستويات", en: "Every player on these levels" },
  "hq.catalog.reach.nowhere": { ar: "لا يُمنح بعد", en: "Nowhere yet" },
  "hq.catalog.reach.owners": { ar: "يشمل من لديهم العنصر", en: "Also for players who have it" },
  "hq.catalog.reach.nobody": { ar: "ليس لدى أحد بعد", en: "Nobody has it yet" },
  "hq.catalog.reach.lower": {
    ar: "يشمل من بلغها من قبل، وتبقى لهم",
    en: "Players already there get it too and keep it",
  },
  "hq.catalog.reach.higher": { ar: "تبقى لمن حصل عليها", en: "Players who have it keep it" },
  "hq.catalog.reach.tier": {
    ar: "يشمل من لديهم درجة {tier}، ويبقى لهم",
    en: "Players with {tier} get it too and keep it",
  },
  "hq.catalog.reach.newEvents": { ar: "الفعاليات الجديدة فقط", en: "New events only" },
  "hq.both.wrong.ar": {
    ar: "اكتب النص بالعربية. أقصى عدد للأحرف: {max}.",
    en: "Write it in Arabic, up to {max} characters.",
  },
  "hq.both.wrong.en": {
    ar: "اكتب النص بالإنجليزية. أقصى عدد للأحرف: {max}.",
    en: "Write it in English, up to {max} characters.",
  },

  // App texts: every text of the product in both languages, changed in its row.
  "hq.translations.info": {
    ar: "يصل كل تغيير إلى الجوالات خلال دقيقة، في كل الفعاليات.",
    en: "A change reaches every phone within a minute, in all events.",
  },
  "hq.translations.place": { ar: "مكان الظهور", en: "Where it shows" },
  "hq.translations.app": { ar: "التطبيق", en: "App" },
  "hq.translations.event": { ar: "صفحات الفعالية", en: "Event pages" },
  "hq.translations.oneLanguage": { ar: "بلغة واحدة", en: "In one language" },
  "hq.translations.screens": { ar: "الشاشات", en: "Screens" },
  "hq.translations.length": { ar: "الأحرف: {count}", en: "Characters: {count}" },
  "hq.translations.putBack": { ar: "إعادة {place}", en: "Put back {place}" },
  "hq.translations.missing": { ar: "أعد ما ينقص النص.", en: "Put back what is missing." },
  // What each wording of a text is, in the language of the page and never in that of the text.
  "hq.translations.original": { ar: "الأصل", en: "Original" },
  "hq.translations.originalInUse": { ar: "الأصل · مستخدم حاليًا", en: "Original · in use" },
  "hq.translations.inUse": { ar: "مستخدم حاليًا", en: "In use" },
  "hq.translations.unused": { ar: "محفوظ · غير مستخدم", en: "Saved · inactive" },
  "hq.translations.new": { ar: "الجديد", en: "New" },
  "hq.translations.example": { ar: "مثال", en: "Example" },
  "hq.translations.useOriginal": { ar: "استخدام الأصل", en: "Use the original" },
  // When people read a change, after where it shows and its languages.
  "hq.translations.reach.phones": { ar: "على الجوالات خلال دقيقة", en: "On phones within a minute" },
  "hq.translations.reach.page": { ar: "عند فتح الصفحة مرة أخرى", en: "Next time the page opens" },
  "hq.translations.reach.nobody": { ar: "لا يتغير شيء لدى اللاعبين", en: "Players see no change" },
} as const;
