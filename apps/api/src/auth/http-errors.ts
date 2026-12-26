import type { FastifyReply } from "fastify";
import { MESSAGES } from "@questify/shared";
import { HttpError, waitThen } from "#src/http-error";

type Details = Readonly<Record<string, unknown>>;

const make =
  (status: number, code: string, ar: string, en: string) =>
  (details: Details = {}): HttpError =>
    new HttpError(status, code, { ar, en }, details);

export const invalidCredentials = make(
  401,
  "invalid_credentials",
  "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  "The email or password isn't correct.",
);
export const invalidCode = make(401, "invalid_code", "الرمز غير صحيح.", "That code isn't correct.");
export const unauthenticated = make(
  401,
  "unauthenticated",
  "يلزم تسجيل الدخول.",
  "Sign in to continue.",
);
export const sessionExpired = make(
  401,
  "session_expired",
  "انتهت جلستك. سجّل الدخول من جديد.",
  "Your session has ended. Sign in again.",
);
export const csrfRejected = make(
  403,
  "csrf_rejected",
  "انتهت صلاحية الصفحة. حدّثها وحاول مرة أخرى.",
  "This page has expired. Refresh it and try again.",
);
export const challengeExpired = make(
  410,
  "challenge_expired",
  "انتهت صلاحية الرمز. ابدأ تسجيل الدخول من جديد.",
  "That code has expired. Start signing in again.",
);
export const tooManyAttempts = make(
  429,
  "too_many_attempts",
  "محاولات كثيرة. حاول مرة أخرى لاحقًا.",
  "Too many attempts. Try again later.",
);
export const tooManyChallenges = make(
  429,
  "too_many_challenges",
  "طلبات كثيرة لرموز الدخول. حاول مرة أخرى لاحقًا.",
  "Too many sign-in codes were requested. Try again later.",
);
export const resendTooSoon = make(
  429,
  "resend_too_soon",
  "انتظر قليلًا قبل طلب رمز جديد.",
  "Wait a moment before asking for a new code.",
);
/** The answer to a request that has to wait: `retry-after`, and the seconds in the body. */
export function waitRefused(
  reply: FastifyReply,
  wait: Readonly<{ kind: "throttled" | "resend_too_soon"; retryAfterSeconds: number }>,
): HttpError {
  const { kind, retryAfterSeconds } = wait;
  waitThen(reply, retryAfterSeconds);
  return kind === "throttled"
    ? tooManyAttempts({ retryAfterSeconds })
    : resendTooSoon({ retryAfterSeconds });
}
export const resendLimit = make(
  429,
  "resend_limit",
  "وصلت إلى الحد الأقصى لإعادة الإرسال. ابدأ من جديد.",
  "You have used all resends. Start signing in again.",
);
export const exportRunning = make(
  429,
  "export_running",
  "يجري تصدير لهذه الفعالية الآن. انتظر حتى ينتهي.",
  "An export of this event is already running. Wait for it to finish.",
);
export const tooManyExports = make(
  429,
  "too_many_exports",
  "طلبات تصدير كثيرة. حاول مرة أخرى بعد قليل.",
  "Too many exports. Try again shortly.",
);
export const busy = make(
  503,
  "busy",
  "الخدمة مشغولة. حاول بعد لحظات.",
  "The service is busy. Try again in a moment.",
);
export const emailUnavailable = make(
  503,
  "email_unavailable",
  "تعذّر إرسال البريد الإلكتروني. حاول مرة أخرى بعد قليل.",
  "We couldn't send the email. Try again shortly.",
);
export const invalidRequest = make(
  400,
  "invalid_request",
  "راجع ما أدخلته وحاول مرة أخرى.",
  "Check what you entered and try again.",
);
export const notFound = make(404, "not_found", "لم نجد ما تبحث عنه.", "We couldn't find that.");
/**
 * The same answer as `notFound`, for a central check that refuses access (another organizer's door, the console to a
 * non-admin): the caller cannot tell it from absence, and the server logs it as `authz.denied` (ADR-703).
 */
export const hiddenNotFound = (reason?: string): HttpError =>
  new HttpError(
    404,
    "not_found",
    { ar: "لم نجد ما تبحث عنه.", en: "We couldn't find that." },
    {},
    reason === undefined ? { denied: true } : { denied: true, reason },
  );
export const weakPassword = make(
  422,
  "weak_password",
  "اختر كلمة مرور أقوى.",
  "Choose a stronger password.",
);
export const resetLinkInvalid = make(
  410,
  "reset_link_invalid",
  "انتهت صلاحية الرابط أو استُخدم من قبل. اطلب رابطًا جديدًا.",
  "This link has expired or was already used. Ask for a new one.",
);
export const currentPasswordWrong = make(
  403,
  "current_password_wrong",
  "كلمة المرور الحالية غير صحيحة.",
  "Your current password isn't correct.",
);
export const breachCheckUnavailable = make(
  503,
  "breach_check_unavailable",
  "تعذّر فحص كلمة المرور الآن. حاول بعد قليل.",
  "We couldn't check the password right now. Try again shortly.",
);
export const ownerOnly = make(
  403,
  "owner_only",
  "هذا الإجراء لمالك الجهة المنظِّمة فقط.",
  "Only the organizer's owner can do this.",
);
export const acceptanceRequired = make(
  422,
  "acceptance_required",
  "وافق على شروط المنظِّمين واتفاقية معالجة البيانات وقواعد المحتوى للمتابعة.",
  "Accept the organizer terms, the data processing agreement and the content rules to continue.",
);
export const invalidOrganizerName = make(
  422,
  "invalid_organizer_name",
  "اكتب اسم الجهة المنظِّمة كما يعرفه الناس، دون روابط أو عناوين بريد.",
  "Write the organizer's name as people know it, without links or email addresses.",
);
export const ownerRequired = make(
  409,
  "owner_required",
  "لكل جهة منظِّمة مالك واحد. انقل الملكية أولًا.",
  "An organizer always has one owner. Transfer ownership first.",
);
export const alreadyMember = make(
  409,
  "already_member",
  "هذا الشخص عضو في الفريق من قبل.",
  "This person is already on the team.",
);
export const inviteInvalid = make(
  410,
  "invite_invalid",
  "انتهت صلاحية الدعوة أو استُخدمت من قبل. اطلب دعوة جديدة.",
  "This invite has expired or was already used. Ask for a new one.",
);
export const inviteOtherAccount = make(
  403,
  "invite_other_account",
  "أُرسلت هذه الدعوة إلى بريد آخر. سجّل الدخول بالحساب الذي وصلته الدعوة.",
  "This invite was sent to another email. Sign in with the account it was sent to.",
);
export const signInToAccept = make(
  409,
  "sign_in_to_accept",
  "لهذا البريد حساب. سجّل الدخول ثم اقبل الدعوة.",
  "This email has an account. Sign in, then accept the invite.",
);
export const mailCap = make(
  429,
  "mail_cap",
  "وصلنا إلى حد الرسائل لهذا اليوم. حاول غدًا.",
  "We have reached today's email limit. Try again tomorrow.",
);
export const invalidScope = make(
  422,
  "invalid_scope",
  "اختر فعالية واحدة على الأقل من فعاليات هذه الجهة.",
  "Choose at least one of this organizer's events.",
);
export const inviteSelf = make(
  422,
  "invite_self",
  "لا يمكنك دعوة نفسك.",
  "You can't invite yourself.",
);
export const invitesPendingFull = make(
  409,
  "invites_pending_full",
  "لديك 20 دعوة بانتظار القبول. ألغِ دعوة قبل إرسال أخرى.",
  "You have 20 invites waiting. Cancel one before sending another.",
);
export const invalidEvent = make(
  422,
  "invalid_event",
  "راجع بيانات الفعالية: إحدى القيم غير صالحة.",
  "Check the event's details: one value isn't valid.",
);
export const invalidTerms = make(
  422,
  "invalid_terms",
  "راجع كلمات الفعالية: إحدى القيم غير صالحة.",
  "Check the event's words: one value isn't valid.",
);
export const invalidTexts = make(
  422,
  "invalid_texts",
  "راجع التسميات: إحداها غير صالحة.",
  "Check the labels: one of them isn't valid.",
);
export const invalidTranslation = make(
  422,
  "invalid_translation",
  "لا يمكن حفظ هذا النص: راجع المتغيرات بين الأقواس.",
  "This text can't be saved: check the placeholders in braces.",
);
export const textLocked = make(
  422,
  "text_locked",
  "هذا نص قانوني أو نص موافقة، ويتغيّر مع إصدار جديد من التطبيق.",
  "This is legal or consent wording; it changes with a release.",
);
export const invalidBranding = make(
  422,
  "invalid_branding",
  "اختر لونًا من القائمة.",
  "Pick a color from the list.",
);
export const invalidLayout = make(
  422,
  "invalid_layout",
  "راجع تصميم الشاشات: أحد العناصر غير صالح.",
  "Check the screen layout: one item isn't valid.",
);
export const layoutItemProtected = make(
  422,
  "layout_item_protected",
  "هذا العنصر يظهر دائمًا ولا يمكن إخفاؤه.",
  "This item is always shown and can't be hidden.",
);
export const eventArchived = make(
  409,
  "event_archived",
  "الفعالية مؤرشفة، فلا يمكن تعديلها.",
  "The event is archived, so it can't change.",
);
export const eventTimesLocked = make(
  409,
  "event_times_locked",
  "لا يمكن تغيير هذه الأوقات الآن: بدأت الفعالية أو انتهت.",
  "These times can no longer change: the event has started or ended.",
);
export const eventCityLocked = make(
  409,
  "city_locked",
  "لا يمكن تغيير مدينة الفعالية بعد أن تبدأ.",
  "The event's city can no longer change: the event has started.",
);
export const invalidQuestify = make(
  422,
  "invalid_questify",
  "راجع بيانات المهمة أو الحملة: إحدى القيم غير صالحة.",
  "Check the quest or campaign details: one value isn't valid.",
);
export const questifyConflict = make(
  409,
  "questify_conflict",
  "لا يمكن إجراء هذا التغيير الآن. راجع حالة المهمة أو الحملة.",
  "This change isn't possible now. Check the quest or campaign's status.",
);
export const invalidPreferences = make(
  422,
  "invalid_preferences",
  "راجع المدينة أو الاهتمامات: إحدى القيم غير صالحة.",
  "Check your city or interests: one value isn't valid.",
);
export const invalidPushDevice = make(
  422,
  "invalid_push_device",
  "تعذّر تفعيل الإشعارات على هذا الجهاز. حاول مرة أخرى.",
  "Couldn't turn on notifications on this device. Try again.",
);
export const consentTextOutdated = make(
  409,
  "consent_text_outdated",
  "تغيّر نص الموافقة. حدّث التطبيق ثم أعد المحاولة.",
  "The consent wording has changed. Update the app and try again.",
);
export const consentAge = make(
  403,
  "consent_age",
  "لا يمكن تفعيل الرسائل الترويجية لهذا الحساب.",
  "Promotional messages can't be turned on for this account.",
);
export const invalidOptOut = make(
  400,
  "invalid_opt_out",
  "رابط إلغاء الاشتراك غير صالح.",
  "This opt-out link isn't valid.",
);
/** One answer for a malformed key: the conventions' format check and a door that needs a UUID key. */
export const idempotencyKeyInvalid = make(
  400,
  "idempotency_key_invalid",
  "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
  "That didn't go through. Refresh the page and try again.",
);
export const eventNotDraft = make(
  409,
  "event_not_draft",
  "يمكن حذف المسودات فقط. الفعالية المفعّلة تبقى في السجل.",
  "Only drafts can be deleted. An activated event stays on record.",
);
export const eventNotEmpty = make(
  409,
  "event_not_empty",
  "القالب يبدأ فعالية فارغة فقط، وفي هذه الفعالية محتوى.",
  "A template can only start an empty event, and this one already has content.",
);
export const eventNotLive = make(
  409,
  "event_not_live",
  "يمكن إنهاء الفعالية مبكرًا أثناء سيرها فقط.",
  "Only a live event can be ended early.",
);
export const scopeLimited = make(
  403,
  "scope_limited",
  "أنت محدود بفعاليات مختارة، فلا يمكنك إنشاء فعالية جديدة.",
  "You are limited to chosen events, so you can't create a new one.",
);
export const confirmRequired = make(
  409,
  "confirm_required",
  "الفعالية جارية: يظهر هذا التغيير فورًا. أكّد للمتابعة.",
  "The event is live: this change shows at once. Confirm to go ahead.",
);
export const eventClosed = make(
  409,
  "event_closed",
  "انتهت الفعالية، فلا يمكن تغيير هذا.",
  "The event has ended, so this can't change.",
);
export const invalidQuest = make(
  422,
  "invalid_quest",
  "راجع البيانات: إحدى القيم غير صالحة.",
  "Check the details: one value isn't valid.",
);
export const invalidCategory = make(
  422,
  "invalid_category",
  "راجع البيانات: إحدى القيم غير صالحة.",
  "Check the details: one value isn't valid.",
);
export const limitReached = make(
  409,
  "limit_reached",
  "بلغت الفعالية الحد الأقصى من هذا النوع. أزل واحدًا لتضيف غيره.",
  "This event has reached its limit for these. Remove one to add another.",
);
export const orderStale = make(
  409,
  "order_stale",
  "تغيّر الترتيب أثناء عملك. أعد التحميل وحاول مرة أخرى.",
  "The order changed while you worked. Reload and try again.",
);
export const lastCategory = make(
  409,
  "last_category",
  "لا يمكن حذف الأخير: تحتاج الفعالية إلى واحد على الأقل.",
  "The last one can't be deleted: an event needs at least one.",
);
export const categoryInUse = make(
  409,
  "category_in_use",
  "يُفتح محتوى آخر بعد إكمال هذا. غيّر ذلك أولًا.",
  "Something else unlocks after this one. Change that first.",
);
export const categoryNotEmpty = make(
  409,
  "category_not_empty",
  "هذا ليس فارغًا. اختر نقل ما بداخله أو حذفه.",
  "This one isn't empty. Choose to move what's inside or delete it.",
);
export const questNotOpen = make(
  403,
  "quest_not_open",
  "هذا غير متاح الآن.",
  "This isn't open right now.",
);
export const enrollmentInactive = make(
  403,
  "enrollment_inactive",
  "لا يمكنك المشاركة في هذه الفعالية الآن.",
  "You can't take part in this event right now.",
);
export const alreadyCompleted = make(
  409,
  "already_completed",
  "سبق أن أنجزت هذا.",
  "You've already done this.",
);
export const questCodeInvalid = make(
  422,
  "invalid_code",
  "هذا الرمز لا يعمل هنا. تحقق منه وحاول مرة أخرى.",
  "This code doesn't work here. Check it and try again.",
);
export const idempotencyKeyReused = make(
  422,
  "idempotency_key_reused",
  "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
  "That didn't go through. Refresh the page and try again.",
);
export const hasCompletions = make(
  409,
  "has_completions",
  "أُنجز هذا من قبل، فتبقى نقاطه. أخفِه بدلًا من حذفه.",
  "This was already completed, so its points stay. Hide it instead of deleting it.",
);
export const stepInUse = make(
  409,
  "step_in_use",
  "خُتمت هذه الخطوة من قبل، فلا يمكن حذفها. غيّر اسمها بدلًا من ذلك.",
  "This step was already stamped, so it can't be deleted. Rename it instead.",
);
export const phoneNotSupported = make(
  422,
  "phone_not_supported",
  "نرسل الرمز إلى أرقام الجوال السعودية فقط. استخدم بريدك الإلكتروني بدلًا منه.",
  "Codes go to Saudi mobile numbers only. Use your email instead.",
);
export const smsUnavailable = make(
  503,
  "sms_unavailable",
  "تعذّر إرسال الرسالة الآن. استخدم بريدك الإلكتروني بدلًا منها.",
  "We couldn't send the text right now. Use your email instead.",
);
export const accountBanned = make(
  403,
  "account_banned",
  "حسابك موقوف. تواصل مع فريق Questify إن كنت ترى أنه خطأ.",
  "Your account is suspended. Contact the Questify team if you think this is a mistake.",
);
export const signupExpired = make(
  410,
  "signup_expired",
  "انتهى هذا التسجيل. ابدأ من جديد برمز جديد.",
  "This sign-up has ended. Start again with a new code.",
);
export const tooYoung = make(
  422,
  "too_young",
  "يجب أن يكون عمرك 13 سنة أو أكثر لإنشاء حساب.",
  "You need to be 13 or older to create an account.",
);
export const invalidBirthYear = make(
  422,
  "invalid_birth_year",
  "أدخل سنة ميلاد صحيحة.",
  "Enter a valid birth year.",
);
export const invalidUsername = make(
  422,
  "invalid_username",
  "اختر اسم مستخدم من 3 إلى 30 حرفًا أو رقمًا أو _ بالعربية أو الإنجليزية.",
  "Choose a username of 3 to 30 letters, digits or _, in Arabic or English.",
);
export const usernameTaken = make(
  409,
  "username_taken",
  "اسم المستخدم هذا محجوز. جرّب اسمًا آخر.",
  "That username is taken. Try another.",
);
export const contactTaken = make(
  409,
  "contact_taken",
  "لهذا الرقم أو البريد حساب الآن. سجّل الدخول من جديد.",
  "This number or email has an account now. Sign in again.",
);
export const notEnrolled = make(
  403,
  "not_enrolled",
  "انضم إلى الفعالية لتشارك فيها.",
  "Join the event to take part.",
);
export const rankingOff = make(
  404,
  "ranking_off",
  "الترتيب مخفي في هذه الفعالية.",
  "The ranking is hidden for this event.",
);
/** The Questify-wide ranking while its platform switch is off (T-408, ADR-322). */
export const questifyRankingOff = make(
  404,
  "ranking_off",
  "ترتيب Questify غير متاح الآن.",
  "The Questify ranking isn't available right now.",
);
export const todayRankingOff = make(
  404,
  "today_ranking_off",
  "لا يوجد ترتيب اليوم في هذه الفعالية الآن.",
  "This event has no today's ranking right now.",
);
export const usernameBlocked = make(
  422,
  "username_blocked",
  "لا يمكن استخدام اسم المستخدم هذا. اختر اسمًا آخر.",
  "That username can't be used. Choose another.",
);
export const usernameChangesOff = make(
  403,
  "username_changes_off",
  "تغيير اسم المستخدم متوقف حاليًا.",
  "Username changes are paused for now.",
);
export const usernameTooSoon = make(
  429,
  "username_too_soon",
  "غيّرت اسم المستخدم مؤخرًا. يمكنك تغييره مرة أخرى لاحقًا.",
  "You changed your username recently. You can change it again later.",
);
export const playerAcceptanceRequired = make(
  422,
  "acceptance_required",
  "وافق على شروط الاستخدام وسياسة الخصوصية للمتابعة.",
  "Accept the terms of use and the privacy policy to continue.",
);
export const legalAcceptanceRequired = make(
  403,
  "legal_acceptance_required",
  "صدر إصدار جديد من شروط الاستخدام أو سياسة الخصوصية. وافق عليه للمتابعة.",
  "A new version of the terms of use or the privacy policy is out. Accept it to continue.",
);
export const eventEnded = make(
  409,
  "event_ended",
  "انتهت هذه الفعالية، فلا يمكن الانضمام إليها.",
  "This event has ended, so it can't be joined.",
);
export const joinMethodOff = make(
  403,
  "join_method_off",
  "لا تقبل هذه الفعالية الانضمام بهذه الطريقة. اسأل منظِّمها.",
  "This event doesn't take joins this way. Ask its organizer.",
);
export const joinNotAllowed = make(
  403,
  "join_not_allowed",
  "لا يمكنك الانضمام إلى هذه الفعالية.",
  "You can't join this event.",
);
export const joinCardStale = make(
  422,
  "card_version_stale",
  "تغيّرت بطاقة الانضمام. راجعها ثم انضم.",
  "The join card has changed. Read it again, then join.",
);
export const membershipPending = make(
  403,
  "membership_pending",
  "طلب انضمامك بانتظار موافقة المنظِّم.",
  "Your request to join is waiting for the organizer's approval.",
);
export const membersOnly = make(
  403,
  "members_only",
  "لا يرى هذا إلا أعضاء الفعالية.",
  "Only this event's members can see this.",
);
export const banNotAllowed = make(
  409,
  "ban_not_allowed",
  "هذا الشخص ليس في الفعالية الآن: أُزيل أو غادر أو ينتظر قبول طلبه، فلا يمكن حظره أو رفع الحظر عنه.",
  "This person isn't in the event now (removed, left, or waiting on a join request), so they can't be banned or unbanned.",
);
export const invalidExclusion = make(
  422,
  "invalid_exclusion",
  "أدخل رقم جوال سعوديًا أو نطاق بريد مثل company.com.",
  "Enter a Saudi mobile number or an email domain such as company.com.",
);
export const exclusionListFull = make(
  409,
  "exclusion_list_full",
  "قائمة الاستبعاد ممتلئة (500 إدخال). احذف إدخالًا ثم أضف غيره.",
  "The exclusion list is full (500 entries). Remove one, then add another.",
);
export const cannotLeave = make(
  409,
  "cannot_leave",
  "لا يمكنك مغادرة هذه الفعالية.",
  "You can't leave this event.",
);
export const contactCodeWrong = make(
  422,
  "invalid_code",
  "الرمز غير صحيح.",
  "That code isn't correct.",
);
export const contactInUse = make(
  409,
  "contact_in_use",
  "هذا الرقم أو البريد مرتبط بحساب آخر، فلا يمكن إضافته إلى حسابك.",
  "This number or email belongs to another account, so it can't be added to yours.",
);
export const contactLocked = make(
  409,
  "contact_locked",
  "لا يمكن تغيير رقم الجوال لهذا الحساب التجريبي.",
  "This demo account's phone number can't be changed.",
);
export const reviewDemoLocked = make(
  409,
  "review_demo_locked",
  "فعالية العرض التجريبي تبقى جارية وعامة وبلا حد للاعبين.",
  "The review demo event stays live, public and without a player limit.",
);
export const reviewDemoExists = make(
  409,
  "review_demo_exists",
  "العرض التجريبي للمراجعة موجود بالفعل.",
  "The review demo already exists.",
);
export const reviewDemoContactHeld = make(
  409,
  "contact_held",
  "هذا الرقم مرتبط بحساب لاعب، فلا يصلح رقمًا للمراجع.",
  "This number belongs to a player's account, so it can't be the reviewer number.",
);
export const reviewDemoStale = make(
  409,
  "review_demo_stale",
  "تغيّر العرض التجريبي للتو. حدّث الصفحة وحاول مرة أخرى.",
  "The review demo just changed. Refresh the page and try again.",
);
export const invalidReviewDemo = make(
  422,
  "invalid_review_demo",
  "راجع بيانات العرض التجريبي: إحدى القيم غير صالحة.",
  "Check the review demo's details: one value isn't valid.",
);
export const contactUnchanged = make(
  409,
  "contact_unchanged",
  "هذا الرقم أو البريد مرتبط بحسابك بالفعل.",
  "This number or email is already on your account.",
);
export const invalidReward = make(
  422,
  "invalid_reward",
  "راجع بيانات الجائزة: إحدى القيم غير صالحة.",
  "Check the reward's details: one value isn't valid.",
);
export const stockFromCodes = make(
  409,
  "stock_from_codes",
  "كمية الجائزة الرقمية هي عدد رموزها، فأضف رموزًا لزيادتها.",
  "A digital reward's stock is its codes: add codes to raise it.",
);
export const notDigital = make(
  409,
  "not_digital",
  "تُضاف الرموز إلى الجوائز الرقمية فقط.",
  "Codes can be added to digital rewards only.",
);
export const tooManyCodes = make(
  422,
  "too_many_codes",
  "تتجاوز هذه الرموز الحد الأقصى للجائزة (100,000 رمز).",
  "These codes would take the reward over its limit of 100,000 codes.",
);
export const settingLocked = make(
  409,
  "setting_locked",
  "لا يمكن تغيير هذا الإعداد بعد بدء الفعالية.",
  "This setting can't change once the event has started.",
);
export const stockBelowReserved = make(
  409,
  "stock_below_reserved",
  "لا يمكن أن تقل الكمية عن المحجوز منها والمُسلَّم.",
  "The stock can't be lower than the units already reserved or handed over.",
);
export const shopClosed = make(
  403,
  "shop_closed",
  "متجر الجوائز مغلق الآن.",
  "The rewards shop is closed right now.",
);
/** The days after the end cannot change this way (T-410, ADR-336): `reason` closed or shorter. */
export const shopWindowLocked = make(
  409,
  "shop_window_locked",
  "بعد نهاية الفعالية يمكن زيادة أيام بقاء المتجر فقط، ولا يمكن تغييرها بعد إغلاقه.",
  "After the event ends, the shop can only stay open longer, and its days can't change once it has closed.",
);
export const rewardNotOpen = make(
  403,
  "reward_not_open",
  "هذه الجائزة غير متاحة الآن.",
  "This reward isn't available right now.",
);
export const soldOut = make(409, "sold_out", "نفدت هذه الجائزة.", "This reward is sold out.");
export const rewardLimitReached = make(
  409,
  "reward_limit_reached",
  "وصلت إلى الحد المسموح من هذه الجائزة.",
  "You have reached the limit for this reward.",
);
export const notEnoughBalance = make(
  422,
  "not_enough_balance",
  "رصيدك لا يكفي لهذه الجائزة.",
  "Your balance isn't enough for this reward.",
);
export const reservationEnded = make(
  409,
  "reservation_ended",
  "انتهى هذا الحجز، فلا يمكن إلغاؤه.",
  "This reservation has ended, so it can't be canceled.",
);
export const inviteNotFound = make(
  404,
  "invite_not_found",
  "هذا الرمز غير صالح أو أُلغي.",
  "This code isn't valid or was canceled.",
);
export const inviteUsed = make(
  409,
  "invite_used",
  "استُخدم هذا الرمز من قبل.",
  "This code has already been used.",
);
export const inviteExpired = make(
  409,
  "invite_expired",
  "انتهت صلاحية هذا الرمز.",
  "This code has expired.",
);
export const inviteEmailMismatch = make(
  403,
  "invite_email_mismatch",
  "هذه الدعوة لبريد إلكتروني آخر. سجّل الدخول بالبريد الذي وصلته الدعوة، أو أضفه إلى حسابك.",
  "This invite is for another email. Sign in with the email that received it, or add it to your account.",
);
export const alreadyOperator = make(
  409,
  "already_operator",
  "أنت في فريق هذه الفعالية بالفعل.",
  "You're already on this event's team.",
);
export const notOperator = make(
  403,
  "not_operator",
  "لم تعد في فريق هذه الفعالية.",
  "You're no longer on this event's team.",
);
export const operatorInvitesFull = make(
  409,
  "operator_invites_full",
  "في الفعالية 500 رمز مفتوح. ألغِ بعضها أولًا.",
  "This event has 500 open codes. Cancel some first.",
);
export const invalidOperator = make(
  422,
  "invalid_operator",
  "راجع البيانات وحاول مرة أخرى.",
  "Check the details and try again.",
);
export const tooManyResets = make(
  429,
  "too_many_resets",
  "غيّرت رمزك 5 مرات اليوم. حاول غدًا.",
  "You changed your code 5 times today. Try again tomorrow.",
);
export const operatorPlayOff = make(
  403,
  "operator_play_off",
  "لم يسمح لك المنظِّم باللعب في هذه الفعالية.",
  "The organizer hasn't allowed you to play this event.",
);
export const eventFull = make(
  409,
  "event_full",
  "اكتمل العدد في هذه الفعالية.",
  "This event is full.",
);
export const alreadyActivated = make(
  409,
  "already_activated",
  "الفعالية مفعّلة من قبل.",
  "This event is already activated.",
);
export const noPendingRequest = make(
  409,
  "no_pending_request",
  "لا يوجد طلب تفعيل بانتظار القرار لهذه الفعالية.",
  "This event has no activation request waiting.",
);
export const notActivated = make(
  409,
  "not_activated",
  "لم تُفعَّل الفعالية بعد.",
  "This event isn't activated yet.",
);
export const activationIncomplete = make(
  422,
  "activation_incomplete",
  "أكمل بيانات الفعالية الناقصة، ثم اطلب التفعيل.",
  "Complete the missing event details, then request activation.",
);
export const invalidLimit = make(
  422,
  "invalid_limit",
  "الحد غير صالح: بلا حد، أو عدد صحيح من 1 إلى 1,000,000.",
  "The limit isn't valid: none, or a whole number from 1 to 1,000,000.",
);
export const unknownAddon = make(
  422,
  "unknown_addon",
  "هذه الإضافة غير موجودة في التطبيق.",
  "This add-on doesn't exist in the app.",
);
export const invalidJoinAnswers = make(
  422,
  "invalid_join_answers",
  "أجب عن أسئلة الانضمام المطلوبة.",
  "Answer the questions this event needs.",
);
/**
 * A Full name answer holds a word from the username lists (ADR-817). The same code as any other refused answer, so a
 * client points at the field and shows this text.
 */
export const joinNameRefused = make(
  422,
  "invalid_join_answers",
  "لا يمكن استخدام هذا الاسم. أدخل اسمًا آخر.",
  "That name can't be used. Enter another name.",
);
export const joinInviteOnly = make(
  403,
  "join_invite_only",
  "الانضمام إلى هذه الفعالية بدعوة فقط.",
  "This event is by invitation only.",
);

/** A domain or an address in an Arabic sentence, held left to right: without it the "@" stands behind the domain. */
const leftToRight = (text: string): string => `\u2066${text}\u2069`;

/** FR-135: the refusal names the domains the event takes, in both languages. */
export const joinDomainRequired = (domains: readonly string[]): HttpError =>
  new HttpError(
    403,
    "join_domain_required",
    {
      ar: `تقبل هذه الفعالية بريدًا مؤكَّدًا على: ${domains.map((d) => leftToRight(`@${d}`)).join("، ")}`,
      en: `This event takes a verified email at: ${domains.map((d) => `@${d}`).join(", ")}`,
    },
    { domains },
  );
export const joinFieldsChanged = make(
  409,
  "join_fields_changed",
  "غيّر شخص آخر أسئلة الانضمام. حدّث الصفحة ثم احفظ.",
  "Someone else changed the questions when joining. Reload, then save.",
);
export const joinFieldInUse = make(
  409,
  "join_field_in_use",
  "لا يمكن حذف هذا السؤال أو هذا الخيار: تستخدمه إجابات وصلت أو قواعد «من يرى ماذا».",
  "This question or option can't go: answers already sent or a “Who sees what” rule use it.",
);
export const nameDisplayLocked = make(
  409,
  "name_display_locked",
  "لا يمكن توسيع من يرى الأسماء الكاملة: انضم أشخاص لم يُخبَروا بذلك. يمكنك التضييق فقط.",
  "Who sees full names can't be widened: people joined without being told. You can only narrow it.",
);
export const fullNameFieldInUse = make(
  409,
  "full_name_field_in_use",
  "لا يمكن حذف سؤال «الاسم الكامل» ما دامت الأسماء الكاملة تظهر. اختر «اسم المستخدم» في «كيف تظهر الأسماء» أولًا.",
  "The question Full name can't go while full names are shown. Choose Username under How names appear first.",
);
export const nameDisplayNeedsField = make(
  422,
  "name_display_needs_full_name",
  "أضف سؤال «الاسم الكامل» إلى أسئلة الانضمام قبل إظهار الأسماء الكاملة.",
  "Add the question Full name before showing full names.",
);
export const invalidAudience = make(
  422,
  "invalid_audience",
  "هذه القاعدة غير صالحة. اختر حقلًا بخيارات وخيارًا واحدًا على الأقل، أو وسمًا واحدًا على الأقل.",
  "This rule isn't valid. Choose a field with options and at least one option, or at least one tag.",
);
export const guestListFull = make(
  409,
  "guest_list_full",
  "تتجاوز هذه القائمة الحد الأقصى (10,000 مدعو). احذف من لا تحتاجهم ثم أضفها.",
  "This would take the guest list over its limit of 10,000 people. Remove the ones you no longer need, then add it.",
);
export const deskNeeded = make(
  409,
  "desk_needed",
  "حدّد مكان مكتب الجوائز قبل إضافة جوائز تُستلم منه.",
  "Set the prize desk's place before adding rewards picked up there.",
);
export const deskClosed = make(
  403,
  "desk_closed",
  "مكتب الجوائز مغلق الآن.",
  "The prize desk is closed right now.",
);
export const abilityOff = make(
  403,
  "ability_off",
  "أوقف المنظِّم هذه الصلاحية لك.",
  "The organizer turned this off for you.",
);
export const notReady = make(
  409,
  "not_ready",
  "يجب الضغط على «اعرض رمزي» في بطاقة الاستلام أولًا.",
  "Show my QR has to be tapped on the pickup pass first.",
);
export const selfHandover = make(
  409,
  "self_handover",
  "لا يمكنك تسليم جائزتك أو إلغاؤها بنفسك.",
  "You can't hand over or cancel your own reward.",
);
export const handoverMode = make(
  409,
  "handover_mode",
  "تغيّرت طريقة تأكيد الاستلام في هذه الفعالية. حدّث الصفحة.",
  "This event confirms pickups another way now. Refresh and try again.",
);
export const offerGone = make(
  409,
  "offer_gone",
  "انتهى عرض التسليم. اطلب من المكتب إعادة المحاولة.",
  "The handover offer has ended. Ask the desk to try again.",
);
/** Reservation is off: a desk reward is redeemed at the prize desk (T-612). */
export const reservationOff = make(
  403,
  "reservation_off",
  "تُستبدل هذه الجائزة من مكتب الجوائز.",
  "Redeem this reward at the prize desk.",
);
/** The event reserves prizes in the app, so the desk does not sell (T-612). */
export const reservationOn = make(
  409,
  "reservation_on",
  "تُحجز الجوائز من التطبيق في هذه الفعالية.",
  "Rewards are reserved in the app at this event.",
);
export const deskBusy = make(
  409,
  "desk_busy",
  "يتولّى مكتب آخر هذا الطلب الآن.",
  "Another desk is handling this now.",
);
export const priceChanged = make(
  409,
  "price_changed",
  "تغيّر سعر الجائزة. اطلب من المكتب عرضها من جديد.",
  "The reward's price changed. Ask the desk to offer it again.",
);
/** The same for a player who reserves in the app: the new price is theirs to look at, not the desk's to offer. */
export const shopPriceChanged = make(
  409,
  "price_changed",
  "تغيّر سعر الجائزة. راجع السعر الجديد ثم حاول مرة أخرى.",
  "The reward's price changed. Check the new price, then try again.",
);
export const saleGone = make(
  410,
  "sale_gone",
  "انتهى العرض. اطلب من المكتب إعادة المحاولة.",
  "The offer has ended. Ask the desk to try again.",
);
export const notDeskReward = make(
  422,
  "not_desk_reward",
  "الجوائز الرقمية تُستبدل من التطبيق.",
  "Digital rewards are redeemed in the app.",
);
export const overCap = make(
  409,
  "over_cap",
  "هذا أكثر من الحد المسموح للمنح اليدوي.",
  "This is over the manual award limit.",
);
export const selfAward = make(
  403,
  "self_award",
  "لا يمكنك منح النقاط لنفسك.",
  "You can't award points to yourself.",
);
export const reasonRequired = make(
  400,
  "reason_required",
  "اكتب سببًا من 1 إلى 300 حرف.",
  "Enter a reason of 1 to 300 characters.",
);
export const alreadyRemoved = make(
  409,
  "already_removed",
  "أُزيلت هذه النقاط من قبل.",
  "These points were already removed.",
);
export const openReservation = make(
  409,
  "open_reservation",
  "ألغِ الحجز المفتوح أولًا.",
  "Cancel the open reservation first.",
);
export const notRemovable = make(
  422,
  "not_removable",
  "يمكن إزالة النقاط الممنوحة فقط.",
  "Only awarded points can be removed.",
);
export const removalClosed = make(
  409,
  "removal_closed",
  "يمكن إزالة النقاط أثناء الفعالية أو بعد انتهائها فقط.",
  "Points can be removed only during or after the event.",
);
export const tooManyLines = make(
  400,
  "too_many_lines",
  "القائمة أطول من 2,000 سطر. أضفها على دفعات.",
  "The list is longer than 2,000 lines. Add it in parts.",
);
export const outsideStation = make(
  403,
  "outside_station",
  "هذا ليس ضمن ما أُسند إليك.",
  "This isn't assigned to you.",
);
export const heldAtDesk = make(
  409,
  "held",
  "هذه الجائزة معلّقة. راجع المنظِّم.",
  "This item is on hold. Ask the organizer.",
);
export const pausedAtDesk = make(
  409,
  "paused",
  "الاستبدال موقوف لهذا الحساب. راجع المنظِّم.",
  "Redeeming is paused for this account. Ask the organizer.",
);
export const redeemPaused = make(
  403,
  "redeem_paused",
  "الاستبدال موقوف لك في هذه الفعالية. تواصل مع فريق الفعالية.",
  "Redeeming is paused for you in this event. Ask the event team.",
);
export const caseClosed = make(
  409,
  "resolved",
  "أُغلقت هذه الحالة من قبل.",
  "This case is already closed.",
);
export const noRemoval = make(
  409,
  "no_removal",
  "أزِل النقاط من السجل أولًا، ثم أغلق الحالة.",
  "Remove the points from the record first, then close the case.",
);
export const rehearsalClosed = make(
  404,
  "rehearsal_closed",
  "رمز البروفة هذا لا يعمل. اطلب الرمز الحالي من فريق الفعالية.",
  "This rehearsal code doesn't work. Ask the event team for the current one.",
);
export const rehearsalFull = make(
  409,
  "rehearsal_full",
  "اكتمل عدد حسابات البروفة لهذه الفعالية.",
  "This event has reached its rehearsal accounts limit.",
);
export const alreadyPlayer = make(
  409,
  "already_player",
  "سبق أن انضممت إلى هذه الفعالية، فلا يمكن لهذا الحساب أن يشارك في البروفة.",
  "You already joined this event, so this account can't rehearse.",
);
export const rehearsing = make(
  409,
  "rehearsing",
  "أنت في بروفة هذه الفعالية. انضم من جديد بعد أن تبدأ.",
  "You're rehearsing this event. Join again after it starts.",
);
export const rehearsalOver = make(
  409,
  "rehearsal_over",
  "بدأت الفعالية، فانتهت البروفة.",
  "The event has started, so rehearsal is over.",
);
export const rehearsalData = make(
  409,
  "rehearsal_data",
  "في هذه الفعالية بيانات بروفة. احذفها أولًا.",
  "This event has rehearsal data. Delete it first.",
);
export const souvenirData = make(
  409,
  "souvenir_data",
  MESSAGES["souvenir.eventDeleteError"].ar,
  MESSAGES["souvenir.eventDeleteError"].en,
);
// The API fills no placeholder: a text it sends holds none, and names no word an event can rename (FR-941, FR-942;
// `server-texts.test.ts` keeps it so). Such a sentence says "this" or needs no noun at all.
export const SOUVENIR_IN_USE = {
  category: {
    ar: "يرتبط تذكار بهذا. احذف مسودة التذكار أولًا. إذا كان التذكار نشطًا أو متوقفًا، فلا يمكن الحذف.",
    en: "A souvenir uses this. Delete the souvenir draft first. If the souvenir is active or stopped, this can't be deleted.",
  },
  quest: {
    ar: "هذا مطلوب لتذكار نشط أو متوقف، فلا يمكن حذفه.",
    en: "An active or stopped souvenir requires this, so it can't be deleted.",
  },
  categoryQuest: {
    ar: "لا يمكن حذف ما بداخل هذا: بعضه مطلوب لتذكار نشط أو متوقف. اختر نقله بدلًا من حذفه.",
    en: "What's inside this one can't be deleted: an active or stopped souvenir requires some of it. Choose to move it instead.",
  },
} as const;
/**
 * A souvenir rule names the category, or an activated souvenir's frozen targets need the quest (T-402b). Deleting a
 * category with its quests names the quest case in the category's own wording.
 */
export const souvenirInUse = (what: "category" | "quest", subject: "category" | "quest") =>
  new HttpError(
    409,
    "souvenir_in_use",
    SOUVENIR_IN_USE[
      what === "category" ? "category" : subject === "category" ? "categoryQuest" : "quest"
    ],
  );
export const resultsFinal = make(
  409,
  "results_final",
  "النتائج مؤكَّدة، فلا يمكن تغيير النقاط أو الجوائز بعد الآن.",
  "The results are confirmed, so points and prizes can't change any more.",
);
export const rankPrizeKept = make(
  409,
  "rank_prize",
  "هذه الجائزة لا تُلغى من التطبيق. تواصل مع فريق الفعالية.",
  "This prize can't be canceled in the app. Ask the event team.",
);
export const resultsNotEnded = make(
  409,
  "not_ended",
  "تُؤكَّد النتائج بعد انتهاء الفعالية.",
  "Results can be confirmed once the event has ended.",
);
/** A recap asked for before its event ended (T-410): the code results use, with the recap's own words. */
export const recapNotEnded = make(
  409,
  "not_ended",
  "تُفتح قصتك بعد الفعالية.",
  "Your story opens after the event.",
);
export const resultsChanged = make(
  409,
  "results_changed",
  "تغيّرت المراكز منذ أن عرضتها. راجعها من جديد ثم أكّد.",
  "The places changed since you looked. Check them again, then confirm.",
);
export const resultsNotConfirmed = make(
  409,
  "not_confirmed",
  "أكّد النتائج أولًا.",
  "Confirm the results first.",
);
export const badDeadline = make(
  409,
  "bad_deadline",
  "اختر موعدًا للاستلام بعد ساعة على الأقل وخلال 60 يومًا.",
  "Pick a claim deadline at least 1 hour away and within 60 days.",
);
export const deskClosedUntilDeadline = make(
  409,
  "desk_closed_until_deadline",
  "مكتب الجوائز لا يفتح قبل هذا الموعد. أضف ساعات عمل قبله أو اختر موعدًا أبعد.",
  "The prize desk doesn't open before this deadline. Add desk hours before it or pick a later one.",
);
export const prizesLocked = make(
  409,
  "prizes_locked",
  "بدأت الفعالية، فلا يمكن تغيير مراكز الجوائز. يمكنك تعديل الأسماء والأوصاف فقط.",
  "The event has started, so prize ranks can't change. You can still edit names and descriptions.",
);
export const prizeOverlap = make(
  409,
  "overlap",
  "جائزة أخرى تغطي بعض هذه المراكز.",
  "Another prize already covers some of these ranks.",
);
export const prizeRemoved = make(
  409,
  "removed",
  "حُذفت هذه الجائزة، فلا يمكن تعديلها.",
  "This prize was removed, so it can't be edited.",
);
export const joinDeclined = make(
  403,
  "join_declined",
  "رفض المنظِّم طلب انضمامك إلى هذه الفعالية.",
  "The organizer declined your request to join this event.",
);
export const requestEventOver = make(
  409,
  "event_over",
  "الفعالية ليست مجدولة ولا جارية، فلا يمكن البتّ في الطلبات.",
  "The event isn't scheduled or live, so requests can't be decided.",
);
export const notARequest = make(
  409,
  "not_a_request",
  "لا يوجد طلب انضمام هنا.",
  "There's no join request here.",
);
export const deletionExpired = make(
  410,
  "deletion_expired",
  "انتهت صلاحية هذه الخطوة. ابدأ حذف الحساب من جديد.",
  "This step has expired. Start deleting the account again.",
);
export const handoverPending = make(
  409,
  "handover_pending",
  "لديك جوائز لم تستلمها بعد. وافق على التنازل عنها لحذف الحساب.",
  "You have prizes not collected yet. Agree to give them up to delete the account.",
);
export const guidelinesRequired = make(
  403,
  "guidelines_required",
  "اقرأ إرشادات المجتمع ووافق عليها قبل أول مشاركة.",
  "Read and accept the community guidelines before your first submission.",
);
export const notSubmissionQuest = make(
  422,
  "not_submission_quest",
  "لا تُرسل هنا إجابات.",
  "You can't send an answer here.",
);
export const submissionText = make(
  422,
  "submission_text",
  "اكتب نصًا من 1 إلى 1,000 حرف بلا رموز خفية.",
  "Write 1 to 1,000 characters, with no hidden characters.",
);
export const submissionPending = make(
  409,
  "submission_pending",
  "إجابتك السابقة بانتظار المراجعة.",
  "Your earlier answer is still waiting for review.",
);
export const submissionClosed = make(
  409,
  "submission_closed",
  "رُفضت إجابتك، ولا يمكن إرسال إجابة أخرى.",
  "Your answer was rejected and you can't send another one.",
);
export const submissionKindUnavailable = make(
  422,
  "submission_kind_unavailable",
  "إرسال الصور أو الفيديو غير متاح بعد. المتاح الآن هو النص.",
  "Photo and video submissions aren't available yet. Text is available now.",
);
export const alreadyReviewed = make(
  409,
  "already_reviewed",
  "راجع أحد أعضاء الفريق هذه الإجابة من قبل.",
  "Someone on the team already reviewed this submission.",
);
export const notApprovable = make(
  409,
  "not_approvable",
  "لا يمكن قبول هذه الإجابة الآن: غادر صاحبها الفعالية أو أُغلقت.",
  "This submission can't be approved now: its sender left or the event is closed.",
);
export const selfReview = make(
  403,
  "self_review",
  "لا يمكنك مراجعة إجابتك.",
  "You can't review your own submission.",
);
export const notApproved = make(
  409,
  "not_approved",
  "لا تُزال إلا الإجابات المقبولة.",
  "Only an approved submission can be removed.",
);
export const questLocked = make(
  409,
  "quest_locked",
  "بدأ اللعب، فلا يتغيّر إلا النص، لا الخيارات ولا الإجابات ولا المؤقت.",
  "This was already started, so only its text can change, not its options, answers or timer.",
);
export const pollLocked = make(
  409,
  "poll_locked",
  "اجعل التصويت مباشرًا وهو مخفي ولم يُرسَل ولا أصوات فيه. وبعد إرساله لا يتغيّر عدد الاختيارات ولا المدة.",
  "Make a vote live while it is hidden, unsent and without votes. Once sent, its choices and minutes stay as they are.",
);
export const notLivePoll = make(
  422,
  "not_live_poll",
  "هذا ليس تصويتًا مباشرًا.",
  "This isn't a live poll.",
);
/** A live poll whose quest or category a community goal still locks is not sent (T-306c, CTO 7). */
export const pollCommunityLocked = make(
  409,
  "community_locked",
  "يفتح هدفٌ جماعي هذا التصويت، فلا يُرسل قبل تحقيقه.",
  "A community goal unlocks this poll, so it can't be sent until the goal is reached.",
);
export const pollAlreadySent = make(
  409,
  "already_sent",
  "أُرسل هذا التصويت وأُغلق، فلا يمكن إرساله مرة أخرى.",
  "This poll was sent and has closed, so it can't be sent again.",
);
export const pollNotSent = make(
  409,
  "not_sent",
  "لم يُرسَل هذا التصويت بعد.",
  "This poll hasn't been sent yet.",
);
export const pollEventNotLive = make(
  409,
  "event_not_live",
  "أرسل التصويت والفعالية جارية، أو أثناء البروفة.",
  "Send the poll while the event is live, or during a rehearsal.",
);
export const tooManyChoices = make(
  422,
  "too_many_choices",
  "اختر إجابة واحدة فقط.",
  "Pick only one choice.",
);
export const notVoteQuest = make(
  422,
  "not_vote_quest",
  "لا يوجد تصويت هنا.",
  "There's no vote here.",
);
export const notQuizQuest = make(
  422,
  "not_quiz_quest",
  "لا توجد أسئلة هنا.",
  "There's no quiz here.",
);
export const notSurveyQuest = make(
  422,
  "not_survey_quest",
  "لا يوجد استبيان هنا.",
  "There's no survey here.",
);
export const notShareQuest = make(
  422,
  "not_share_quest",
  "لا يوجد ما تشاركه هنا.",
  "There's nothing to share here.",
);
export const notPassportQuest = make(
  422,
  "not_passport_quest",
  "لا توجد بطاقة أختام هنا.",
  "There's no stamp card here.",
);
export const notMeetQuest = make(
  422,
  "not_meet_quest",
  "لا يوجد تعارف هنا.",
  "There's no one to meet here.",
);
/**
 * A meeting refused (T-303c): `reason` says why, with `name` for already_met and `cap` for daily_cap. One code, three
 * statuses: the code itself (422), a limit or the pair (409), who may meet (403).
 */
export const meetRefused422 = make(
  422,
  "meet_refused",
  "تعذّر استخدام رمز التعارف هذا.",
  "This meet code can't be used.",
);
export const meetRefused409 = make(
  409,
  "meet_refused",
  "تعذّر التعارف الآن.",
  "You can't meet right now.",
);
export const meetRefused403 = make(
  403,
  "meet_refused",
  "هذا التعارف غير متاح الآن.",
  "This meeting isn't open.",
);
/** A survey answer its question does not take; `question` names it (never the answer itself). */
export const badAnswer = make(
  422,
  "bad_answer",
  "راجع إجابتك عن هذا السؤال.",
  "Check your answer to this question.",
);
export const featureOff = make(
  403,
  "feature_off",
  "أوقف المنظِّم هذه الميزة في الفعالية.",
  "The organizer turned this off for the event.",
);
/** A platform-wide switch is off (location quests until the store privacy answers are updated, ADR-208). */
export const platformFeatureOff = make(
  403,
  "feature_off",
  "هذه الميزة غير متاحة حاليًا.",
  "This isn't available yet.",
);
/**
 * An owner tried to switch on a feature that the platform (or Questify, for this organizer) has off, or an add-on Questify has
 * not allowed for the event (T-711, FR-1826, FR-1827). The dashboard does not offer such a switch; this is the server's answer.
 */
export const featureNotAllowed = make(
  403,
  "feature_not_allowed",
  "لا يمكن تشغيل هذه الميزة لهذه الفعالية. اطلب من Questify تفعيلها.",
  "This feature can't be switched on for this event. Ask Questify to allow it.",
);
/** The owner asked Questify for an add-on that is already unlocked for the event (T-711b, FR-1827). */
export const addonAlreadyUnlocked = make(
  409,
  "addon_unlocked",
  "هذه الإضافة مفعّلة لفعاليتك.",
  "This add-on is already unlocked for your event.",
);
/** Questify declined the same request less than 24 hours ago; `retryAt` says when the owner may ask again (T-711b). */
export const requestDeclinedRecently = make(
  429,
  "request_declined_recently",
  "لم يُعتمد طلبك الأخير. يمكنك الطلب مجددًا بعد 24 ساعة من الرفض.",
  "Your last request wasn't approved. You can ask again 24 hours after it was declined.",
);
/**
 * A location check-in was refused (T-303b): `reason` is no_position, bad_position, stale, imprecise or not_here, and
 * `distanceM` the player's own rounded distance for not_here. Never the coordinates sent.
 */
export const locationRefused = make(
  422,
  "location_refused",
  "تعذّر تسجيل حضورك هنا. امسح رمز QR الموجود في المكان بدلًا من ذلك.",
  "We couldn't check you in here. Scan the QR code at the spot instead.",
);
export const unknownOption = make(
  422,
  "unknown_option",
  "هذا الخيار غير متاح هنا.",
  "That choice isn't available here.",
);
export const alreadyVoted = make(409, "already_voted", "صوّتَّ من قبل.", "You have already voted.");
export const quizNotStarted = make(
  404,
  "quiz_not_started",
  "ابدأ الأسئلة أولًا.",
  "Start the quiz first.",
);
export const alreadyAnswered = make(
  409,
  "already_answered",
  "أجبت عن هذا السؤال من قبل.",
  "You already answered this question.",
);
export const questionClosed = make(
  409,
  "question_closed",
  "انتهى وقت هذا السؤال.",
  "Time is up for this question.",
);
export const questionNotServed = make(
  409,
  "question_not_served",
  "هذا السؤال لم يُفتح بعد.",
  "This question isn't open yet.",
);
/**
 * A secret code posted for a category that is not hidden (T-304c): only ever answered to a holder of its code. Also the
 * team's hint on a category that is not hidden (T-501g).
 */
export const categoryNotHidden = make(422, "not_hidden", "هذا ليس مخفيًا.", "This isn't hidden.");
/** A hint sent when no player can play: the event is not live and has no open rehearsal (T-501g). */
export const hintEventNotLive = make(
  409,
  "event_not_live",
  "أرسل التلميح والفعالية جارية، أو أثناء البروفة.",
  "Send the hint while the event is live, or during a rehearsal.",
);
/** A second hint of a category while the first is still being delivered (T-501g). */
export const hintInProgress = make(
  409,
  "hint_in_progress",
  "ما زال التلميح السابق في الطريق. حاول بعد دقيقة.",
  "The last hint is still on its way. Try again in a minute.",
);
/** A hint pressed when no one is left to tell: everyone it reaches already got one, or no one has joined (T-501g). */
export const hintNobody = make(
  409,
  "hint_nobody",
  "لا أحد لإبلاغه الآن. من وصله تلميح من قبل لا يصله مرة أخرى.",
  "No one is left to tell. Anyone who already got a hint isn't told again.",
);
/** The push store could not take the hint's notice (T-501g): nothing was sent, so the press may be tried again. */
export const hintNotSent = make(
  503,
  "hint_unavailable",
  "تعذّر إرسال التلميح. حاول مرة أخرى بعد قليل.",
  "The hint couldn't be sent. Try again in a moment.",
);
/** A secret code that does not open this category (T-304c): one answer whatever the problem; the log tells them apart. */
export const revealCodeInvalid = make(
  422,
  "invalid_code",
  "هذا الرمز لا يعمل هنا. تحقق منه وحاول مرة أخرى.",
  "This code doesn't work here. Check it and try again.",
);
/** A quest or category naming a quest item that is removed or another event's (T-304d). */
export const invalidItem = make(
  422,
  "invalid_item",
  "اختر هديةً من هدايا هذه الفعالية.",
  "Choose one of this event's items.",
);
/** A quest item a quest or category still gives (T-304d): unlink it first. */
export const itemInUse = make(
  409,
  "item_in_use",
  "ما زالت هذه الهدية مرتبطة. ألغِ ربطها أولًا.",
  "This item is still given somewhere. Unlink it first.",
);
export const notGameQuest = make(
  422,
  "not_game_quest",
  "لا توجد لعبة هنا.",
  "There's no game here.",
);
/** The app's engine for this game is older than the server's (T-305, ADR-212): checked before an attempt is used. */
export const updateRequired = make(
  426,
  "update_required",
  "حدّث التطبيق لتلعب هذه اللعبة.",
  "Update the app to play this game.",
);
/**
 * A mini-game round refused (T-305): `reason` says why. 409 for the round or the attempts (attempts_used, cooldown with
 * `retryAt`, expired, finished); 422 `impossible` when the replay refused the round, which counts as played. The
 * replay's own reason never reaches the player.
 */
export const gameRefused409 = make(
  409,
  "game_refused",
  "لا يمكن اللعب بهذه الجولة الآن.",
  "This round can't be played now.",
);
export const gameRefused422 = make(
  422,
  "game_refused",
  "تعذّر احتساب هذه الجولة.",
  "This round couldn't be counted.",
);
/** A community goal's body broke a rule (T-306b): `issues` names the fields. */
export const invalidGoal = make(
  422,
  "invalid_goal",
  "راجع بيانات الهدف الجماعي.",
  "Check the community goal's details.",
);
/** Another community goal of the event runs at that time (T-306b): one runs at a time. */
export const goalOverlap = make(
  409,
  "goal_overlap",
  "تتداخل هذه المدة مع هدف جماعي آخر في الفعالية.",
  "Another community goal runs at that time.",
);
/** A started community goal keeps everything but its texts (T-306b): `field` names what would change. */
export const goalLocked = make(
  409,
  "goal_locked",
  "بدأ الهدف الجماعي، فلا يتغيّر فيه إلا النصوص.",
  "This community goal has started: only its texts can change.",
);
/** A started community goal stays (T-306b). */
export const goalStarted = make(
  409,
  "goal_started",
  "بدأ الهدف الجماعي، فلا يمكن حذفه.",
  "This community goal has started, so it can't be deleted.",
);
/** No new community goal once the event ended or its results exist (T-306b). */
export const goalEventEnded = make(
  409,
  "event_ended",
  "انتهت الفعالية، فلا تُضاف إليها أهداف جماعية.",
  "The event has ended, so no community goal can be added.",
);
/** A quest or category a community goal counts (T-306b) or unlocks (T-306c) cannot be deleted. */
export const goalInUse = make(
  409,
  "goal_in_use",
  "يحتسب هدف جماعي هذا العنصر أو يفتحه. عدّل الهدف أو احذفه أولًا.",
  "A community goal counts or unlocks this. Change or delete it first.",
);
/** A community goal already unlocks this quest, category or shop reward (T-306c): each is unlocked once. */
export const unlockTaken = make(
  409,
  "unlock_taken",
  "يفتح هدف جماعي آخر هذا العنصر. اختر غيره.",
  "Another community goal already unlocks this. Pick something else.",
);
/** A transaction from a goal's window is still open (T-306b): settle again after `Retry-After`. */
export const communitySettling = make(
  409,
  "community_settling",
  "ما زلنا نحسب آخر النقاط. حاول بعد لحظات.",
  "The last points are still being counted. Try again in a moment.",
);
/** The results wait until every community goal is final and paid (T-306b): `goals` and `due` say what is left. */
export const communityPaying = make(
  409,
  "community_paying",
  "ما زالت مكافآت الأهداف الجماعية قيد الصرف. حاول بعد لحظات.",
  "Community goal bonuses are still being paid. Try again in a moment.",
);
/** A boost's body broke a rule (T-307): `issues` names the fields (category, startsAt, minutes, outside_event). */
export const invalidBoost = make(
  422,
  "invalid_boost",
  "راجع بيانات المضاعفة: ما تشمله، أو وقت البدء، أو المدة.",
  "Check the boost's details: what it covers, its start or its length.",
);
/** Another boost runs on the same category at that time (T-307): one at a time. */
export const boostOverlap = make(
  409,
  "boost_overlap",
  "تعمل مضاعفة أخرى هنا في الوقت نفسه.",
  "Another boost runs here at that time.",
);
/** A boost less than a minute before its start, or one that paid, can only be stopped (T-307, ADR-232). */
export const boostStarted = make(
  409,
  "boost_started",
  "بدأت المضاعفة أو أوشكت أن تبدأ، فيمكن إيقافها فقط.",
  "This boost has started or is about to, so it can only be stopped.",
);
/** Stop before a boost's start (T-307): delete it instead, until a minute before the start. */
export const boostNotStarted = make(
  409,
  "not_started",
  "لم تبدأ المضاعفة بعد. احذفها بدلًا من إيقافها.",
  "This boost hasn't started yet. Delete it instead.",
);
/** No boost once the event ended or its results exist (T-307). */
export const boostEventEnded = make(
  409,
  "event_ended",
  "انتهت الفعالية، فلا تُضاف إليها مضاعفات.",
  "The event has ended, so no boost can be added.",
);
/** A category with a boost cannot be deleted (T-307, the boost's key). */
export const boostInUse = make(
  409,
  "boost_in_use",
  "توجد مضاعفة هنا، فلا يمكن الحذف.",
  "A boost runs here, so this can't be deleted.",
);
/** New points in a live event with real completions: future completions only, or also past (T-604, FR-411). */
export const applyRequired = make(
  409,
  "apply_required",
  "أُنجز هذا من قبل: اختر هل تُطبَّق النقاط الجديدة على الإنجازات القادمة فقط أم على السابقة أيضًا.",
  "This was already completed: choose whether the new points apply to future completions only or to past ones too.",
);
/** A played quest's delete: keep or remove its points (T-604, FR-412). */
export const pointsChoiceRequired = make(
  409,
  "points_choice_required",
  "أُنجز هذا من قبل: اختر هل تبقى نقاطه أم تُسحب.",
  "This was already completed: choose whether its points stay or are removed.",
);
/** "Also past" goes with an Idempotency-Key (T-604). */
export const pastKeyRequired = make(
  400,
  "idempotency_key_required",
  "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
  "That didn't go through. Refresh the page and try again.",
);
/** Past points change only while the event is live (T-604). */
export const pastNotLive = make(
  409,
  "event_not_live",
  "يمكن تعديل نقاط الإنجازات السابقة أثناء سير الفعالية فقط.",
  "Past completions' points change only while the event is live.",
);
/** Only a step of an in-order category can be skipped (T-603b): not a flash quest or a live poll. */
export const notInOrder = make(
  422,
  "not_in_order",
  "لا يمكن التخطي إلا في ترتيب محدد.",
  "Only a step in a fixed order can be skipped.",
);
/** Launch or End now on a quest that is not a flash quest (T-307). */
export const notFlashQuest = make(422, "not_flash", "هذا ليس بوقت محدود.", "This one isn't flash.");
/** A flash quest runs once (T-307, ADR-231): launched and ended, it can't be launched again. */
export const flashAlreadyLaunched = make(
  409,
  "already_launched",
  "أُطلق هذا من قبل وانتهى، فلا يمكن إطلاقه مرة أخرى.",
  "This one ran and has ended, so it can't be launched again.",
);
/** A scheduled flash quest runs at its own times (T-307): hide it to launch it by hand. */
export const flashScheduled = make(
  409,
  "flash_scheduled",
  "لهذا موعد محدد. أخفِه أولًا لتطلقه يدويًا.",
  "This one has its own times. Hide it first to launch it by hand.",
);
/** A flash quest a community goal still locks is not launched (T-307, as Send, ADR-228). */
export const flashCommunityLocked = make(
  409,
  "community_locked",
  "يفتح هدفٌ جماعي هذا، فلا ينطلق قبل تحقيقه.",
  "A community goal unlocks this, so it can't be launched until the goal is reached.",
);
/** Less than a minute is left before the event's end (T-307). */
export const flashTooLate = make(
  409,
  "too_late",
  "بقي على نهاية الفعالية أقل من دقيقة.",
  "Less than a minute is left before the event ends.",
);
/** End now on a flash quest whose window has not started (T-307, CTO 10): edit or hide it instead. */
export const flashNotStarted = make(
  409,
  "not_started",
  "لم يبدأ هذا بعد. عدّله أو أخفِه بدلًا من ذلك.",
  "This one hasn't started yet. Edit or hide it instead.",
);
/** Launch outside a live event or a rehearsal (T-307). */
export const flashEventNotLive = make(
  409,
  "event_not_live",
  "أطلقه والفعالية جارية، أو أثناء البروفة.",
  "Launch it while the event is live, or during a rehearsal.",
);
/** A tap on a tag that is not registered, was revoked or is not of an event the player is in (T-308). */
export const unknownTag = make(
  404,
  "unknown_tag",
  "لم نتعرّف على هذه البطاقة. امسح رمز QR بدلًا منها.",
  "We don't recognize this tag. Scan the QR code instead.",
);
/** A tag's address that is not a Questify tag, or not signed by Questify (T-308); logged apart. */
export const invalidProof = make(
  422,
  "invalid_proof",
  "هذه البطاقة لا تعمل في Questify.",
  "This tag doesn't work with Questify.",
);
/** Writing a tag for a quest that is not a scan quest with NFC on (T-308). */
export const questNotNfc = make(
  409,
  "not_nfc",
  "لا تُستخدم بطاقات NFC هنا.",
  "NFC tags aren't used here.",
);
/** A second confirm of one prepared tag (T-308, CTO C): prepare a new one. */
export const tagAlreadyRegistered = make(
  409,
  "already_registered",
  "سُجّلت هذه البطاقة من قبل. ابدأ كتابة جديدة.",
  "This tag is already registered. Start a new write.",
);
/** A tag write whose details are not valid (T-308): `field` names which (code, ticket, uid, label). */
export const invalidTag = make(
  422,
  "invalid_tag",
  "تعذّر تسجيل البطاقة. ابدأ كتابة جديدة.",
  "The tag couldn't be registered. Start a new write.",
);
/** A quest with NFC tags cannot be deleted (T-308, the tag's key): revoke them first. */
export const tagsInUse = make(
  409,
  "tags_in_use",
  "توجد بطاقات NFC مرتبطة هنا. ألغِها أولًا.",
  "NFC tags are linked here. Revoke them first.",
);
/** No tag is written once the event ended (T-308). */
export const tagEventClosed = make(
  409,
  "event_closed",
  "انتهت الفعالية، فلا تُكتب لها بطاقات.",
  "The event has ended, so no tags can be written.",
);
/** An operator limited to some quests writing a tag for another (T-308). */
export const outsideOperatorQuests = make(
  403,
  "outside_quests",
  "هذا ليس ضمن ما أُسند إليك.",
  "This isn't assigned to you.",
);

// ---------------------------------------------------------------- devices (T-309)
/** A device cookie that opens no live device (revoked, ended, unknown): the page starts over at pairing. */
export const deviceUnpaired = make(
  401,
  "device_unpaired",
  "هذه الشاشة غير مرتبطة. اطلب من فريق الفعالية ربطها.",
  "This screen isn't paired. Ask the event team to pair it.",
);
/** A pairing code that is unknown, expired or already claimed: one answer for all three. */
export const unknownPairingCode = make(
  404,
  "unknown_code",
  "لم نجد هذا الرمز أو انتهت صلاحيته. اطلب رمزًا جديدًا من الشاشة.",
  "We couldn't find this code, or it expired. Get a new code from the screen.",
);
/** A device of this event that is unknown, already revoked, or not one the operator paired. */
export const unknownDevice = make(
  404,
  "unknown_device",
  "لم نجد هذا الجهاز.",
  "We couldn't find this device.",
);
/** Pairing for an event that has ended. */
export const deviceEventClosed = make(
  409,
  "event_closed",
  "انتهت الفعالية، فلا تُربط بها أجهزة.",
  "The event has ended, so no devices can be paired.",
);
/** A station for a quest without the screen QR. */
export const notScreenQr = make(
  409,
  "not_screen_qr",
  "لا يُستخدم رمز QR على شاشة هنا.",
  "A QR code on a screen isn't used here.",
);
/** A kiosk for a quest without the kiosk method (T-309b). */
export const notKiosk = make(409, "not_kiosk", "لا يُستخدم كشك هنا.", "A kiosk isn't used here.");
/** The page shows another kind of device than the one chosen. */
export const wrongDeviceKind = make(
  409,
  "wrong_kind",
  "هذه الشاشة من نوع آخر. افتح الصفحة الصحيحة على الجهاز.",
  "This screen is another kind of device. Open the right page on it.",
);
/** A claim's field the database refused: `field` is kind, quest or label. */
export const invalidDevice = make(
  422,
  "invalid_device",
  "تحقق من بيانات الجهاز.",
  "Check the device's details.",
);
/** Too many pairing requests at once (the flood cap) or no free code: try again shortly. */
export const pairingBusy = make(
  503,
  "busy",
  "الخدمة مشغولة الآن. حاول بعد قليل.",
  "We're busy right now. Try again in a moment.",
);
/** A screen code whose window has passed: the screen shows a new one. */
export const screenCodeExpired = make(
  422,
  "code_expired",
  "تغيّر هذا الرمز. امسح الرمز الظاهر على الشاشة الآن.",
  "This code has changed. Scan the one on the screen now.",
);

// ---------------------------------------------------------------- the big screen's scenes (T-504)
/** A scene list the database refused: `field` is scenes (unknown, repeated or too many) or ranking_off. */
export const invalidBigScreen = make(
  422,
  "invalid_big_screen",
  "تحقق من مشاهد الشاشة الكبيرة.",
  "Check the big screen's scenes.",
);
/** The big-screen add-on is not active for this event: only Questify unlocks it (FR-1729). */
export const bigScreenOff = make(
  403,
  "big_screen_off",
  "الشاشة الكبيرة غير مفعّلة لهذه الفعالية. تواصل مع Questify لتفعيلها.",
  "The big screen isn't active for this event. Ask Questify to activate it.",
);

// ---------------------------------------------------------------- the live finale (T-307b)
/** A finale the database refused: `field` is startsAt, goal, goal_done or goal_window. */
export const invalidFinale = make(
  422,
  "invalid_finale",
  "تحقق من وقت الختام وهدفه الجماعي.",
  "Check the finale's time and its community goal.",
);
/** The finale's time has come: it can no longer change, only be cleared. */
export const finaleStarted = make(
  409,
  "finale_started",
  "بدأ الختام ولا يمكن تغييره. يمكنك إلغاؤه فقط.",
  "The finale has started and can't be changed. You can only clear it.",
);

// ---------------------------------------------------------------- the help desk (T-310)
/** Only an active member of the event sends requests; the same answer whether or not the event exists. */
export const ticketNotMember = make(
  403,
  "not_member",
  "إرسال الطلبات للأعضاء النشطين في هذه الفعالية فقط.",
  "Only active members of this event can send requests.",
);
/** The event is a draft, archived, or ended more than 30 days ago: answers already given stay readable. */
export const ticketSendingClosed = make(
  403,
  "sending_closed",
  "لم يعد بإمكانك إرسال طلبات جديدة في هذه الفعالية، وتبقى الردود هنا.",
  "You can't send new requests for this event. Your answers stay here.",
);
/** The quest named is not one of this event's. */
export const ticketUnknownQuest = make(
  404,
  "unknown_quest",
  "لم نجد ذلك في هذه الفعالية.",
  "We couldn't find that in this event.",
);
/** The text or the reply is empty, too long, or holds hidden characters: `problem` says which. */
export const ticketText = make(
  422,
  "invalid_text",
  "اكتب نصًا من 1 إلى 1,000 حرف بلا رموز خفية.",
  "Write 1 to 1,000 characters, with no hidden characters.",
);
/** Three requests already wait for an answer in this event. */
export const tooManyOpenTickets = make(
  409,
  "too_many_open",
  "لديك 3 طلبات بانتظار الرد. انتظر الرد قبل إرسال طلب آخر.",
  "You have 3 requests waiting. Wait for an answer before sending another.",
);
/** Ten requests in 24 hours in this event: try again after `Retry-After`. */
export const tooManyTickets = make(
  429,
  "too_many_tickets",
  "أرسلت طلبات كثيرة اليوم. حاول مرة أخرى لاحقًا.",
  "You've sent many requests today. Try again later.",
);
/** Someone on the team answered or solved it first: the request is closed. */
export const ticketAlreadyClosed = make(
  409,
  "already_closed",
  "أغلق أحد أعضاء الفريق هذا الطلب.",
  "Someone on the team already closed this.",
);
/** The event is archived, so its requests can no longer be answered. */
export const ticketEventClosed = make(
  409,
  "event_closed",
  "أُرشفت الفعالية، فلا يمكن الرد على طلباتها.",
  "The event is archived, so its requests can't be answered.",
);
/** An operator who plays the event cannot answer their own request. */
export const selfAnswer = make(
  403,
  "self_answer",
  "لا يمكنك الرد على طلبك.",
  "You can't answer your own request.",
);

// ---------------------------------------------------------------- the ticket center (T-312)
/** No active member of this event has that username: the same answer for an account outside the event. */
export const ticketUnknownPlayer = make(
  404,
  "unknown_player",
  "لا أحد بهذا الاسم في هذه الفعالية.",
  "No one in this event has this username.",
);
/** A player cannot report themselves. */
export const ticketSelfReport = make(
  403,
  "self_report",
  "لا يمكنك الإبلاغ عن نفسك.",
  "You can't report yourself.",
);
/** One open report per reporter and reported member. */
export const ticketAlreadyReported = make(
  409,
  "already_reported",
  "سبق أن أرسلت هذا البلاغ، وسيراجعه فريق الفعالية.",
  "You already sent this report. The event team will look at it.",
);
/** A report names the player's username. */
export const ticketUsernameRequired = make(
  422,
  "username_required",
  "اكتب اسم المستخدم.",
  "Write the username.",
);
/** Ten usernames not found in this event within the hour: try again after `Retry-After`. */
export const tooManyLookups = make(
  429,
  "too_many_lookups",
  "حاولت أسماء كثيرة. حاول مرة أخرى لاحقًا.",
  "You've tried many usernames. Try again later.",
);
/** The ticket is closed already, so it cannot be escalated. */
export const ticketNotOpen = make(409, "not_open", "أُغلق هذا الطلب.", "This request is closed.");
/** The ticket changed queue (escalated, or sent back) since it was read. */
export const ticketMoved = make(
  409,
  "moved",
  "انتقل هذا الطلب. حدّث الصفحة.",
  "This request moved. Refresh the page.",
);
/** Only an escalated event ticket goes back to the event team: an app problem or a suggestion has none. */
export const ticketNotEscalated = make(
  409,
  "not_escalated",
  "لا يمكن إعادة هذا الطلب: لم تُحِله فعالية.",
  "This request can't be sent back: no event sent it.",
);
/** A real player got the quest's first-N bonus (T-313): its points stay and it cannot be switched off. */
export const firstBonusPaid = make(
  409,
  "first_bonus_paid",
  "مُنحت هذه المكافأة من قبل، فلا يمكن تغيير نقاطها ولا إلغاؤها.",
  "This bonus was already given, so its points can't change and it can't be removed.",
);
/** Fewer first-N bonuses than players who already got one (T-313); `given` is that number. */
export const belowGiven = make(
  409,
  "below_given",
  "لا يقل العدد عمّن حصلوا على المكافأة.",
  "The number can't go below how many already got this bonus.",
);
/** The first-N bonus's points or players are out of range (T-313); `field` names which. */
export const invalidFirstBonus = make(
  422,
  "invalid_first_bonus",
  "نقاط المكافأة من 1 إلى 100,000، وعدد من يحصلون عليها من 1 إلى 1,000.",
  "Bonus points are 1 to 100,000, and the number who get it 1 to 1,000.",
);
/**
 * The event streak's settings can't change now (T-405): `reason` is single_day, day_started (with the first started
 * `day` the change would touch), results_final or archived.
 */
export const streakConflict = make(
  409,
  "streak_conflict",
  "لا يمكن تغيير سلسلة الأيام الآن.",
  "The streak can't be changed now.",
);
/** A streak setting is out of range (T-405); `field` names which. */
export const invalidStreak = make(
  422,
  "invalid_streak",
  "إعدادات سلسلة الأيام غير صحيحة.",
  "The streak settings aren't valid.",
);
/** The daily game is switched off for the platform (T-406, ADR-312). */
export const dailyUnavailable = make(
  404,
  "daily_unavailable",
  "هذه اللعبة غير متاحة الآن.",
  "This game isn't available right now.",
);
/**
 * A daily move that can't be taken now (T-406): `reason` is period_over, changed, out_of_order, answered,
 * attempt_taken, finished or other_language. The app refreshes the game.
 */
export const dailyConflict = make(
  409,
  "daily_conflict",
  "تعذّر قبول هذه الخطوة الآن. حدّث اللعبة وحاول مرة أخرى.",
  "This move can't be accepted now. Refresh the game and try again.",
);
/** A daily challenge answer out of range (T-406); `field` is position or choice. */
export const invalidAnswer = make(
  422,
  "invalid_answer",
  "تعذّر قبول هذه الإجابة. حدّث اللعبة وحاول مرة أخرى.",
  "This answer can't be accepted. Refresh the game and try again.",
);
/** A refused daily word guess (T-406): `reason` is length, letters or not_a_word; no try is used. */
export const invalidGuess = make(
  422,
  "invalid_guess",
  "هذه الكلمة غير مقبولة، ولم تُحتسب محاولة.",
  "That word isn't accepted. No try was used.",
);
/**
 * A console change to daily content that can't be made now (T-406): `reason` is started, scheduled, used, retired or
 * changed; `position` names the question at fault.
 */
export const dailyContentConflict = make(
  409,
  "daily_content_conflict",
  "لا يمكن إجراء هذا التغيير الآن. راجع حالة المحتوى اليومي.",
  "This change isn't possible now. Check the daily content's status.",
);
/** Daily content the console sent is not valid (T-406); `field` names which. */
export const invalidDaily = make(
  422,
  "invalid_daily",
  "راجع بيانات المحتوى اليومي: إحدى القيم غير صالحة.",
  "Check the daily content: one value isn't valid.",
);
/**
 * The event cannot take a Questify invitation now (T-409): `reason` is not_public, not_running, ends_soon, link_off,
 * guest_list_only or email_domains. 409 for the owner's request.
 */
export const invitationNotEligible = make(
  409,
  "event_not_eligible",
  "هذه الفعالية لا تقبل الدعوات الآن. راجع إعدادات الوصول والانضمام.",
  "This event can't take invitations now. Check its access and joining settings.",
);
/** The same at the admin's approval (T-409), answered 422 there. */
export const approvalNotEligible = make(
  422,
  "event_not_eligible",
  "هذه الفعالية لا تقبل الدعوات الآن. راجع إعدادات الوصول والانضمام.",
  "This event can't take invitations now. Check its access and joining settings.",
);
/** The event already has a requested, approved or sending invitation campaign (T-409). */
export const invitationAlreadyOpen = make(
  409,
  "invitation_open",
  "لهذه الفعالية طلب دعوات مفتوح. ألغِه أو انتظر انتهاءه.",
  "This event already has an open invitation request. Cancel it or wait for it to end.",
);
/** The campaign's state does not allow this step (T-409); the page refreshes. */
export const invitationWrongState = make(
  409,
  "wrong_state",
  "تغيّرت حالة الطلب. حدّث الصفحة وحاول مرة أخرى.",
  "The request's state has changed. Refresh the page and try again.",
);
/** The event was renamed after the console read it (T-409, Finding 1 (a)): the admin approves the new text again. */
export const invitationEventRenamed = make(
  409,
  "event_renamed",
  "تغيّر اسم الفعالية بعد فتح الصفحة. حدّث الصفحة وراجع نص الرسالة قبل الموافقة.",
  "The event was renamed after you opened this page. Refresh it and check the message before approving.",
);
/** One request key was used for another invitation request (T-409). */
export const invitationKeyMismatch = make(
  409,
  "idempotency_mismatch",
  "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
  "That didn't go through. Refresh the page and try again.",
);
/** An invitation request the database refused (T-409); `field` names which. */
export const invalidInvitation = make(
  422,
  "invalid_invitation",
  "راجع طلب الدعوات: إحدى القيم غير صالحة.",
  "Check the invitation request: one value isn't valid.",
);
/** An approval the database refused (T-409); `field` names which. */
export const invalidApproval = make(
  422,
  "invalid_approval",
  "راجع بيانات الاعتماد: إحدى القيم غير صالحة.",
  "Check the approval: one value isn't valid.",
);
/** No promotional sender is set up for this channel on this server (T-409, ADR-331 (1)); `channel` names it. */
export const channelUnavailable = make(
  422,
  "channel_unavailable",
  "لا يمكن الإرسال عبر هذه القناة الآن: لم يُضبط مرسل الرسائل الترويجية.",
  "This channel can't send yet: no promotional sender is set up.",
);
/**
 * An event name the invitation SMS cannot carry (T-409, the name rule): `language` is ar or en, `reason`
 * control_characters, looks_like_address or looks_like_phone.
 */
export const invitationEventName = make(
  422,
  "event_name",
  "اسم الفعالية لا يصلح لرسالة نصية: يشبه رابطًا أو رقم هاتف، أو فيه رموز مخفية. عدّل الاسم.",
  "The event's name can't go in a text message: it looks like a link or a phone number, or holds hidden characters. Edit the name.",
);
/** The invitation link is unknown, removed after 90 days, or its event is over (T-409). */
export const invitationEnded = make(
  404,
  "invitation_ended",
  "انتهت هذه الدعوة.",
  "This invitation has ended.",
);

// ---------------------------------------------------------------- cheers (T-509)
/** Cheers are switched off for the event (its own switch or the platform's): no moment can start. */
export const cheersOff = make(
  409,
  "cheers_off",
  "التشجيع متوقف لهذه الفعالية.",
  "Cheers are off for this event.",
);
/** A cheers moment starts only while the event is live. */
export const cheersEventNotLive = make(
  409,
  "event_not_live",
  "تبدأ لحظة التشجيع أثناء سير الفعالية فقط.",
  "A cheers moment can start only while the event is live.",
);
/** The finale has started: the screen belongs to it, so no cheers moment starts. */
export const cheersFinaleStarted = make(
  409,
  "finale_started",
  "بدأ الختام، فلا تبدأ لحظة تشجيع الآن.",
  "The finale has started, so a cheers moment can't start now.",
);
/** A cheer arrived with no live moment, or just after it ended. */
export const cheersNotLive = make(
  409,
  "cheers_not_live",
  "لا توجد لحظة تشجيع الآن.",
  "No cheers moment is live right now.",
);
/** `field` is reaction (not one of the five) or minutes (not 1 to 30). */
export const invalidCheer = make(
  422,
  "invalid_cheer",
  "تحقق من التشجيع أو مدة اللحظة.",
  "Check the cheer or the moment's length.",
);

// ---------------------------------------------------------------- change sets (T-604b)
/** The set is applied or closed: it no longer takes an apply or a close. */
export const changeSetFinished = make(
  409,
  "change_set_finished",
  "انتهى العمل على هذه التغييرات، فلا يمكن تطبيقها أو إغلاقها مرة أخرى.",
  "These changes are finished: they can't be applied or closed again.",
);
/** Another apply of the same set is running. */
export const changeSetBusy = make(
  409,
  "change_set_busy",
  "يجري تطبيق هذه التغييرات الآن، وقد يستغرق ذلك حتى 5 دقائق. حدّث الصفحة بعد بضع دقائق.",
  "These changes are being applied right now, which can take up to 5 minutes. Refresh the page in a few minutes.",
);
/** `field` names what is wrong: items (the list), or itemIds (an id that is not a pending item of the set). */
export const invalidChangeSet = make(
  422,
  "invalid_change_set",
  "راجع التغييرات: إحدى القيم غير صالحة.",
  "Check the changes: one value isn't valid.",
);

// ---------------------------------------------------------------- console foundation (T-701)
export const eventSuspended = make(
  423,
  "event_suspended",
  "أوقف فريق Questify هذه الفعالية، فلا يمكن تعديلها. تواصل مع دعم Questify.",
  "The Questify team suspended this event, so it can't be changed. Contact Questify support.",
);
export const organizerSuspended = make(
  423,
  "organizer_suspended",
  "أوقف فريق Questify هذه الجهة المنظِّمة، فلا يمكن تعديل شيء. تواصل مع دعم Questify.",
  "The Questify team suspended this organizer, so nothing can be changed. Contact Questify support.",
);
export const eventUnavailable = make(
  404,
  "event_unavailable",
  "هذه الفعالية غير متاحة الآن.",
  "This event is unavailable right now.",
);
export const invalidReason = make(
  400,
  "invalid_reason",
  "اكتب سببًا من 10 إلى 300 حرف.",
  "Write a reason of 10 to 300 characters.",
);
export const alreadyInThatState = make(
  409,
  "suspension_unchanged",
  "لم يتغيّر شيء: هذه هي الحالة الآن.",
  "Nothing changed: it is already in that state.",
);
export const endOwnSession = make(
  409,
  "own_session",
  "هذه جلستك الحالية. استخدم تسجيل الخروج.",
  "This is your current session. Use sign out.",
);
export const supportMember = make(
  409,
  "support_member",
  "أنت عضو في هذه الجهة. ادخل بعضويتك.",
  "You are a member of this organizer. Use your membership.",
);
export const supportBusy = make(
  409,
  "support_busy",
  "فُتح وصول دعم لهذه الفعالية للتو. حدّث الصفحة.",
  "Support access to this event was just opened. Refresh the page.",
);
export const tooManySupportGrants = make(
  429,
  "too_many_support_grants",
  "فتحت وصول دعم كثيرًا هذه الساعة. حاول لاحقًا.",
  "You opened support access too often this hour. Try again later.",
);
export const groupPushEventClosed = make(
  409,
  "group_push_event_closed",
  "لا يمكن إرسال إشعار إلى هذه الفعالية: هي مسودة أو مؤرشفة أو موقوفة.",
  "A push can't go to this event: it is a draft, archived or suspended.",
);
export const groupPushNobody = make(
  409,
  "group_push_nobody",
  "لا أحد يستقبل هذا الإشعار الآن. غيّر الجمهور.",
  "Nobody would receive this push now. Change the audience.",
);
export const tooManyGroupPushes = make(
  429,
  "too_many_group_pushes",
  "أُرسلت إشعارات جماعية كثيرة هذه الساعة. حاول لاحقًا.",
  "Too many group pushes went out this hour. Try again later.",
);
export const invalidCatalog = make(
  422,
  "invalid_catalog",
  "تعذّر حفظ التغيير: إحدى القيم غير صالحة. راجعها.",
  "This change can't be saved: one value isn't valid. Check it.",
);
export const nothingToRevert = make(
  409,
  "nothing_to_revert",
  "لا يوجد تغيير سابق يمكن التراجع عنه.",
  "There is no earlier change to go back to.",
);
export const catalogStale = make(
  409,
  "stale",
  "تغيّر هذا العنصر أثناء عملك. أعد تحميل الصفحة وحاول مرة أخرى.",
  "This item changed while you worked. Reload the page and try again.",
);
/** `details.tiers` names what a lowering pays now, per lowered tier, or `details.levels` the levels it pays (T-404c). */
export const confirmationRequired = make(
  409,
  "confirmation_required",
  "هذا التغيير يمنح جوائز لا يمكن استردادها. أكّده للمتابعة.",
  "This change pays rewards that can't be taken back. Confirm it to go on.",
);
/**
 * The refusals of the XP table and item editors (T-709d, migration 0124). `details.level` names the level where one has
 * a level. Rewards already given never move, and an item players own keeps its art.
 */
export const CATALOG_CONFLICTS = {
  level_held: make(
    409,
    "level_held",
    "لا يمكن حذف هذا المستوى: لاعبون وصلوا إليه أو تجاوزوا بدايته.",
    "This level can't be removed: players reached it or stand past its start.",
  ),
  reward_given: make(
    409,
    "reward_given",
    "لا يمكن تغيير جائزة هذا المستوى: حصل عليها لاعبون.",
    "This level's reward can't change: players already got it.",
  ),
  item_unknown: make(409, "item_unknown", "هذا العنصر غير موجود.", "That item doesn't exist."),
  item_has_source: make(
    409,
    "item_has_source",
    "هذا العنصر جائزة مستوى أو إنجاز آخر، أو تذكار فعالية.",
    "That item is a level's or another achievement's reward, or an event souvenir.",
  ),
  item_given: make(
    409,
    "item_given",
    "حصل لاعبون على جائزة هذا الإنجاز، فلا تتغير.",
    "Players already got this achievement's item, so it stays.",
  ),
  item_owned: make(
    409,
    "item_owned",
    "يملك لاعبون هذا العنصر، فيحتفظ بشكله.",
    "Players own this item, so it keeps its art.",
  ),
  exists: make(
    409,
    "item_exists",
    "يوجد عنصر بهذا المعرّف.",
    "An item with that id already exists.",
  ),
} as const;
export const tierNotEarned = make(
  409,
  "tier_not_earned",
  "لم يحصل اللاعب على إحدى هذه الدرجات.",
  "The player hasn't earned one of these tiers.",
);
export const tierAlreadyRevoked = make(
  409,
  "tier_already_revoked",
  "إحدى هذه الدرجات مسحوبة بالفعل. حدّث الصفحة.",
  "One of these tiers is already revoked. Refresh the page.",
);
export const tierNotRevoked = make(
  409,
  "tier_not_revoked",
  "إحدى هذه الدرجات غير مسحوبة. حدّث الصفحة.",
  "One of these tiers isn't revoked. Refresh the page.",
);
export const legalVersionNotNewer = make(
  409,
  "version_not_newer",
  "رقم الإصدار يجب أن يكون أحدث من الإصدار الساري.",
  "The version must be later than the one in force.",
);
export const organizerAcceptanceRequired = make(
  403,
  "organizer_acceptance_required",
  "نُشر إصدار جديد من وثائق المنظِّمين. يجب أن يوافق عليه مالك الجهة قبل أي تعديل.",
  "A new version of the organizer documents is out. The owner must accept it before anything can be changed.",
);
export const supportViewOnly = make(
  403,
  "support_view_only",
  "هذا عرض دعم للقراءة فقط. لم يتغيّر شيء.",
  "This is a read-only support view. Nothing was changed.",
);
export const invalidPlayerAction = make(
  400,
  "invalid_player_action",
  "اختر سببًا واكتب ملاحظة من 10 إلى 300 حرف.",
  "Choose a reason and write a note of 10 to 300 characters.",
);
export const invalidPlayerSearch = make(
  400,
  "invalid_player_search",
  "اكتب 3 أحرف على الأقل من اسم المستخدم، أو رقم جوال سعوديًا، أو بريدًا كاملًا.",
  "Type at least 3 characters of a username, a Saudi mobile number or a full email.",
);
export const usernameUnchanged = make(
  409,
  "username_unchanged",
  "هذا هو اسم المستخدم الحالي للاعب.",
  "That is already the player's username.",
);
export const alreadyBanned = make(
  409,
  "already_banned",
  "هذا الحساب محظور بالفعل.",
  "This account is already banned.",
);
export const notBanned = make(
  409,
  "not_banned",
  "هذا الحساب غير محظور.",
  "This account isn't banned.",
);
export const playerInactive = make(
  423,
  "player_inactive",
  "لا يمكن لهذا الحساب أن يحصل على نقاط الآن.",
  "This account can't receive points right now.",
);
export const invalidWord = make(
  400,
  "invalid_word",
  "اكتب كلمة من حرفين أو أكثر بلا أرقام أو رموز، واختر اللغة وطريقة المطابقة.",
  "Type a word of 2 or more letters with no digits or symbols, and choose its language and match.",
);
export const wordExists = make(
  409,
  "word_exists",
  "الكلمة موجودة في القائمة.",
  "That word is already on the list.",
);
export const invalidAllowWord = make(
  400,
  "invalid_allow_word",
  "اكتب كلمة واحدة من حرفين أو أكثر بالعربية أو الإنجليزية، بلا أرقام أو رموز.",
  "Type one word of 2 or more Arabic or English letters, with no digits or symbols.",
);
export const allowWordListed = make(
  422,
  "allow_word_listed",
  "هذه الكلمة في قائمة الكلمات المحظورة أو قريبة من إحداها، فلا يمكن السماح بها هنا. تواصل مع الفريق التقني لإضافة اسم حقيقي.",
  "That word is on the blocked list or too close to one, so it can't be allowed here. Ask the technical team to add a real name.",
);
export const allowWordUnsafe = make(
  422,
  "allow_word_unsafe",
  "السماح بهذه الكلمة يُمرّر اسمًا مسيئًا، فلا يمكن إضافتها هنا.",
  "Allowing that word would let an abusive name through, so it can't be added here.",
);
export const blockLimit = make(
  409,
  "block_limit",
  "بلغت حد الحظر، وهو 500 شخص. ألغِ حظر أحدهم أولًا.",
  "You've blocked 500 people, the most allowed. Unblock someone first.",
);
/** A report that names no kind, reason or target the lists know, or a note that is too long (T-705b). */
export const invalidReport = make(
  422,
  "invalid_report",
  "تحقق من البلاغ وحاول مرة أخرى.",
  "Check the report and try again.",
);
/** Ten reports in an hour or thirty in a day (T-705b). */
export const tooManyReports = make(
  429,
  "too_many_reports",
  "أرسلت بلاغات كثيرة. حاول مرة أخرى لاحقًا.",
  "You've sent many reports. Try again later.",
);
/** An unpublish or a republish without a listed reason or a note of 10 to 300 characters (T-705b). */
export const invalidHold = make(
  400,
  "invalid_hold",
  "اختر السبب واكتب ملاحظة من 10 إلى 300 حرف.",
  "Choose a reason and write a note of 10 to 300 characters.",
);
/** Republishing something Questify had not unpublished (T-705b). */
export const notUnpublished = make(
  409,
  "not_unpublished",
  "هذا المحتوى منشور.",
  "This is already published.",
);
/** Closing reports with an action (an unpublish, a suspension, a rename, a ban) that is not in place (T-705b, RP409). */
export const outcomeNotTaken = make(
  409,
  "outcome_not_taken",
  "لم يُنفَّذ هذا الإجراء بعد. نفّذه أولًا ثم أغلق البلاغات به.",
  "That action hasn't been taken yet. Take it first, then close the reports with it.",
);
/** The database wall on a quest Questify unpublished: the team cannot show it again (T-705b, HD423). */
export const contentHeld = make(
  423,
  "content_held",
  "ألغى فريق Questify نشر هذا المحتوى. عدّله، ثم تواصل معهم لإعادة نشره.",
  "The Questify team unpublished this. Edit it, then contact them to publish it again.",
);
/** An admin erase whose typed username does not match the account (T-708, DR409): nothing changed. */
export const eraseConfirmationRequired = make(
  409,
  "confirmation_required",
  "اكتب اسم المستخدم كما هو تمامًا لتأكيد الحذف.",
  "Type the username exactly as it is to confirm the deletion.",
);
/** The owner email change (T-701b, migration 0130, EC codes). */
export const emailTaken = make(
  409,
  "email_taken",
  "هذا البريد مستخدم في حساب آخر.",
  "Another account already uses this email.",
);
export const sameEmail = make(
  409,
  "same_email",
  "هذا هو بريد الدخول الحالي.",
  "This is already the sign-in email.",
);
export const emailChangePending = make(
  409,
  "email_change_pending",
  "يوجد تغيير بريد مفتوح لهذا الحساب. ألغِه أولًا.",
  "This account already has an open email change. Cancel it first.",
);
export const emailChangeClosed = make(
  409,
  "email_change_closed",
  "انتهى هذا التغيير ولم يعد ينتظر الرمز.",
  "This change is no longer waiting for its code.",
);
export const ownerIsAdmin = make(
  403,
  "owner_is_admin",
  "لا يتغير بريد حساب مشرف من هنا.",
  "An admin account's email can't be changed here.",
);
export const ownAccount = make(
  403,
  "own_account",
  "لا يمكنك تغيير بريد حسابك من هنا.",
  "You can't change your own account's email here.",
);
export const invalidEmailChange = make(
  422,
  "invalid_email_change",
  "راجع البريد الجديد وطريقة التحقق والسبب (من 10 إلى 300 حرف).",
  "Check the new email, the identity check and the reason (10 to 300 characters).",
);
export const ownerInactive = make(
  422,
  "owner_inactive",
  "حساب المالك موقوف.",
  "The owner's account is disabled.",
);
export const tooManyEmailChanges = make(
  429,
  "too_many_email_changes",
  "بدأت 3 تغييرات لهذا الحساب اليوم. حاول غدًا.",
  "Three changes were started for this account today. Try tomorrow.",
);
export const codeNotSent = make(
  503,
  "code_not_sent",
  "تعذّر إرسال الرمز. تحقق من البريد.",
  "We couldn't send the code. Check the address.",
);
export const emailChangeLinkInvalid = make(
  404,
  "email_change_link_invalid",
  "انتهت صلاحية الرابط أو أُغلق التغيير. تواصل مع دعم Questify.",
  "This link has expired or the change is closed. Contact Questify support.",
);
export const wrongCodeOrPassword = make(
  422,
  "wrong_code_or_password",
  "الرمز أو كلمة المرور غير صحيحة.",
  "The code or the password isn't correct.",
);
/** Support gives an earlier phone number or email back (ADR-859): why it got no link. Only the console shows these. */
export const contactPresent = make(
  409,
  "contact_present",
  "هذا الرقم أو البريد على الحساب الآن.",
  "This number or email is on the account now.",
);
export const contactNotKnown = make(
  409,
  "contact_not_known",
  "لم يكن هذا الرقم أو البريد على هذا الحساب.",
  "This number or email was never on this account.",
);
export const contactChangeTooOld = make(
  409,
  "contact_change_too_old",
  "مضى على آخر تغيير أكثر من 90 يومًا.",
  "The last change is more than 90 days old.",
);
export const contactUsedElsewhere = make(
  409,
  "contact_used_elsewhere",
  "هذا الرقم أو البريد على حساب آخر أو محظور.",
  "This number or email is on another account, or it is banned.",
);
export const accountIsBanned = make(
  409,
  "account_is_banned",
  "هذا الحساب محظور. ارفع الحظر أولًا.",
  "This account is banned. Lift the ban first.",
);
export const tooManyContactReturns = make(
  429,
  "too_many_contact_returns",
  "بلغت المحاولات 5 لهذا الحساب خلال 24 ساعة. حاول غدًا.",
  "Five tries were made for this account in 24 hours. Try tomorrow.",
);
export const linkNotSent = make(
  503,
  "link_not_sent",
  "تعذّر إرسال الرابط. تحقق من الرقم أو البريد وحاول مرة أخرى.",
  "We couldn't send the link. Check the number or email and try again.",
);
/** The person's link after support opened the way back: unknown, over, replaced or closed. */
export const accountLinkInvalid = make(
  410,
  "account_link_invalid",
  "لم يعد هذا الرابط صالحًا. تواصل معنا إن احتجت إلى رابط جديد.",
  "This link no longer works. Contact us if you need a new one.",
);
/** The review demo's meet code (T-710b): every fictional player has met the reviewer on this quest, or is at its cap. */
export const reviewNoneLeft = make(
  409,
  "none_left",
  "التقيت بكل اللاعبين في العرض التجريبي.",
  "You have met every player in the demo.",
);
export const emailChangeLocked = make(
  429,
  "email_change_locked",
  "استُنفدت المحاولات. اطلب من دعم Questify البدء من جديد.",
  "No tries are left. Ask Questify support to start again.",
);
/** The notice to the old address could not be sent, so the held change closed (ADR-815). */
export const emailChangeNoticeFailed = make(
  503,
  "email_change_notice_failed",
  "تعذّر إرسال الإشعار إلى بريدك القديم، فأُغلق التغيير. اطلب من دعم Questify البدء من جديد.",
  "We couldn't notify your old address, so the change was closed. Ask Questify support to start again.",
);
/** The moderation addresses card (T-701b, MA422). */
export const invalidModerationAddress = make(
  422,
  "invalid_moderation_address",
  "أدخل بريدًا صحيحًا أو اتركه فارغًا.",
  "Enter a valid email or leave it empty.",
);

// ---------------------------------------------------------------- signed-in devices and sessions (T-810c)
export const reauthRequired = make(
  403,
  "reauth_required",
  "أكّد هويتك أولًا بالرمز الذي نرسله إليك.",
  "Confirm it's you first with the code we send you.",
);
export const currentDevice = make(
  422,
  "current_device",
  "هذا هو الجهاز الذي تستخدمه الآن. استخدم تسجيل الخروج بدلًا من ذلك.",
  "This is the device you're using. Use Sign out instead.",
);
export const noContact = make(
  422,
  "no_contact",
  "لا تتوفر هذه الوسيلة في حسابك. اختر الوسيلة الأخرى.",
  "Your account has no contact of that kind. Choose the other one.",
);

// ================================================================ photos (T-301b)
/** The server has no photo bucket set up: photo quests and ticket photos are off. */
export const photosOff = make(
  503,
  "photos_off",
  "إرسال الصور غير متاح الآن.",
  "Photos aren't available right now.",
);
/** The bucket did not take or confirm the photo in time: nothing was attached; send it again. */
export const storageUnavailable = make(
  503,
  "storage_unavailable",
  "تعذّر حفظ الصورة. حاول مرة أخرى.",
  "We couldn't save the photo. Try again.",
);
/**
 * The media database already holds other bytes at this upload's key (MB409, T-814): the slot was given back, so the
 * next send gets a fresh one. Answered once, instead of a 503 on every retry until the slot is swept.
 */
export const photoSendAgain = make(
  409,
  "photo_send_again",
  "تعذّر حفظ الصورة. أرسلها مرة أخرى.",
  "We couldn't save the photo. Send it again.",
);
/** The media route's read gate is full or the media database did not answer (T-814): `Retry-After: 1`. */
export const mediaBusy = make(
  503,
  "media_busy",
  "تعذّر تحميل الصورة الآن. حاول بعد قليل.",
  "We couldn't load the photo right now. Try again shortly.",
);
/** The bytes are not a JPEG, PNG or WebP (HEIC among them), whatever the request said they were. */
export const photoType = make(
  415,
  "photo_type",
  "أرسل صورة بصيغة JPEG أو PNG أو WebP.",
  "Send a JPEG, PNG or WebP photo.",
);
/** The photo could not be decoded: truncated, damaged, or larger than 32 million pixels. */
export const photoUnreadable = make(
  422,
  "photo_unreadable",
  "تعذّرت قراءة الصورة. التقط صورة أخرى أو اختر غيرها.",
  "We couldn't read this photo. Take or pick another one.",
);
/** The upload is over 8 MB. */
export const photoTooLarge = make(
  413,
  "photo_too_large",
  "حجم الصورة أكبر من 8 ميغابايت. اختر صورة أصغر.",
  "That photo is larger than 8 MB. Choose a smaller one.",
);
/** Five photos sent in 30 minutes are still waiting to be used: try again after `Retry-After`. */
export const tooManyPhotos = make(
  429,
  "too_many_photos",
  "أرسلت صورًا كثيرة. حاول بعد قليل.",
  "You've sent many photos. Try again shortly.",
);
// ================================================================ organizer images (ADR-829)
/** A save names an image that is not a stored image of this event of the field's kind; `field` says which. */
export const imageUnknown = make(
  422,
  "image_unknown",
  "تعذّر العثور على الصورة. ارفعها من جديد.",
  "We couldn't find this image. Upload it again.",
);
/** The event is archived or suspended: it takes no new image. */
export const imageEventClosed = make(
  409,
  "image_event_closed",
  "لا يمكن رفع صور لهذه الفعالية الآن.",
  "This event can't take new images right now.",
);
/** Thirty images in ten minutes, or 200 the event has not used yet: try again after `Retry-After`. */
export const tooManyImages = make(
  429,
  "too_many_images",
  "رفعت صورًا كثيرة. استخدم ما رفعته أو حاول بعد قليل.",
  "You've uploaded many images. Use them or try again shortly.",
);
/** The photo id is not the caller's stored, unused upload for this event (or it expired after 30 minutes). */
export const photoUnusable = make(
  422,
  "photo_unusable",
  "انتهت صلاحية الصورة. التقطها أو اخترها من جديد.",
  "This photo has expired. Take or pick it again.",
);
/** A photo-only quest was sent text alone. */
export const photoRequired = make(
  422,
  "photo_required",
  "تلزم صورة هنا. حدّث التطبيق إن لم تجد خيار الصورة.",
  "A photo is needed here. Update the app if you don't see a photo option.",
);
/** A photo was sent for a quest that takes text only. */
export const photoNotAccepted = make(
  422,
  "photo_not_accepted",
  "لا تُقبل الصور هنا.",
  "Photos aren't accepted here.",
);
/** What a submission quest accepts cannot change once it has a submission (migration 0193). */
export const acceptsLocked = make(
  409,
  "accepts_locked",
  "لا يمكن تغيير نوع الإجابة بعد وصول إجابات.",
  "The answer type can't change once submissions arrive.",
);
/** A photo wall pick of more than 20, a repeat, or a photo that cannot go on screen now (migration 0195, PW422). */
export const invalidPhotoWall = make(
  422,
  "invalid_photo_wall",
  "اختر 20 صورة على الأكثر من الصور المعتمدة التي سمح أصحابها بعرضها.",
  "Pick up to 20 approved photos their owners allowed on screen.",
);
/** Only a photo submission goes on screen (migration 0195, PW422 `not_photo`). */
export const photoOnly = make(
  422,
  "photo_only",
  "تُعرض الصور فقط على الشاشة.",
  "Only photos go on screen.",
);
