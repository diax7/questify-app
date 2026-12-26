# Listing: name, texts, keywords and pictures

Brought up to date 2026-12-24 for version 1.0.2. Apple: App Store Connect > the app > the version's page, once for English and once for Arabic. Google: Play Console > Grow users >
Store presence > Main store listing, the same two languages. The limits are the stores' own of that day; `store-forms.test.ts` measures every text.

**Changed since November:** nothing about location; the words of the new Arabic glossary; keywords of at least three letters and counted in bytes (an Arabic letter counts double);
nothing about Google in the text for Apple; the real list of pictures.

## 1. Texts

| Field | Limit | English | Arabic |
|---|---|---|---|
| Name, both stores | 30 characters | `Questify: Event Quests` | `Questify: مهام الفعاليات` |
| Apple: subtitle | 30 characters | `Quests, points and prizes` | `مهام ونقاط وجوائز في الفعاليات` |
| Apple: promotional text | 170 characters | `Got an event code? Join, finish quests, earn points and follow the live ranking. Then trade your points for the organizer's prizes. In Arabic and English.` | `هل معك رمز فعالية؟ انضم، وأكمل المهام، واجمع النقاط، وتابع الترتيب المباشر، ثم استبدل نقاطك بجوائز المنظِّم. بالعربية والإنجليزية.` |
| Apple: keywords | 100 bytes | `scavenger hunt,leaderboard,conference,expo,festival,exhibition,booth,scan,quiz,rewards,treasure,nfc` | `مسابقة,معرض,مؤتمر,مهرجان,تحديات,ألعاب,أسئلة,كنز,مكافآت` |
| Google: short description | 80 characters | `Join an event, finish quests, climb the ranking and win prizes.` | `انضم إلى فعالية، وأكمل المهام، وتقدّم في الترتيب، واربح الجوائز.` |

**The name.** Other apps called Questify exist (ADR-131). Apple wants a name nobody else has, and may refuse one that looks like another maker's (its rule 4.1). Reserve the name as soon as the
account exists. If it is refused, use `Questify Events` / `Questify للفعاليات` with the same subtitle. The name under the icon stays `Questify`.

**Rules for changing a text.** No prices and no "free" (both stores). No "new", "best", "top" or "number 1" (Google). No other phone system in the text for Apple (2.3.10). Never "for kids" (2.3.8).
Nothing that the app does not do yet: phone wallets, location.

## 2. Description

The same text for both stores, except the last sentence.

**English**

```text max 4000 characters
Questify turns an event into an adventure.

The organizer gives you a code or a link. Join, finish quests around the venue, earn points and follow the live ranking. Then trade your points for the prizes the organizer offers.

AT THE EVENT
• Scan the codes at the stands, or tap an NFC tag
• Answer quizzes and surveys, vote, send a photo or a short answer
• Play quick games between the stands
• Meet other visitors and fill your stamp card
• Reach the community goal together, and catch the flash quests
• Follow the map, the agenda and the announcements

AFTER THE EVENT
• Keep your story of the event and share it
• Collect a stamp for every event in your event passport
• Watch your character grow: levels, achievements and items stay with you from event to event
• Come back for the daily challenge and the daily word

UP TO YOU
• Arabic and English, each in its own direction
• Choose your own username. The organizer never sees the phone number or email address you sign in with
• The app asks for the camera and for notifications only when it needs them
• Delete your account in the app at any time

For visitors from age 13. Points are earned by playing and cannot be bought. The organizer of each event provides its prizes and hands them over.
```

**Arabic**

```text max 4000 characters
مع Questify تصبح الفعالية مغامرة.

يعطيك المنظِّم رمزًا أو رابطًا. انضم، وأكمل المهام في أرجاء المكان، واجمع النقاط، وتابع الترتيب المباشر. ثم استبدل نقاطك بجوائز المنظِّم.

في الفعالية
• امسح الرموز عند الأجنحة، أو المس بطاقة NFC
• أجب عن الأسئلة والاستبيانات، وصوّت، وأرسل صورة أو إجابة قصيرة
• العب ألعابًا سريعة بين الأجنحة
• تعرّف على زوّار آخرين، واملأ بطاقة الأختام
• شارك في الهدف الجماعي، ولا تفوّت المهام المتاحة بوقت محدود
• تابع الخريطة والجدول والإعلانات

بعد الفعالية
• احتفظ بقصتك في الفعالية وشاركها
• اجمع ختمًا من كل فعالية في جواز الفعاليات
• شاهد شخصيتك تكبر: المستويات والإنجازات والعناصر تبقى معك من فعالية إلى أخرى
• العب كل يوم تحدي اليوم وكلمة اليوم

القرار لك
• بالعربية والإنجليزية
• اختر اسم المستخدم بنفسك. لا يرى المنظِّم رقم الجوال أو البريد الإلكتروني الذي تسجّل الدخول به
• لا يطلب التطبيق الكاميرا والإشعارات إلا عند الحاجة
• احذف حسابك من التطبيق متى شئت

للزوّار من عمر 13 سنة. تُكسب النقاط باللعب ولا تُباع. يقدّم منظِّم كل فعالية جوائزها ويسلّمها.
```

**Last sentence, add it at the end.**

| Store | English | Arabic |
|---|---|---|
| Apple | Apple is not a sponsor of any contest in the app. | ليست Apple راعية لأي مسابقة في التطبيق. |
| Google | Google is not a sponsor of any contest in the app. | ليست Google راعية لأي مسابقة في التطبيق. |

Photos need the photo database of the live server, which `docs/SERVER.md` tests. Without it, take "a photo" / «صورة» out of the second point.

## 3. Pictures

`scripts/store-pictures.mjs <captures> <out>` makes all of them from eight captures of the app for each language. The caption stands above the phone.

| # | Caption, English | Caption, Arabic | The screen to capture |
|---|---|---|---|
| 1 | Every event is an adventure | كل فعالية مغامرة | The event's "Home" with the next quest, some points and a place in the ranking |
| 2 | Follow the trail, light the lanterns | اتبع الدرب وأضئ الفوانيس | "Quests", about half of them done |
| 3 | Scan, answer, play, earn points | امسح وأجب والعب واكسب النقاط | The seal and the points of a quest just done |
| 4 | Quick games between the stands | ألعاب سريعة بين الأجنحة | A mini-game in the middle of a round |
| 5 | Climb the live ranking | تقدّم في الترتيب المباشر | The ranking with the winners' steps and the player's own row in light |
| 6 | Trade points for real prizes | استبدل نقاطك بجوائز حقيقية | "Rewards" with several prizes and their prices in points |
| 7 | Your character grows with every event | شخصيتك تكبر مع كل فعالية | "My locker" or "Profile" at level 3 with items |
| 8 | Take the evening home with you | احتفظ بذكرى أمسيتك | "Your story" after the event |

**State on 2026-12-25: made from the app as it is now**, all 66 pictures, from the example event with invented players and prizes. Every screen shows what its caption says; both stores refuse pictures that show something else
(Apple 2.3.3). When one of these eight screens changes before the first store build, take that one again.

**The margins of the phone:** take the captures with an iPhone's own margins (59 points above, 34 below; in Chromium `Emulation.setSafeAreaInsetsOverride`), so that nothing stands under the round corners.

**Before the captures:** no number, email or code of a real person; no "Pick a code (review only)"; no error; Western digits in the Arabic ones too; a clean status bar or none; the same data in both
languages.

## 4. Sizes

| Store | What | Size | How many | State |
|---|---|---|---|---|
| Apple | iPhone with Dynamic Island. **The required set** | 1206 x 2622 or 1179 x 2556 | 1 to 10 for each language; we use 8 | Made (`app-store-6.3`) |
| Apple | The largest iPhone | 1320 x 2868 | the same | Made (`app-store`) |
| Apple | iPad | none | | The app is for iPhone; an iPad runs it as it is |
| Google | Phone | 1080 x 2340 (each side 320 to 3840, the long one at most 2.3 times the short one) | 2 to 8; we use 8 | Made (`google-play`) |
| Google | Phone, for the shelves of recommended apps | 1080 x 1920 | at least 4; we use 8 | Made (`google-play-shelves`) |
| Google | Banner ("feature graphic") | 1024 x 500 | 1 for each language | Made |
| Google | Icon | 512 x 512, at most 1 MB | 1 | `play-icon.png`, made by `scripts/app-icons.mjs` |

PNG or JPEG without transparency; Google takes at most 8 MB a picture. Captions may cover at most a fifth of a picture (Google); ours cover about a tenth.

**Words for people who cannot see the pictures** (Google asks for them beside each picture):

| Field | Limit | English | Arabic |
|---|---|---|---|
| Picture 1 | 140 characters | `The home of an event: a drawn oasis town, the next quest, and your points` | `الصفحة الرئيسية للفعالية: بلدة واحة مرسومة، والمهمة التالية، ونقاطك` |
| Picture 2 | 140 characters | `The quests as a trail of lanterns; the finished ones are lit` | `المهام على شكل درب من الفوانيس، والمكتملة منها مضاءة` |
| Picture 3 | 140 characters | `The gold seal and the points of a quest just done` | `الختم الذهبي ونقاط مهمة اكتملت للتو` |
| Picture 4 | 140 characters | `A quick memory game with cards` | `لعبة ذاكرة سريعة بالبطاقات` |
| Picture 5 | 140 characters | `The live ranking with the first players and your own place` | `الترتيب المباشر: أوائل اللاعبين ومركزك بينهم` |
| Picture 6 | 140 characters | `The rewards shop with prizes and their prices in points` | `متجر الجوائز: الجوائز وأسعارها بالنقاط` |
| Picture 7 | 140 characters | `Your character with its level and the items it has earned` | `شخصيتك ومستواها والعناصر التي كسبتها` |
| Picture 8 | 140 characters | `Your story of the event, ready to share` | `قصتك في الفعالية، جاهزة للمشاركة` |
| Banner | 140 characters | `Questify: every event is an adventure. An oasis town at night with lit lanterns` | `Questify: كل فعالية مغامرة. بلدة واحة في الليل بفوانيس مضاءة` |

## 5. Addresses and the other fields

| Field | Value |
|---|---|
| Support URL (Apple) | `{{WEB_ORIGIN}}/en/contact`, Arabic `/ar/contact`. The page must show a real address, email or phone number first |
| Marketing URL (Apple, optional) | `{{WEB_ORIGIN}}/en` |
| Privacy policy | `{{WEB_ORIGIN}}/en/legal/privacy_policy`, Arabic `/ar/legal/privacy_policy` |
| Version number (Apple) | `1.0.2` |
| "What's New" (Apple) | Does not exist for a first version |
| Release notes (Google) | `play-review-notes.md` section 6 |
| Category, copyright, trader | `app-store-privacy-labels.md` section 4; `play-content-rating.md` section 5 |
| Version release (Apple) | "Manually release this version", so that the app appears on the day you choose |
| Film (App Preview, promo video) | None in the first version |
