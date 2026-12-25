/** Words of the organizer's editors: quests, community goals, QR codes, agenda, maps and sponsors. Every key starts with `editors.` and has both languages (`areas.test.ts`). */
export const EDITOR_WORDS = {
  /* ---------------------------------------------------------------- what a quest can be */
  "editors.family.find": { ar: "اكتشاف", en: "Find" },
  "editors.family.answer": { ar: "إجابة", en: "Answer" },
  "editors.family.make": { ar: "إنجاز", en: "Make" },
  "editors.family.meet": { ar: "لقاء", en: "Meet" },
  "editors.kind.scanQr": { ar: "مسح رمز QR", en: "Scan a QR code" },
  "editors.kind.enterCode": { ar: "إدخال رمز", en: "Enter a code" },
  "editors.kind.passport": { ar: "بطاقة أختام", en: "Stamp card" },
  "editors.kind.location": { ar: "تسجيل حضور في مكان", en: "Check in at a spot" },
  "editors.kind.quiz": { ar: "أسئلة", en: "Quiz" },
  "editors.kind.vote": { ar: "تصويت", en: "Vote" },
  "editors.kind.survey": { ar: "استبيان", en: "Survey" },
  "editors.kind.submission": { ar: "صورة أو نص", en: "Photo or text" },
  "editors.kind.challenge": { ar: "يؤكدها {operatorOne}", en: "{operatorOneCap} confirms" },
  "editors.kind.game": { ar: "لعبة مصغّرة", en: "Mini-game" },
  "editors.kind.meet": { ar: "تعارف", en: "Meet someone" },
  "editors.kind.share": { ar: "مشاركة", en: "Share" },

  /* ---------------------------------------------------------------- the trail of quests */
  "editors.trail.lacks": { ar: "ناقصة", en: "To finish" },
  "editors.trail.duplicate": { ar: "إنشاء نسخة", en: "Duplicate" },
  "editors.trail.polls": { ar: "التصويتات", en: "Polls" },
  "editors.trail.flash": { ar: "{questMany} بوقت محدود", en: "Flash {questMany}" },
  "editors.trail.qr": { ar: "رمز QR", en: "QR code" },
  "editors.trail.secret": { ar: "الرمز السري", en: "Secret code" },
  "editors.scan.signs": { ar: "رموز QR: {count}", en: "QR codes: {count}" },
  "editors.scan.operator": { ar: "{operatorOne}", en: "{operatorOneCap}" },
  "editors.lacks.off": { ar: "النوع متوقف", en: "Switched off" },
  "editors.lacks.description": { ar: "بلا وصف", en: "No description" },
  "editors.lacks.arabic": { ar: "بلا عربية", en: "No Arabic" },
  "editors.lacks.english": { ar: "بلا إنجليزية", en: "No English" },

  "editors.nameAr": { ar: "الاسم بالعربية", en: "Name in Arabic" },
  "editors.nameEn": { ar: "الاسم بالإنجليزية", en: "Name in English" },
  "editors.stage.order": { ar: "الترتيب", en: "Order" },
  "editors.stage.opens": { ar: "موعد الفتح", en: "Opens" },
  "editors.stage.bonus": { ar: "مكافأة الإكمال", en: "Completion bonus" },

  "editors.answers.none": { ar: "لا إجابات بعد", en: "No answers yet" },
  "editors.tags.off": { ar: "بطاقات NFC متوقفة", en: "NFC tags are switched off" },
  "editors.tags.revokeTitle": { ar: "إلغاء هذه البطاقة؟", en: "Revoke this tag?" },
  "editors.tags.revokeBody": {
    ar: "تتوقف البطاقة عن العمل فورًا. لا يمكن التراجع.",
    en: "It stops working at once. This can't be undone.",
  },

  /* ---------------------------------------------------------------- the form of a quest */
  "editors.quest.changeKind": { ar: "تغيير النوع", en: "Change kind" },
  "editors.quest.placeTime": { ar: "المكان والوقت", en: "Place and time" },
  "editors.quest.more": { ar: "خيارات إضافية", en: "More options" },
  "editors.quest.perRight": {
    ar: "{currency} لكل إجابة صحيحة",
    en: "{currency} per right answer",
  },
  "editors.quest.makeCode": { ar: "إنشاء رمز", en: "Make a code" },
  "editors.quest.timer": { ar: "الثواني لكل سؤال", en: "Seconds per question" },
  "editors.quest.noTimer": { ar: "بلا مؤقت", en: "No timer" },
  "editors.quest.pollMinutes": { ar: "مدة التصويت بالدقائق", en: "Minutes open" },
  "editors.quest.pictures": { ar: "الصور", en: "Pictures" },
  "editors.quest.step": { ar: "الخطوة {number}", en: "Step {number}" },
  "editors.quest.perDay": { ar: "أقصى عدد في اليوم", en: "Most people a day" },
  "editors.quest.inTotal": { ar: "أقصى عدد في الفعالية", en: "Most people in total" },
  "editors.quest.link": { ar: "الرابط", en: "Link" },
  "editors.quest.attempts": { ar: "عدد المحاولات", en: "Attempts" },
  "editors.quest.unlimited": { ar: "محاولات غير محدودة", en: "Unlimited attempts" },
  "editors.quest.cooldown": { ar: "الدقائق بين الجولات", en: "Minutes between rounds" },
  "editors.quest.radius": { ar: "نصف القطر بالأمتار", en: "Radius in meters" },
  "editors.quest.anyLevel": { ar: "غير محددة", en: "Not set" },
  "editors.quest.closed": { ar: "انتهى الوقت: {time}", en: "Closed {time}" },
  "editors.quest.liked": {
    ar: "الإعجاب: {percent}% من {count}",
    en: "{percent}% of {count} liked it",
  },

  /* ---------------------------------------------------------------- the community goal */
  "editors.goal.title": {
    ar: "اكتب العنوان بلغة واحدة على الأقل.",
    en: "Write the title in at least one language.",
  },
  "editors.goal.surprise": {
    ar: "اكتب المفاجأة بلغة واحدة على الأقل.",
    en: "Write the surprise in at least one language.",
  },
  "editors.goal.opens": { ar: "اختر ما يُفتح.", en: "Choose what it unlocks." },
  "editors.goal.opensTwice": {
    ar: "يُفتح في مرحلة أخرى. اختر غيره.",
    en: "Another milestone unlocks it. Choose something else.",
  },
  "editors.goal.sameNumber": {
    ar: "لمرحلة أخرى هذا الرقم.",
    en: "Another milestone has this number.",
  },
  "editors.goal.past": { ar: "اختر وقتًا لم يمضِ بعد.", en: "Choose a time that hasn't passed." },
  "editors.goal.endAfterStart": {
    ar: "اجعل النهاية بعد البداية.",
    en: "Make the end later than the start.",
  },
  "editors.goal.overlap": {
    ar: "يعمل هدف آخر في هذا الوقت.",
    en: "Another goal runs at this time.",
  },
  "editors.goal.check": { ar: "راجع هذا الحقل.", en: "Check this field." },
  "editors.goal.milestone": { ar: "المرحلة {number}", en: "Milestone {number}" },
  "editors.goal.removeMilestone": {
    ar: "إزالة المرحلة {number}",
    en: "Remove milestone {number}",
  },
  "editors.goal.milestoneAt": { ar: "عند بلوغ", en: "Reached at" },
  "editors.goal.gives": { ar: "المكافأة", en: "Reward" },
  "editors.goal.most": {
    ar: "بلغت الأهداف حدها الأقصى: {most}.",
    en: "An event can have up to {most} goals.",
  },

  /* ---------------------------------------------------------------- QR codes */
  "editors.codes.several": { ar: "عدة رموز في الصفحة", en: "Several per page" },
  "editors.codes.single": { ar: "رمز في كل صفحة", en: "One per page" },
  "editors.codes.forQuest": { ar: "{questOne}", en: "{questOneCap}" },
  "editors.codes.forStamp": { ar: "ختم", en: "Stamp" },
  "editors.codes.forCategory": { ar: "يفتح {categoryOne}", en: "Opens the {categoryOne}" },
  "editors.codes.unprinted": { ar: "بلا رمز مطبوع", en: "Not printed" },
  "editors.codes.noDevice": { ar: "لا جهاز مرتبط", en: "No device paired" },
  "editors.codes.png": { ar: "تنزيل PNG", en: "Download PNG" },
  "editors.codes.replace": { ar: "استبدال الرمز", en: "Replace code" },
  "editors.codes.replaceTitle": {
    ar: "استبدال رمز «{name}»؟",
    en: "Replace the code for “{name}”?",
  },

  /* ---------------------------------------------------------------- planned changes */
  "editors.change.changed": { ar: "تغيير", en: "Changed" },

  /* ---------------------------------------------------------------- what is wrong with a field */
  "editors.wrong.range": {
    ar: "أدخل رقمًا من {min} إلى {max}.",
    en: "Enter a number from {min} to {max}.",
  },
  "editors.wrong.unlockAfter": {
    ar: "اختر غيره، فكلاهما ينتظر الآخر.",
    en: "Choose another one. These would wait for each other.",
  },
  "editors.wrong.question": { ar: "اكتب السؤال.", en: "Write the question." },
  "editors.wrong.choice": { ar: "اكتب هذا الخيار.", en: "Write this option." },
  "editors.wrong.step": { ar: "اكتب اسم الخطوة.", en: "Name this step." },
  "editors.wrong.message": { ar: "اكتب الرسالة.", en: "Write the message." },
  "editors.wrong.link": { ar: "ابدأ الرابط بـ https://", en: "Start the link with https://" },
  "editors.wrong.belowDay": {
    ar: "لا يقل عن الحد اليومي.",
    en: "No lower than the daily cap.",
  },
  "editors.wrong.bonusGiven": {
    ar: "مُنحت هذه المكافأة من قبل، فلا تتغيّر قيمتها ولا تُلغى.",
    en: "This bonus was already given, so its value can't change and it can't be removed.",
  },
  "editors.wrong.lat": { ar: "أدخل رقمًا بين -90 و90.", en: "Enter a number from -90 to 90." },
  "editors.wrong.lng": {
    ar: "أدخل رقمًا بين -180 و180.",
    en: "Enter a number from -180 to 180.",
  },
  "editors.wrong.submission": { ar: "اختر المطلوب إرساله.", en: "Choose what to send." },
  "editors.wrong.vote": { ar: "راجع الخيارات.", en: "Check the options." },
  "editors.wrong.quiz": {
    ar: "راجع الأسئلة وإجاباتها.",
    en: "Check the questions and their answers.",
  },
  "editors.wrong.survey": { ar: "راجع الأسئلة.", en: "Check the questions." },
  "editors.wrong.share": { ar: "راجع الرسالة والرابط.", en: "Check the message and the link." },
  "editors.wrong.passport": { ar: "راجع خطوات البطاقة.", en: "Check the stamp card's steps." },
  "editors.wrong.meet": { ar: "راجع الحد اليومي.", en: "Check the daily cap." },
  "editors.wrong.game": {
    ar: "راجع اللعبة وعدد المحاولات.",
    en: "Check the game and its attempts.",
  },
} as const;
