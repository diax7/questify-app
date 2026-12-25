# Arabic glossary and copy rules

One word for one thing, in both languages. Decided on 2026-12-24 with the copy audit of every text (rulings R24 to R26 of the
finish program); it replaces the list of the T-808 sweep (2026-11-07). New texts take their words from here. The words marked
**confirm** are new and already in the product; the native reviewer reads them once more before the stores.

## How we write

- **Western digits only** (ADR-018), the Arabic comma «،» and question mark «؟».
- **Buttons.** In the player and operator app they are commands («احجز», «عدّل ملفك»); on the dashboard and the console they are
  nouns («حفظ», «إيقاف السؤال»). Everywhere nouns: إلغاء، إغلاق، رجوع، متابعة، تأكيد، إعادة المحاولة، تحديث، عرض الكل، عرض المزيد.
- **Titles.** The title of an empty, failed, finished or closed screen has no full stop («لا تذكارات بعد» / "No souvenirs yet"). A
  sentence has one.
- **Numbers.** The word first, then the number: «نقاط: 40». A number never stands before a noun, unless the text has every plural form
  (R26). From a thousand on it has its comma, in both languages: «100,000».
- **Plus sign.** U+200E stands before «+» in every Arabic text, written as the escape `\u200e`.
- **An event's own words** (`{questOne}`, `{playerMany}`, `{operatorMany}` …; ADR-058) stand after a colon, a verb, a preposition or لكل. They
  take no article, no adjective and no count. A sentence that cannot carry one is written without a noun.
- **An event's own word as a name.** Where the plural stands alone as the name of a page, a tab, a menu entry or a section it has its
  article, like the names beside it: «المهام», «اللاعبون», «المشغّلون», «الفئات». Arabic writes `{questHeading}` there, English `{questCap}`.
  One word an organizer chose gets «ال» as well («مستكشفون» → «المستكشفون»); a phrase («رواد الفضاء») stays as it was typed.
- **No «تم» + noun.** What the system did is a light passive («حُفظت التغييرات», «حُذف»); real completion is «اكتمل».
- **No «الخاص بك», «قم بـ», «يرجى», «بنجاح»**, and no «لديك» opening a notification.
- **Tanween spelled out** («لاحقًا», «أولًا»); one spelling a word: «تحقق», «تعذّر», «تخطي», «المنظِّم», «الجهة المنظِّمة».
- **Retry** in a sentence is «حاول مرة أخرى»; the button is «إعادة المحاولة».
- **The brand is "Questify"** in Latin letters (ADR-125), and so are iPhone, Android and App Store.
- **English:** contractions ("can't", "couldn't"), a straight apostrophe, American spelling ("color", "meters"), sentence case.

## Glossary

"Renamable" means an event can use its own word.

| Arabic | English | Never write | Native reviewer |
|---|---|---|---|
| الفعالية | event | الحدث | |
| المهمة | quest (renamable) | النشاط، landmark | |
| الفئة | category (renamable) | القسم | |
| تحدي اليوم | daily challenge | التحدي اليومي | |
| بطاقة أختام | stamp card: the quest type `passport` | جواز، passport | confirm |
| أسئلة | quiz: the quest type `quiz` | اختبار | confirm |
| النقاط | points (renamable) | العملة، كلمة العملة، currency word | |
| الرصيد | balance: what you can spend | | |
| نقاط الترتيب | ranking points: what your place is counted from | | |
| الخبرة، نقاط الخبرة; beside a number: XP | XP | «نقطة خبرة» after a number | |
| المستوى | level | | |
| الإنجاز، الدرجة | achievement, tier | الشارة، badge | |
| الترتيب | ranking: the list | leaderboard, board, standings | |
| المركز | rank, place: one person's number | المرتبة؛ «ترتيبك» for a number | |
| الجائزة | reward (redeemed in the shop), prize (won by rank) | القطعة، الغرض; "prize" for a shop reward | |
| المكافأة | bonus: extra points | "reward" for points; «مكافأة» for something you collect | |
| جائزة عينية، تجربة، جائزة رقمية | item, experience, digital reward | ملموسة، غرض، physical | |
| هدية | quest item: given for finishing a quest | جائزة مهمة | |
| الحجز | reserve | | |
| الاستبدال | redeem: in the shop and at the prize desk | الشراء، البيع، buy, sell | |
| الاستلام / التسليم | collect, pickup (player) / hand over (operator) | | |
| متجر الجوائز | rewards shop | | |
| مكتب الجوائز | prize desk | منصة الجوائز (a podium) | |
| الفائزون والنتائج | Winners and results (page) | الجوائز والنتائج | |
| رمزي | My QR | رمز My QR | |
| الرمز | code | الكود، الرمز المباشر، live code | |
| المسح | scan | مسح for erasing | |
| الحذف، الإزالة | delete: it is gone afterwards; remove: it comes off a list and still exists (a guest, an operator, a word) | مسح، محو، erase, wipe | |
| بطاقة NFC | NFC tag | ملصق، وسم، علامة | |
| قائمة المدعوين | guest list; one entry is a guest (مدعو) | الضيوف | |
| قائمة الاستبعاد | exclusion list | قائمة المنع، خارج الترتيب، Not ranked | |
| اللاعب | player (renamable) | المشارك، participant | |
| المشغّل | operator (renamable) | الطاقم، staff, crew | |
| وضع المشغّل | operator mode | وضع الطاقم، staff mode | |
| المنظِّم، الجهة المنظِّمة | organizer: the person, the organization | المنظمة | |
| فريق الفعالية | event team | staff | |
| فريق Questify | the Questify team | كويستفاي; the brand as a person («أوقفت Questify») | |
| لوحة التحكم، حساب لوحة التحكم | dashboard, dashboard account | موظف، staff account | |
| دور مشرف المنصة | platform admin role | | |
| لوحة Questify | Questify console | لوحة الإدارة | |
| الدرب | trail: the path on Quests | المسار (only the analytics funnel) | |
| الختم | seal: a finished quest | | |
| الختم | stamp: a step of a stamp card | | |
| جواز الفعاليات، ختم الفعالية | event passport (the lifetime page), event stamp | | confirm |
| السلسلة، سلسلة الأيام | streak | الاستمرار | |
| الخزانة | locker | | |
| التذكار | souvenir | | |
| القصة | story: your event in pictures | الملخّص، recap | |
| ملفي / حسابي | Profile (tab) / My account (page) | «حسابي» for the tab | confirm |
| الشاشة الكبيرة | big screen | | |
| المحطة | station | المحطة for a goal's milestone | |
| الكشك | kiosk: the tablet that scans by itself | | |
| الجناح | booth: an exhibitor's stand | الكشك | |
| المضاعفة، النقاط المضاعفة | boost, double points | | |
| الهدف الجماعي | community goal | مهمة للجميع، المجتمع، community quest | confirm |
| المرحلة | milestone of a goal | المحطة | |
| الهدف الختامي | last push: the goal before the finale | الدفعة الأخيرة | confirm |
| بوقت محدود | flash | خاطفة، timed | confirm |
| التصويت المباشر | live poll | الاستطلاع | |
| الاستبيان | survey | الاستطلاع | |
| الإجابة | answer (the player sends it), submission (the team reviews it) | المشاركة (it also means "sharing" and "taking part") | confirm |
| بانتظار المراجعة | waiting for review | قيد المراجعة | |
| الجدول | agenda | البرنامج، program | |
| أنواع الإشعارات | notification types | المواضيع، topics | |
| طلب المساعدة | help request | التذكرة، ticket | |
| الحالة | case (page: «نشاط مريب» / Flagged activity) | إشارة، flag | |
| البلاغ | report: a player reports someone | | |
| البروفة | rehearsal | التجربة (only an experience reward) | confirm |
| تأكيد النتائج | confirm results | اعتماد (kept for approving invitations) | |
| الحملة | campaign: a set of Questify quests | الموسم | |
| الموسم | season: the monthly ranking | | |
| تصميم الشاشات | screen layout | التخطيط | confirm |
| التغييرات | changes | مجموعات التغييرات، change sets | |
| لافتة | banner slide (home) | شريحة، بانر | |
| الجوال | phone (a number: رقم الجوال) | الهاتف | |
| البريد الإلكتروني | email | إيميل | |
| جارية | live: an event that is running | مباشرة | |
| إيقاف مؤقت / إيقاف | pause / suspend | «مؤقتًا» or "paused" for a suspension | |
| إلغاء الربط | unpair | revoke, for a device; مقترن | |
| تخطي | skip | تجاوز | |

**Allowed exceptions:** the map's "board"; the position of a question; «القطع» in the picture puzzle; «كبار الضيوف» as an example of a tag;
`community.measure.players` and `community.unlock.players` ("taking part"); «إرشادات المجتمع»; «مشاركة» for the share quest;
`joinField.ticketNumber`; «مباشرة» for live numbers and live moments; «رقم الهاتف» in contact fields; «تجريبي» for the App Review demo and
for a test code.

## Left for a human decision

1. **Lawyer: official contest rules** (`rules.*`, Q-131). `rules.claimLater` and `rules.claimBy` say «من منصة الجوائز»; the English says
   "prize desk". `rules.howWinners` still says "Not ranked".
2. **Lawyer: consent and privacy lines.** `optOut.done` and `marketing.saved` open with «تم»; the proposals and the other lines are in
   the words report of the finish program.
3. **Owner: the SMS brand** (ADR-125). `SMS_BRAND.ar` («كويستفاي»), the five SMS literals (`players/sign-in.ts`, `contact.ts` twice,
   `reauth.ts`, `deletion/deletion.ts`), the templates of migration 0127 and `console.messages.issue.brandMissing` still use the Arabic name.
   It goes with the sender name.
4. **Stays as it is:** «حقل» for a form field, «الافتراضي» for default, «يستغرق», «عندما». Correct and settled here.

## What was checked

**T-808 (2026-11-07).** All 5,144 message keys, the 407 error texts, the email and alert templates and the `ar.json` permission texts passed
mechanical scans: Eastern digits, empty or English-only Arabic, numbers and placeholders against the English, «تم», «قم بـ»,
«الخاص بك», «من أجل», «يرجى», «هناك», «بشكل», Latin punctuation, tanween, hamza, ta marbuta, term variants. The sweep read the
longer texts of all non-locked keys and every error text; the short labels were scanned only. 56 locked keys (legal, consent,
privacy, guidelines, deletion, opt-out, marketing, staff acceptance) were not edited.

**Copy audit (2026-12-24).** All 5,790 texts and the server's 407 error texts read in both languages against the table above. Its changes are
in the product, except the lawyer's lines above.
