# Open questions: the long texts

> The full text of the questions on [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md), as it stood on 24 December 2026: reasons, options, measurements.
> The short page is right where the two differ. An answered question takes its text along to [`questions-answered.md`](questions-answered.md).

## Business & launch

| ID | Question | Why it matters | Stage |
|---|---|---|---|
| Q-022 | Is there a first pilot event, and a target date? **2026-10-21: not yet (with Q-077).** | Sets the roadmap and the first-release cut | 3 / 8 |

## Compliance & legal

These came from `STORE_COMPLIANCE.md` (its SC-## IDs are shown). Compliance questions that
overlap the ones above were merged into them.

| ID | Question | Why it matters | Who answers | Stage |
|---|---|---|---|---|
| Q-040 (SC-02) | Organizers fund the prizes, but Apple 5.3.1 says the developer must sponsor contests. Is naming Questify as administrator, with the organizer as prize provider, enough? | It could cause a rejection; Apple's documentation doesn't say | Apple (ask in the first submission's notes) + counsel | 8 |
| Q-041 (SC-03) | Does an organizer's leaderboard with prizes at a commercial event count as a Ministry of Commerce "commercial competition" that needs a Chamber licence? And at internal corporate events? | Decides whether organizers can set up rank prizes themselves | Counsel | 3 |
| Q-042 (SC-04) | What age counts as full legal capacity for PDPL consent? Can attending an event be the legal basis for 13–17-year-olds instead of guardian consent? | Shapes sign-up and the minimum age | Counsel | 1 Interim (ADR-084): 13–17s use the app like adults, including marketing if they opt in; counsel to confirm. |
| Q-043 (SC-05) | Is Questify a controller, joint controller or processor of attendee data at an organizer's event? | Decides who answers data requests, who reports breaches, and the organizer agreement | Counsel + Dhia | 3 Wallet passes (ADR-091) store a username and numbers in Apple and Google accounts outside the Kingdom; **user states the lawyer accepts it (2026-10-17); to be confirmed in the lawyer review.** |
| Q-044 (SC-06) | Are registration on SDAIA's National Register and a data protection officer mandatory for Questify? | A legal obligation, or voluntary | SDAIA self-assessment + counsel | 8 |
| Q-047 (SC-11) | Has Saudi Arabia's draft Consumer Protection Law (Arabic-only information duties) been enacted? | Arabic duties and the competition rules it references | Counsel | 8 |
| Q-049 (SC-14) | Which Play Console declarations (EU trader status, app content) apply to this account? | Not verifiable before the account exists | Check at account setup | 8 |
| Q-051 (SC-17) | How long must prize-fulfilment and moderation records be kept after an account is deleted? | Retention wording in the privacy policy and the deletion page | Counsel | 8 |
| Q-088 | Organizer legal text v0 (FR-1726, `legal/organizer-*.md`): (a) refund and cancellation terms for a paid event; (b) the notice Questify gives before ending an organizer's terms; (c) how long event data stays after an organizer account ends, and whether the organizer gets a final export; (d) the breach-notice window to organizers and the sub-processor change notice; (e) audit rights; (f) whether to keep the indemnity and suspension for an unpaid invoice. No requirement yet describes what organizer account deletion (ADR-077) does to events, players' event data and open prize reservations | The drafts leave these as placeholders; T-101 records acceptance of these versions | Counsel (T-807) + user | 8 |
| Q-085 | Player legal text v0 (T-119, `legal/`): (a) the legal basis to name for each processing purpose (contract, consent, legal duty, legitimate interest); (b) the response time we promise for data-subject requests; (c) the wording and reach of the liability limit; (d) the dispute forum (courts of a named city, or arbitration). | The drafts leave these as placeholders or generic text; PDPL Art. 12–13 and SDAIA's guideline expect the legal basis and response times stated | Counsel (T-807) | 8 |

## Technical

| ID | Question | Why it matters | Stage |
|---|---|---|---|
| Q-034 | SMS and email providers? Price per login SMS in Saudi Arabia, and what a 20,000-player event costs (Questify absorbs it, ADR-099) **Stage 6:** SMS shortlist is Msegat or Taqnyat (ADR-103); get written quotes and register a sender name (SAR 230 a year, commercial registration + Chamber letter). Email provider still open: prefer the cloud's in-region email service **Checked 2026-10-19:** Msegat needs a valid Saudi commercial registration (individuals cannot subscribe), takes 3–7 business days to open the account and 3–7 more to activate a sender name through the Jaber system (SAR 230 a year, English-only sender names, Chamber of Commerce authorization letter). One point per SMS; Arabic text splits at 70 characters per segment, so keep OTP texts short. Unified price on all Saudi networks. A SAR 699 one-year package exists but its message count was not shown. The API can require a static server IP (can be switched off). Taqnyat figures are in INTEGRATIONS.md. **Update 2026-10-19: Msegat is in use (active account, services and ads senders, user's statement). Integration notes are in INTEGRATIONS.md. Still needed: Msegat's quote at volume and delivery-receipt details.** **Interim email path (ADR-117, T-107):** player sign-in codes by email go through the staff Gmail mailbox (Resend as backup) with their own budget of 1,000 a day; a Workspace mailbox's daily sending cap makes this a limit for large events that lean on email, so the player email provider is still to be chosen here. | Saudi sender-ID registration; the SMS bill is unbounded by event size | 6 |
| Q-070 | Deferred deep link on iOS (F-71): is "the event page copies the code, the app offers a one-tap paste button" reliable and allowed, with no fingerprinting or tracking SDK (PD-27)? Android uses the Play install referrer **Stage 6 proposal:** the event page copies the link on tap; after install a "Paste event code" button reads it; Android uses the install referrer. No fingerprinting: shared venue Wi-Fi makes it unreliable. Confirm in the grill | Decides whether "scan → install → land in the event" works on iPhone or needs a second scan | 6 |
| Q-074 | Tuning values and their defaults: My QR grace period; the rotation interval of screen QR codes (30–60 s); thresholds for the flags ("far from the venue", impossible speed, bursts); "running low" for stock and uploaded codes; how long pickups stay reserved by default | The SRS states the behaviors; the numbers need real-world testing. Organizers adjust some per event | 6 |
| Q-075 | Retention periods per data type: location readings, photos, help tickets, logs, closed-event data, inactive accounts, organizer exports, the deletion fingerprint (FR-1704). Closed-event data never includes the permanent record FR-751 keeps: score, `final_rank`, `souvenir_receipt`, `player_item`, XP and achievements stay (ADR-337, T-410) | The privacy policy must state a period per type (`STORE_COMPLIANCE.md` §4); PDPL minimization. Interim (T-301b, ADR-828): photos are deleted 365 days after their event ends | 8 (counsel, with Q-051) |
| Q-076 | Wallet passes: does Apple allow an organizer's logo and name on a Questify-signed pass, and does a Pass Type ID on the personal developer account (ADR-010) work for this? Do both wallets accept the Questify frame design? **Stage 6:** the signing certificate can be made without a Mac (OpenSSL on Windows plus the Apple developer web portal). Whether the personal account works for a Pass Type ID is not checked | The pass design depends on it | 6 / 8. **User states yes, Apple allows an event logo on a wallet pass (2026-10-17); not independently checked.** |
| Q-077 | When is the first event, and what is cut if the build runs long? The user chose no review point and no cut order (Stage 5, 2026-10-17). **2026-10-21: no pilot event yet; keep building in task order (user).** | v1 holds about 510 requirements for a team of one developer plus Claude; without a date or a cut order the first event can slip indefinitely | 8 |
| Q-078 | The stores list the individual (Dhia) as seller (ADR-010), but a company signs the organizer contracts and invoices (ADR-076). Which party is named as the controller of player data in the privacy policy and terms, and who is responsible to organizers and players? | Decides the wording of the privacy policy, terms and organizer DPA (with Q-043) | 8, counsel |
| Q-080 | Name display (ADR-106): may other players see a player's full name when the owner chooses it? What must the join card say, and does PDPL data minimization allow it? Applies to the event ranking, big screen and profile cards | Relaxes the rule that only username and avatar are public (FR-120, ADR-032); privacy-law question | 8 (counsel) |
| Q-081 | Tickets (ADR-105): is 'one reply, then closed' enough for event teams and players, or do we allow one follow-up? Which response-time targets apply to the Questify queue? | Players cannot follow up in the same ticket | 8 |
| Q-084 | Audit log retention and anonymisation (T-004): how long are audit entries kept, and how does a player's deletion anonymise entries that name them, when the table refuses every change? Today no entry names a player (actors are staff, admins and the system), so nothing waits on it yet | The privacy policy needs a period (Q-075); the first player-facing entry (T-1xx) needs the anonymisation path designed first | 8 (counsel, with Q-075) |
| Q-083 | (2026-10-21: the user keeps Gmail alone while its mail does not land in spam; the Resend backup and its domain are skipped for now, and would use the same domain as Gmail.) (2026-10-20: the user chose the Gmail API from `questify@nafes.com` (nafes.com Google Workspace), ADR-112; still open for counsel: Google is a foreign provider.) Final email provider for staff sign-in codes and invites: keep Gmail (dedicated account) with Resend as backup, or a provider in Saudi Arabia? Gmail has a daily send cap and puts the codes through a foreign provider | Staff codes and the data map (NFR-020); the stop-gap is in `INTEGRATIONS.md`. Needs a domain for the Resend backup and counsel's view (T-807) | 8 |
| Q-107 | Booths (FR-909): the owner limits an operator to chosen quests today (T-204). Should a booth exist as its own thing (a named place grouping quests, with its own station screen), and when? Claude's recommendation: wait until an organizer asks; quests cover a station today | A booth model changes the operator limit and the station picker; nothing waits on it now | 9 |
| Q-115 | Retention of join answers and guest lists (T-212, Q-075): a guest list holds contacts of people who may never sign up. Should it be purged a set time after the event ends, and are a player's answers erased when they delete their account (T-217) or only with the event's data? Built: both stay with the event; answers go when the enrollment goes. Claude's recommendation: purge guest lists 30 days after the end, erase answers with the account | PDPL minimization; the deletion flow (T-217) and the retention job need the rule | 8 (counsel) |
| Q-095 | Player legal steps (T-110): (1) when a new terms or privacy version is published, the app asks on launch but player routes keep working until the player accepts; should every route refuse until then (T-707's forced re-acceptance)? (2) A 13–17-year-old accepts the terms before the birth year is asked (the code screen comes first); does counsel need a guardian step or a different order (Q-042)? (3) Acceptance records are erased with the account (T-217) unless counsel wants them kept as proof (Q-051, Q-075). Claude's recommendation: keep launch-time asking, ask counsel (2) and (3) in the T-807 batch | Proof of consent and minors' consent against friction at sign-up | 7 |
| Q-093 | Login SMS ceilings (T-107): the whole platform may send at most 5,000 sign-in SMS an hour (a warning in the log at half), and each number 5 an hour and 10 a day. The platform ceiling is a brake on SMS pumping (ADR-099: Questify pays every SMS); a 20,000-player event whose crowd all signs in within an hour would hit it, and players beyond it are offered email. Claude's recommendation: keep 5,000 until the Msegat quote at volume is known, then set it from the largest booked event (about a quarter of its players an hour) | The SMS bill's worst case against a big event's opening rush | 6 |
| Q-092 | Account deletion and the points ledger (found in T-105): FR-126 and T-217 say deleting an account removes the player's points, but FR-317 and NFR-019 make the ledger append-only for every role. Claude's recommendation (same as Q-086): deletion anonymises the player row, the ledger rows stay (event totals and rankings stay right), the completion's `device_id` is cleared, and the profile and rankings stop showing the player | T-217's design and the privacy policy's wording | 8 (with Q-086 and counsel) |
| Q-091 | Do the shared time helpers (`packages/shared/src/time/event-time.ts`: `formatToParts` with a `timeZone`, the Gregorian calendar and Latin digits in Arabic) behave the same on Hermes in the player app as in Node? Check once on a development build (T-009) before T-113 shows event times | Event times on the phone; a wrong zone or Hijri date on Android would mislead players | 6 (with T-009) |
| Q-086 | Account deletion and points (found drafting T-119): FR-126 says deleting an account removes the player's points, but FR-1739 and NFR-019 keep the append-only points record with the player's identity removed. Which wins? Claude's recommendation: keep the ledger rows, anonymized (the ledger is append-only and event totals must stay correct), and say "your points are removed from your profile and rankings" in the policy | The privacy policy wording (`legal/privacy-policy.md` §deletion) and T-217's design | 8 (with counsel, T-807) |
| Q-090 | Team invites (T-101): an invited editor accepts no organizer documents (the terms and DPA bind the organizer, which the owner accepted). Is that enough, or must each editor accept the content rules personally? Also: the team list shows emails, not names (staff accounts have no name; UX §3.12 shows names). Add a name field to staff accounts? | Decides the invite screen and the team list | 8 (with counsel for the first part) |

## Q-131 — The official rules' winner wording (2026-10-23, T-214; counsel)
The fixed rules block (`rules.howWinners`) says winners are those with the highest final score "as confirmed by the
organizer after the event ends", ties going to whoever reached the score first, with the team, staff, banned players
and the exclusion list unable to win. Counsel should confirm this wording (Arabic and English) is enough for a
contest's official rules in Saudi Arabia and for Apple 5.3 (with Q-040).

## Q-142 — Handed-over prize records after deletion (2026-10-24, T-217, with Q-051)
ADR-178 keeps handed-over records attached to the anonymised enrollment, so they hold nothing personal. Counsel: is
that enough for FR-128, or must they be deleted after a set period (which would need a ledger exception)?

## Q-143 — Acceptance records and the username after deletion (2026-10-24, T-217, with Q-095)
The plan erases the player's acceptance records and username history, and frees the username for anyone at once.
Agree, or should acceptances be kept as proof of consent (counsel) and the name held back for some days?

## Q-173 — Meet-someone proof (2026-10-24, T-303c)
ADR-209: since My QR is fixed (ADR-137), a meet quest uses its own code: shown from the meet quest in the app, alive for
one minute, used up by the first meeting, and both players are paid together or not at all. Meeting needs a connection
on both phones. Agree, or a longer life, a typed fallback, or the shown player confirming each meeting in their app?
Also (build, 2026-10-23): should the app raise the screen's brightness while the code shows? It needs `expo-brightness`, a native module, so a new EAS build; without it a dim phone may scan slower.

## Q-178 — Mini-game levels (2026-10-24, T-305)
ADR-215 and the plan's table: memory match 6, 8 or 10 pairs in 120 seconds (medium within 20 moves, hard within 22);
slide puzzle 3×3 lightly or fully shuffled in 180 seconds, or 4×4 in 300 seconds. A round is flagged as unlikely after
3 lucky first-sight matches on easy and 4 on medium and hard (built 2026-10-24: 3 flagged over 1% of honest rounds at
the larger boards), or a puzzle solved in fewer moves than its shuffle at under 300 ms a move. Keep as a start and tune
after a playtest?

## Q-182 — Catch and tap rush levels (2026-10-24, T-305c plan)
ADR-218 and the plan's table: catch 45 s with 30, 40 or 50 items (pass at 20, 30 or 40 caught); tap rush 30 s with a
score of 20, 28 or 34 to pass, a miss costing a point. Keep as a start and tune after a playtest?

## Q-187 — Community payout numbers (2026-10-24, T-306 plan)
ADR-223: rewards paid in batches of 500 players, up to 2 seconds of work every 5 seconds (10,000 players paid within
about 30 seconds); final results wait until every community reward is paid, and the owner can press "Settle and pay now" instead of
waiting. Keep as a start?

## Q-207 — The wallet pass at kiosks (2026-10-24, T-309b plan)
F-274 says stations, kiosks and the prize desk accept the wallet pass's fixed ID code; ADR-242 makes kiosks read only
the live code (a fixed code works from a screenshot for ever, and no one watches a kiosk). Recommended: kiosks refuse the
pass's fixed code as they refuse My QR (stations and the prize desk still accept it), and F-274 is amended when the pass
is built. Or should kiosks accept the pass, with ADR-091's risk and no one watching?

## Q-210 — Help-desk ticket retention (2026-10-24, T-310 plan, with Q-075)
ADR-248: tickets are deleted 90 days after the later of their event's end and their sending (sending closes 30 days
after the end; prize claims run up to 60 days), and at once with the account. Agree, or keep them longer for disputes?
Closed part (CTO code review, 2026-10-24): no ticket escapes the sweep, since every event out of draft has an end
(`event_times_once_active`) and tickets cannot be sent in a draft. The length (90 days) stays open for Dhia and counsel.

## Q-217 — Arabic lines for Dhia's eye (2026-10-24, T-311b)
The lines most worth a read are in ADR-253: «{questOne} للجميع» (community quest), «{questOne} بوقت محدود!» (flash
quest), «المحطة غير متاحة الآن» (operator cards), «انتهى الوقت المحدد», «المستلم» (manual award search), «لا شيء في نطاق
عملك يعرض رمز QR على شاشة», «بالترتيب: يفتح كل عنصر ما بعده». Several Arabic lines no longer name the quest at all.

## Q-221 — Counsel: Questify reading an escalated ticket (2026-10-24, T-312 plan, with Q-075 and Q-210)
T-310 told players "Only you and the event team can see this". With escalation the line becomes "... If they ask
Questify for help, the Questify team can see it too", shown before sending. Does the privacy policy need more?

## Q-228 — The dashboard still says "player" in about 100 texts (2026-10-25, T-311c)
FR-941 asks the dashboard to use an event's renamed "player" word everywhere; T-117 did the page titles and a few
fields. About 100 texts the dashboard names (rewards, prizes, flags, guests, join setup, results) still say "player",
and the same goes for "operator". T-311c did the quest and category words only, as asked. Recommended: a T-311d that
turns them into `{playerOne}`/`{playerMany}` placeholders with the same guard test, Standard bar. Agree?

## Q-247 — T-403c: seeded names, public badge names, points on the history (2026-10-26, T-403c build)
1. The Arabic pass over the seeded names (migration 0065, the app shows the API's text as sent): رحّالة, صائد المهام,
   جوّاب المدن are fine. Recommended: "نخبة العشرة" becomes "العشرة الأوائل" (the natural Arabic for Top Ten) and
   "يدٌ واحدة" loses its tanween mark ("يد واحدة"). 0065 is undeployed, so the two seed values can change in place;
   Done 2026-10-26 (T-403c close-out): both applied in 0065 in place; no test pinned the old names.
2. The public profile's `achievements` hold ids and tiers only. The app reads the viewer's own catalog for names and
   art. Recommended: leave it. Alternative: add `name` and `visualKey` to the public DTO (an API change).
3. The history shows no points (the event's currency word is not in `GET /v1/me/event-history`). Recommended: leave it;
   add the currency's name and icon to the answer only if a points line is wanted.
4. Needs a phone check once a build exists: release Hermes, right to left, Reduce Motion, the toasts and the level-up
   card, the badges at 64 pt.
**Answered (developer, delegated by Dhia, 2026-10-27):** items 2 and 3 left as built (ADR-281 accepted): public badges stay ids and tiers, the history shows no
points. Item 4 stays open until a phone build exists.

## Q-280 — For Dhia and counsel (legal): the disclosure wording for a sponsored challenge (2026-10-27, T-406 plan)
Is "برعاية {name}" / "Presented by {name}" enough disclosure for a paid placement under Saudi advertising rules, or must
it say "إعلان" / "Ad"? Google Play's help says its "Contains ads" label does not cover paid product placement but that
placement must follow local law; sponsored native content would count as an ad. If counsel requires an ad label, the
Play and App Store ad answers (PD-27) need a fresh look before the first sponsored challenge goes live.

## Q-283 — The T-406b screens' small choices (2026-10-27, T-406b build)
Recommended (ADR-314): two cards on the Profile until Questify Home, hidden when a game is null or the read fails and
promising no XP amount before a finish; a reveal after every answer that waits for Next; the grid and keyboard in the
word's language; marks by colour plus a glyph plus a border style, with a legend; a refused guess keeps the letters; a
finish reloads the profile, syncs and shows the level-up card; the next-date line from the phone's clock ("tomorrow" or
a weekday). Agree? Phone check owed: the RTL grid, the Arabic keyboard size on a small phone, VoiceOver and TalkBack
on tiles and options.
**Answered (developer, delegated by Dhia, 2026-10-27):** Yes, as recommended (ADR-314).

## Q-286 — For Dhia and counsel (legal): who may be asked for marketing consent (2026-10-27, T-407 plan)
PDPL IR Art. 11 asks consent from a person with full legal capacity, and STORE_COMPLIANCE §3.1 leaves the age "to check with
counsel" (commonly 18). Built around it (ADR-317): a player whose birth year does not prove 18 (this year minus birth
year under 19) is never shown the consent step and cannot turn a channel on; they can turn any off. Counsel to say
whether the age is 18, and whether a guardian's consent will ever be offered for 13 to 17. Changing the age is one number
in `marketing_adult`.

## Q-288 — For Dhia and counsel (legal): the consent wording and the promotional sender (2026-10-27, T-407 plan)
The consent text shown per channel (what is sent, who sends it, that it is optional, how to stop) is written in Arabic
and English in `messages.ts` (T-407b) and versioned (`MARKETING_TEXT_VERSION`), and needs counsel's approval before
launch (PDPL Art. 25, IR Art. 29, CST 4.6.6.1, Apple 4.5.4). The promotional SMS sender ("Questify-AD") and its
registration are Q-034; nothing is sent yet, so nothing waits on this.

## Q-289 — For counsel (legal): proof of consent after an account is deleted (2026-10-27, T-407 plan)
Built: deleting an account erases its consent log, state and preferences (the data is personal, FR-127). If counsel says
proof of consent must be kept for a period after deletion (for example against a CST complaint), keep only the channel,
the yes or no, the method, the wording version and the time under the tombstone's id, with no contact, in a new
migration.

## Q-296 — The daily word guess lists: sources and a native reader (2026-10-27, T-406d build)
Recommended (ADR-327): English from SCOWL, Arabic from Wikidata Lexemes (CC0), cleaned and filtered as the ADR says, shipped as
two files in `data/word-lists/` for the console import. Two things need a person: an Arabic reader should skim a sample of
`guess-list-ar.txt` (generated verb forms, names filed as nouns) and the Arabic extra block list in
`scripts/build-word-lists.mjs`, and the team imports both files in the console before the first daily word goes live. If the
Arabic list is too loose, the console's remove import prunes it. Developer's call at the T-406d review; nothing waits on it.
**Answered (developer, delegated by Dhia, 2026-10-27):** accepted as recommended; ADR-327 Accepted. The Arabic skim stays with a native reader and does not block.

## Q-309 — T-410b build: the screens after the event, the share split, the refusal words (2026-10-27, T-410b build)
Recommended (ADR-340): the recap card and the shop's line on Home for active members once the event ended; the balance
"Closed" and no goal after the close; the Rewards tab swaps its catalog for a closed panel with the cancel note; the
recap card follows the phone's theme and language and names up to 3 souvenirs; the share is a pure sharer plus a native
wiring file with a source-scan guard; the dashboard shows when the shop closes, warns about a desk that ends first, keeps
the days read-only once closed and says each refusal in words. The other option for the card, a fixed poster layout in one
language, needs its own art and a language choice at share time. Developer's call at the T-410b code review.
**Answered (developer, delegated by Dhia, 2026-10-27):** accepted as recommended at the T-410b code review (89); ADR-340
Accepted, with the review's fold-in. The device check stays owed to Dhia (STATE): the restyled card (wood frame, parchment
panel, gold edge) as it looks in the shared image on Android and iOS.

## Q-344 - T-509 Cheers: what is decided without Dhia (2026-10-31)

**Recommended (developer):** the owner starts a cheers moment (1 to 30 minutes, 5 by default) from the Big screen page; while it is live the app shows five emoji reactions (heart, applause, fire, star, party) and the big screen runs the Cheers scene alone, floating them up with a running count of each; each player may send 30 a minute; the event's Cheers switch (on by default) sits on the same page. **Open:** whether 30 a minute is the right limit for a stadium-sized crowd (it is one constant in the database), whether a moment should interrupt a started finale (it does now), whether the reactions should be Questify's own 3D art instead of the platform's emoji (the brand deck asks for 3D icons; emoji render differently on an old TV), and whether the app should show a live counter. **Decided (developer, delegated by Dhia, 2026-10-31):** as recommended, ADR-377 accepted after the T-509 review (92 GO, 2026-10-31).

## Q-358 - T-606 layout: what is decided without Dhia (2026-10-31)

**Recommended (developer, ADR-391):** an event's layout is its bar order and Home block order with a hidden set, stored in
`event.config` (no migration); protected items are Home, the scan button, Profile, points and balance, prizes and results, and the
history and event info links; four approved presets in code; the owner or an editor edits it on a Layout page with a live preview.
**Open:** (a) FR-1749 also names the Questify home bar, the operator bar, the Profile rows, renaming and the icon choice, edited by the
Questify team in the console; only the event's bar and Home are built. Recommended: the rest waits for T-713 (the Questify home
layout editor) and a task of its own, since each is another screen with its own protected items. (b) The four presets' names and
orders are the developer's first set; the team may want others (a preset is one entry of `LAYOUT_PRESETS`). (c) Hiding the Quests tab
is allowed; if an event should always show it, add `quests` to the protected tabs (one line, and the preset and the check follow).
(d) The editor drags with the mouse and moves with the buttons; a touch drag is not built (the buttons work on a phone-sized
dashboard). (e) Not run on a phone: the bar's order and the Home blocks in the installed app need a check on a device.
**Decided (developer, delegated by Dhia, 2026-10-31):** as recommended; ADR-391 accepted after the T-606 review (93 GO).

## Q-361 - T-609 usage view: what is counted now, and who counts login SMS, promotional email, push and storage (2026-11-01)

**Recommended (developer, ADR-394):** the console's Usage page counts what the platform already records (events, players, invitations sent, alert
emails sent) per organizer and per event; the claim fix, the quest-item stock source and no real mail are as ADR-394 says. **Open:** FR-1730 also asks for
login SMS, promotional email, push volume and storage. Each needs a durable count with a producer: a per-day counter written by the player sign-in (tier A), by
the invitation sender and by the push worker, and a storage figure once photo uploads exist (Q-149, parked). Recommended: add one `usage_day` table
(event, day, metric, count) and let each of those three producers add a count in its own task (T-703 holds the console's other platform tuning), and keep the page
as it is until then. Not asked of Dhia: no product direction changes. **Decided (developer, delegated by Dhia, 2026-11-01):** as recommended; ADR-394 accepted.

## Q-362 - T-610 Home editor: what is decided without Dhia (2026-11-01)

**Recommended (developer, ADR-395):** the organizer's banner, quick links, featured item and cards are stored in the event's layout as plain,
bounded text; the taps are the agenda, map, shop, one quest or an https link (asked before it opens); the podium starts hidden; presets and
Reset to default keep the organizer's words. Questions for Dhia: (a) Is a plain text banner slide acceptable until pictures arrive (Q-149), or
should the banner wait for T-610b? (b) Should a web link ever open without asking, or only from a list of sites the Questify team allows (a link
to a stranger's site from inside a store app can be reported as unsafe)? (c) Should a text card or slide be refused if it holds a phone
number or an address (the announcement rule does), or is an organizer free to write "call 920..." on their own Home? (d) The podium
duplicates the ranking card a little: should it replace it by default on new events? (e) Not run on a phone: the slider, swipe in Arabic and the
link question were checked in tests and a browser preview only. **Decided (developer, delegated by Dhia, 2026-11-01):** as recommended after the T-610 review; ADR-395 accepted.

**(c) decided (developer, delegated by Dhia, 2026-11-01, T-610 review):** allowed. An organizer may write contact details in their own Home text; the audit guard checks key names only, so that text also sits in the layout audit entry (SECURITY.md, Home blocks). No filter is added; revisit only if a store reviewer or a complaint asks for one.

## Q-363 - T-611 ranking, Quests and shop layouts: what is decided without Dhia (2026-11-01)

**Recommended (developer, ADR-396):** the looks are choices in the event's layout; the defaults are today's look (list, scores shown, list,
list), so no live event changes; places only removes the score from the ranking answer and from the revealed results on the server; a
preset never changes the looks. Questions for Dhia: (a) Should places only also apply to the big-screen ranking scene (a venue screen
that shows scores beside an event set to places only)? FR-1832 names the player's ranking; the scene has its own picker. (b) Should
places only also hide the player's own points on Home (now: unchanged, it is their own record and balance)? (c) The shop's default is
"list" (stacked cards, as today) although the requirement names the grid first: keep? (d) Not run on a phone: podium and grids were checked by
layout maths, the dashboard preview and the Hermes bundle only; please look at an Arabic small Android phone. **Decided (developer, delegated by Dhia, 2026-11-01; T-611 review 93 GO):** (a) yes: the big-screen ranking scene follows places only, done in
migration 0106 (`screen_ranking` leaves the score out unless the layout says it is shown; the scene draws the place alone when no score comes); (b) keep:
the player's own points on Home stay as they are (their own record and balance); (c) the shop's default stays the list; (d) the phone check stays with
Dhia (an Arabic small Android phone: podium and grids). ADR-396 accepted.

## Q-364 - T-612 prize reservation and the desk sale: what is decided without Dhia (2026-11-01)

**Recommended (developer, ADR-397):** (a) the player confirms each sale on their own phone (Pay), not the operator's tap alone (ADR-137);
FR-1834's "when they confirm" is read as the player's Pay. (b) Digital rewards stay in the app when reservation is Off. (c) A sale needs a
My QR scan (later the wallet pass), not the name or phone search. (d) Turning Off needs the desk's place; reservations already made stand,
and the dashboard's confirmation names how many are still held. (e) The desk sells only while reservation is Off. (f) No push for an
offer. (g) The desk sees whether the player can buy each reward ("Not enough points", "Reached the limit", "Sold out"), never their balance.
The offer card names the desk's place. Questions for Dhia: is the player's Pay the confirmation you want (a), and should digital rewards
also move to the desk when Off (b)? Not run on a phone: please try Offer and Pay with two phones at a rehearsal. **Decided (developer, delegated by Dhia, 2026-11-01):** a to g as recommended: (a) rests on ADR-137, which Dhia accepted; (b) digital rewards stay in the app (the desk cannot hand over a code). ADR-397 accepted after the code review (93 GO). The two-phone rehearsal check stays with Dhia.

## Q-365 - T-613 event info page and the extra page: what is decided without Dhia (2026-11-01)

**Recommended (developer, ADR-398):** (a) the official rules cannot be hidden from the info page; (b) a contact can be an email address, a phone number or a website, and a tap opens the phone's mail or phone app (a website asks first); (c) the sponsors and the free text section of the builder's first list are not built, since Home's sponsors block and the extra page cover them; (d) the venue text is the address and opens maps by its words, and the venue pin is not sent to players; (e) the About text is edited on the Layout page, not in the event form; (f) the extra page holds text, lists and links, with pictures in T-613b. Questions for Dhia: should the maps button open at the venue pin instead of searching the venue's words (it needs the pin in the player's Home read), and do you want a sponsors list on the info page? Not run on a phone: please open Event info and the extra page on an Arabic small Android phone. Decided (developer, delegated by Dhia, 2026-11-01; T-613 review 86, its MAJOR fixed): ADR-398 accepted.

## Q-366 - T-614 event text overrides: what is decided without Dhia (2026-11-02)

**Recommended (developer, ADR-399):** (a) the approved list is the six bar names (Home, Quests, Scan, Rewards, Ranking, Profile), which are also the screen and shop titles; (b) the currency word is edited in Event words, not here; (c) a label may drop the event's own word placeholder (Quests renamed Adventures) but never a placeholder that carries a value; (d) at most 24 characters per label and language; (e) a label renamed in one language only shows Questify's text in the other. Questions for Dhia: should other short texts join the list (for example the join button, the points heading or the Scan screen's title), and should an organizer be able to rename the Questify-wide tabs? Not run on a phone: please open an event after renaming Rewards to Prizes on a small Arabic and an English Android phone. Decided (developer, delegated by Dhia, 2026-11-01; T-614 review 88, its MAJOR fixed): ADR-399 accepted.

## Q-400 - The streak milestone XP gets its editor in T-703 (T-709c)

**Status:** Proposed (developer, 2026-11-02).
`questify_streak_milestone` is append-only (0068), so editing it needs a design of its own; T-709c leaves it out.
**Recommended (developer):** T-703's tuning page, with a new versioned row per change.

## Q-406 - Does a new legal version need a notice period before it binds? (T-707)

**Status:** Proposed (developer, 2026-11-02; ADR-445).
A published version is in force at once. Some laws and store rules want advance notice of a material change.
**Recommended (developer):** keep for v1; if counsel wants a notice period, add an effective date to `legal_version` and let
`legal_in_force()` ignore versions not yet effective (the publish form already takes a note for the reason).

## Q-420 - Should the login-code SMS read its template as soon as T-706b lands? (T-706, ADR-460, ADR-461)

**Status:** Proposed (developer, 2026-11-03).
The sign-in text is code (`smsText`) and is on the sign-in path, which is core. T-706 only stores and checks the slot.
**Recommended (developer):** T-706b reads `login_code_sms` with the code text as the fallback when the row cannot be read, so a
database failure never stops a sign-in, and keeps the current text as the seed. Tier A review for that change.

## Q-422 - Does privacy need its own contact address? (T-706, ADR-462)

**Status:** Proposed (developer, 2026-11-03).
The legal drafts have two placeholders, the support contact and the privacy contact; both now show the support email.
**Recommended (developer):** keep one address for v1 (the privacy policy only asks for a way to reach us); add a fourth field
to `support_contact` when counsel or the PDPL regulator asks for a named data-protection contact.

## Q-440 - Is the in-app JSON download enough for PDPL's right of access, and does it need a fresh code? (T-708, counsel)

**Status:** Open (developer, 2026-11-03; ADR-480, ADR-485).
The player downloads a JSON file from Settings with their signed-in session; no fresh code is asked. A stolen session could take the full contacts; the notice, the audit entry and the 3-a-day limit make it visible and small. Counsel: is a machine-readable JSON file an acceptable form, what is the answer deadline for a request made outside the app, and is a fresh code needed?
**Recommended (developer):** keep the session only; add the deletion flow's fresh code if counsel asks.

## Q-441 - How does an admin hand an exported file to the person or authority who asked? (T-708, counsel)

**Status:** Open (developer, 2026-11-03; ADR-480).
The console downloads the file in the admin's browser. Personal data never goes into an email from the product. Counsel: which channel is acceptable for a data subject and for an authority, and what proof of identity must the admin see first?
**Recommended (developer):** decide with counsel before launch; build a signed link only if the answer needs one.

## Q-442 - May Questify leave fraud flags, reports by others and internal notes out of an export? (T-708, counsel)

**Status:** Open (developer, 2026-11-03; ADR-481).
Also for counsel: a banned player cannot use Download my data (`own_data_export` answers DR404 unless the account is active); their access request goes to an admin, whose export covers a banned account. Is that enough for the right of access?
**Recommended (developer):** leave them out (fraud prevention, other people's data) and keep the reason in the catalog; keep the self-service download for active accounts and serve a banned player through the admin export.

## Q-443 - Backup retention, log retention and the privacy policy wording for erased data (T-708, T-019, counsel)

**Status:** Open (developer, 2026-11-03; ADR-484).
Erased accounts live on in backups until they age out, and re-applying erasures after a restore reads `player.deleted` log lines. Unknown: CranL's log retention, the backup retention T-019 sets (35 days proposed), and the privacy policy sentence counsel wants.
**Recommended (developer):** 35-day backups, logs kept at least as long, and a policy sentence naming the window.

## Q-444 - Should the player be told when an admin exports their data? (T-708, counsel)

**Status:** Open (developer, 2026-11-03; ADR-483).
An authority's request may require silence; a person's own request does not need it.
**Recommended (developer):** no notice for admin exports until counsel says otherwise.

## Q-472 - Pictures on Questify home slides (T-713, ADR-512; Q-149)

**Status:** Proposed (developer, 2026-11-03).
**Recommended (worker):** with T-610b, once photo storage exists (Dhia: later). The slide shape gains an optional `image`;
older apps already drop a field they do not know.

## Q-520 - Which phone number is the reviewer's? (T-710, ADR-560, ADR-561)

**Status:** Proposed (developer, 2026-11-03).
The fixed code works for one Saudi mobile number. While a review window is open that number gets no SMS, so a real person holding it could not sign in; while it is closed, codes go to it by SMS.
**Recommended (developer):** a SIM Questify owns (a company line Dhia keeps), entered on the console's review demo page before the first submission (T-806). Not needed to build T-710.

## Q-580 - Which CranL facts must the first deploy of the monitoring app confirm? (T-018b, ADR-622, ADR-626)

**Status:** Proposed (developer, 2026-11-03). Needs a person with the CranL account; no answer from Dhia, only the result.
The files were built from CranL's public documentation without calling CranL. Five things they assume (ADR-626 left the old assumption about apps reaching each other: there is one app): (1) a Dockerfile path inside a folder builds with that folder as its context (the web app's note says so); (2) a volume on `/data` is writable by the user `grafana` (uid 472) of the image, which the Dockerfile sets as the owner of `/data` (if the mounted volume is owned by root, set the owner as CranL's volume page says); (3) the app's public address passes `POST` bodies of up to 4 MB and the request header `Authorization` unchanged through CranL's CDN, and keeps the `Host` header (Grafana's login checks it against `GF_SERVER_ROOT_URL`); (4) CranL gives the app the port it is told (8080) and ends TLS in front of it; (5) the container may use about 1 GB of memory (Grafana alone takes 300 to 400 MB).
**Recommended (developer):** make them the first checks when the staging stack is created (RUNBOOK, "After the first deploy"), record the answers here, and close the question.

## Q-584 - What watches the monitoring stack from outside? (T-018b, ADR-624)

**Status:** Proposed (developer, 2026-11-03). Needs an account only Dhia can open.
If the Prometheus app or its Alertmanager is down, or the SMTP login is wrong, no alert says so; `QuestifyTelemetryMissing` covers a silent API but needs the stack itself. T-018b item 3 (an outside probe of `/readyz`) is still open for the same reason.
**Recommended (developer):** a free uptime service that probes `/readyz` of the API and the monitoring app's address from two places and emails or messages Dhia, plus a daily "dead man's" heartbeat: an always-firing rule posted to the service, which mails when the heartbeat stops. Dhia chooses the service and opens the account; the rule and the receiver are one block each in `ops/alerts/` and `alertmanager.yml.in`.

## Q-610 - The staging monitoring app builds from a folder that no longer exists (T-017, ADR-626, ADR-650)

**Status:** Open (developer, 2026-11-04). Needs Dhia: a dashboard step.
`plan staging` (read-only, 2026-11-04) matched every setting of the API, the web app and both databases, and found one difference: the monitoring app `questify-prometheus-staging` (created under the three-app design, before ADR-626) builds from `/ops/monitoring/prometheus`, which ADR-626 replaced with `/ops/monitoring/stack`, and the app is `stopped`. A public-repo app's build folder can be changed only in the CranL dashboard. Its name keeps the old `prometheus` word; renaming means a delete and a create, and a deleted app holds its slot for 7 days, so the file keeps the name.
**Update 2026-11-06 (Dhia; the plan failed, Q-610 stays Open):** CranL refused `PUT /apps/{id}/source` on `questify-prometheus-staging` (a `public_repo` app: "unsupported"), and `plan: true` had passed without checking that. Dhia created `questify-monitoring-staging` (id `24b87cd2-f985-4db3-a1fd-18f9d75ac108`) from `/ops/monitoring/stack`, with a `monitoring-data` volume on `/data` and a new metrics password held only in CranL settings, set the API's `TELEMETRY_*` and `OTEL_*` settings and restarted `questify-api-staging`. Metrics arrive, 20 rules are loaded, `/-/healthy` and OTLP answer 401 without the password, `/readyz` is 200, alert email is off (Q-581). `ops/cranl/staging.json` and the docs now name the new app (ADR-812, Proposed). **Not closed:** three checks wait until the CranL key covers the new app (it gets 403 today): why CranL shows "deploying", that `/data` survives a redeploy, and Grafana sign-in; and `plan staging` must show no differences. The old app stays stopped until Dhia deletes it (4 apps against the limit of 3 until then).
**Original recommendation (superseded by the update above):** Dhia sets the app's build folder to `/ops/monitoring/stack` (Dockerfile path `Dockerfile`) in the dashboard and redeploys it; then `plan staging` shows no change, and the API's `TELEMETRY_*` settings are added to `ops/cranl/staging.json` and applied (RUNBOOK "Pointing the API at it"). The metrics password was made by the first setup script, so it must be supplied as `SECRET_MONITORING_METRICS_PASSWORD` (or rotated) for the API's `OTEL_EXPORTER_OTLP_HEADERS`.

## Q-611 - Staging PostgreSQL backups have never succeeded (T-017)

**Status:** Deferred (Dhia, 2026-11-04: "Later"): asked at the CranL go/no-go, T-811.
CranL's backup schedule for `questify-db` (created 2026-10-19) is on, daily at 00:28 UTC, keeping 7, but on 2026-11-04 it reported no successful run, no failure, and no kept backup (`last_success_at` and `last_failure_at` empty, `kept_count` 0). Staging holds fake data only, but production will use the same schedule.
**Recommended (developer):** after the next scheduled run, read `GET /databases/{id}/backups` and the policy again; if still empty, take one manual backup (`POST .../backups`) and ask CranL support why the schedule does not run. Production does not open before one backup is restored on a copy (T-019, T-811).

## Q-620 - The completion path is about 40 times too slow for NFR-003 at ten events (T-804, ADR-660)

**Status:** Open (developer, 2026-11-04). Needs a tier A task; no product choice for Dhia.
Measured on the dev PC (Ryzen 7 1700, 8 cores and 16 threads, 48 GB, Windows 10, Docker PostgreSQL 17.11, one API
with a pool of 10, 10 events of 2,500 players and 20 quests): the most that meets NFR-002 is about **80 completions a
second for all ten events together** (p95 245 ms, ranking p95 253 ms after the confirm); 95 a second fails (p95 1.65 s),
110 fails (p95 6.8 s), and the target 3,333 a second collapses (16 of 149,504 confirmed within the app's 15 s; 1,626
written). PostgreSQL is the limit: 6 to 7 of its cores busy at 80 to 110 a second (about 60 to 90 ms of database CPU per
completion), while the API used 0.5 to 0.7 of one core and the client's own delay stayed at 14 ms p95. A pool of 30
moved PostgreSQL to 10.5 cores and still failed at 110 a second (p95 2.6 s). Where the time goes
(`pg_stat_user_functions`): `own_bonus`, `ranking_day_entry_of`, `own_level`, `ranking_eligible`, `own_quest_item`,
`own_first_bonus`, `period_count` and the sign-in check `player_session_owner`, each 1 to 5 ms a call. They are
`LANGUAGE sql` functions with `SECURITY DEFINER` or `SET search_path`, which PostgreSQL 17 cannot inline and plans
anew on every call: `own_bonus` took 2.5 ms a call as written and 0.08 ms as the same query in `plpgsql` (plan cached),
on an idle server. The schema has 494 `LANGUAGE sql` functions, 141 of them `SECURITY DEFINER`. On PostgreSQL 18.6
(which caches plans for SQL functions; tried in a throw-away container, removed afterwards) the same code used about
45% less database CPU: 110 a second gave p50 110 ms but p95 1.7 s, and 160 a second needed two API processes to reach
93% within 1 s, where the single API process reached 87% of one core. A related finding: an overloaded API keeps
working on requests whose phone has already given up, so points are granted after the app showed a failure (the
idempotency key returns them on a retry); there is no load shedding before the database pool.
**Recommended (developer):** a tier A task before the production-like rerun: (1) rewrite the completion path's hot
functions (the list above, plus `complete_quest`'s other `LANGUAGE sql` callees) as `plpgsql`, in a new migration, with
the ledger's tests unchanged; (2) find out CranL's PostgreSQL major version and ask for 18 if it is 17; (3) cut the
completion's round trips (about 12 statements after `complete_quest`, each on the held connection) by returning the
answer's parts from `complete_quest` itself; then rerun T-804 locally (`node ops/load/run.mjs`) before the
production-like run. Even at PostgreSQL 18's cost, 3,333 a second needs roughly 130 database cores, so (1) and (3) are
needed whatever the hardware. **Other options:** more hardware alone (does not reach the target); lowering NFR-003 to
the measured figure (a product change for Dhia, not recommended before the rewrite is measured).

## Q-630 - What can CranL's database offer for the completion load? (T-804a, ADR-670)

**Status:** Deferred to T-811 (Dhia, 2026-11-04: "Later"; asked at the CranL go/no-go). Nothing to buy now.
After T-804a a completion is expected to cost about 10 ms of database CPU on a dedicated server (12.4 ms measured with
only the plpgsql rewrite, idle) and about 6 to 7 ms of Node CPU. To size the production-like rerun and NFR-003 x NFR-025
we need from CranL: the largest PostgreSQL plan (vCPU, memory, `max_connections`, which must cover API processes x 13),
whether PostgreSQL 17 or 18 is offered and how a major upgrade runs (18 caches SQL-function plans itself, about 45% less
CPU in T-804's try), whether read replicas exist, and the round-trip time between an app and its database in
`riyadh-1`.
**Recommended (developer):** ask CranL these points before the production-like rerun; stay on 16.15 until then.

## Q-632 - Tests run on PostgreSQL 17 while CranL staging runs 16.15 (T-804a)

**Status:** Open (developer, 2026-11-04).
CI, the local tests and Stryker use `postgres:17-alpine`; staging runs 16.15. On 2026-11-04 all 147 migrations ran
cleanly on a 16.15 container and the completion path behaved the same, but nothing checks this on each change.
On 2026-11-04 (T-804a part A) migration 0148 and its parity test, with the completion engine, XP, streak and ranking
suites (121 tests), passed on a throw-away 16.15 container.
**Recommended (developer):** move CranL to 17 when it offers it (Q-630); until then run the DB suites on 16.15 locally
once before each deploy that carries migrations (a RUNBOOK step), not as a second CI job.

## Q-650 - The earned address window's numbers and a console screen for the send budget (T-804b, ADR-690, ADR-691)

**Status:** Open (developer, 2026-11-04; numbers for SMS codes changed 2026-12-24 by ADR-850: 600 base, 2, 5,000 ceiling).
ADR-691's 200 base, 2 per right code and 2,000 ceiling (and 100, 1, 500 for wrong codes) are guesses until a real
event's opening shows how many codes a venue types back; ADR-850's are too. The platform budget is now a row of `platform_send_budget`
changed by an owner `UPDATE` (RUNBOOK); no console screen edits it. A lowered cap settles for one window (ADR-690):
the budget takes one request at a time until then, so lower it outside an event's opening.
Email contacts verify at no cost, so one address can reach the 2,000-an-hour ceiling of ADR-691 on email codes and
drain the 1,000-a-day email budget in under an hour, after which every player's email code is refused until the
window moves on.
**Recommended (developer):** review the numbers after the first booked event, and choose a lower email ceiling
later (not built here); build a console screen only when Dhia
wants to change Q-093's number himself.

## Q-664 - Infrastructure controls held by CranL (T-810, T-811; ASVS V4.1.2, V12.1, V12.2.2, V12.3, V13.2, V13.3, V16.4)

**Status:** Deferred (developer, 2026-11-05): with T-811, which Dhia moved to later on 2026-11-04 (Q-630).
These ASVS L2 controls depend on CranL, and none is confirmed: the TLS versions and cipher suites at the edge and its
certificates; whether the API host redirects plain HTTP (it should refuse it); TLS between the web app, the API,
PostgreSQL and Redis on the private network (`DATABASE_URL` carries no `sslmode`, `REDIS_URL` may be `redis://`);
static database and Redis passwords; no egress allowlist; who can read the app settings (the secrets) and whether
that is logged; and server log lines kept only in CranL's log view, with no copy outside the API's host.
**Recommended (developer):** add these to the T-811 questions to CranL. Then require `sslmode=verify-full` and
`rediss://` where CranL offers them, rotate the database and Redis passwords on a schedule written in the RUNBOOK,
and ship log lines to the monitoring app (T-018b) so a breached API host cannot rewrite them.

## Q-696 - Rehearse a reward code rotation on staging (T-810f)

**Status:** Deferred (Dhia, 2026-11-05: "Later"; ask again before the first production rotation).
**Recommended (developer):** yes, once: Dhia sets the four settings of the plan's section 7 in CranL (the new secret
generated there, never sent anywhere), the coordinator runs `reseal` and `check`, then Dhia removes the previous two.
Without it the proof is the integration tests only.

## Q-700 - Key management gaps found while writing the cryptographic inventory (T-810, ASVS V11.1.1)

**Status:** Open (developer, 2026-11-06).
SECURITY.md "Cryptographic inventory and key policy" is written from the code. It shows what is missing; none of it is built:
(1) QUALITY_BASELINE section 4 says secrets are "rotated on a schedule and when someone leaves"; only the monitoring password has a
schedule (every six months, RUNBOOK). `AUTH_SECRET`, `QR_SECRET` and `REWARD_CODE_SECRET` rotate on a leak, on suspicion or when someone
leaves. (2) `AUTH_SECRET` and `QR_SECRET` have no previous-key slot (`REWARD_CODE_SECRET` has one, ADR-725). A rotation of `AUTH_SECRET`
loses the deletion marks (Q-141), the opt-out links already sent, the links of open owner email changes and the App Review code; a rotation
of `QR_SECRET` ends the printed or written codes of eight purposes, not only the quest QR. The RUNBOOK said "nothing stored depends on" for
`AUTH_SECRET` and named only the quest QR for `QR_SECRET`; both paragraphs now point at the inventory. (3) The RUNBOOK has no rotation
steps for the APNs `.p8`, the FCM and Gmail service accounts, the Msegat and Resend keys or the database and Redis passwords, and no alert
fires before a key expires (SLO.md section 2). (4) Who can read the CranL secret store is unconfirmed (Q-664). (5) The policy is not mapped
phase by phase to NIST SP 800-57.
**Recommended (developer):** keep the rotation of the three secrets event-driven (a routine `AUTH_SECRET` rotation costs the deletion marks
and a routine `QR_SECRET` rotation costs every printed sheet, for no gain while the keys only sign or hash) and say so in QUALITY_BASELINE
section 4; write the provider-key rotation steps in the RUNBOOK when the keys exist (the push go-live checklist, T-806); add a previous-key
slot to `AUTH_SECRET` only if Q-141's marks must survive a rotation; ask CranL about the secret store with Q-664's list in T-811.

## Q-701 - Sign-in strength of the operator's own accounts is not recorded (T-810, ASVS V6.1.3)

**Status:** Open (developer, 2026-11-06).
SECURITY.md "Sign-in pathways and their strength" covers the product. It cannot record how the CranL account, its API key and the
provider consoles (Google Workspace, Apple Developer, Firebase, Msegat) are protected: who holds each and whether each has a second factor.
The database owner connection is a static password given for a command (Q-664).
**Recommended (developer):** Dhia confirms that each of these accounts has a second factor and who holds it, and the date goes in this
entry; the CranL parts join the T-811 questions.

## Q-750 - Who deploys production once the build is on the company server (ADR-810)

**Status:** Open (2026-11-06; to decide before the first production deploy).
A key that can run commands in production apps, kept on a server outside Saudi Arabia, could read personal data from there.
**Recommended (developer):** production deploys run from CI or from a machine in Saudi Arabia, with `apps:exec` and `env:reveal` left off any key on the company server.

## Q-754 - Should the username word lists check a Full name answer, and where? (ADR-817)

**Status:** (1) decided by Dhia, 2026-11-08, and refined by him the same day after 0178's review (the follow-up): a bad word
with one or two letters added is still the same bad word, but with many more letters around it, it may be a good word that just
contains those letters; test it on many names and options so that no bad name is missed and no good name is banned (migration
0178, ADR-817 Accepted). As built: a word of a full name is refused when, with one known prefix and one known ending taken off
(they do not count), it holds a list entry with few letters left over: at most 2 for a `part` entry of 4 letters or more, 1 for
any other entry of 3 or more (`word` entries included), none for one of 1 or 2. Tuned on 750 real names and 220 abusive ones:
the chosen setting refuses no abusive name and 83 real names without an allow-list (ADR-817 has the table of settings tried).
After 0178's second review the corpus holds 770 real names and 250 abusive ones: all real names pass, all abusive ones are
refused, and the allow-list holds 77 words (ADR-817 lists them; 18 added by that review: «لحسين», «جماعي», «شرجي», «زبيدات»,
asser, assis, assi, kasser, wasser, lasser, hasser, sasser, cuma, titi, tita, manus, anush, butters). An allow word is skipped
only with no digit in it (dick5, kike88 are refused), and never after يا («ياخولي», «يا خولي» are refused). **Accepted passes**
(Dhia's trade-off, pinned by a test, 11): fuckyou, fuckoff, fuckali, Ali Fuckali, shitali, shitbag Omar, dumbfuck, pornstar,
Pornstar Ali, bigfuckingdick, smartass; the first ten were refused by 0177. **Compounds** are entries of their own so they stay
refused: five `part` entries (fuckface, fuckhead, fuckwit, shithead, shitface) and 18 `word` entries (dickhead, cocksucker,
jackass, dumbass, asshat, asswipe, cumslut, cumdump, dickface, cuntface, twatface, fatass, fucktard, slutbag, whoreson,
«كسامك», «كسختك», «كساختك»; «كسأمك» folds to «كسامك»). Usernames: the `word` compounds newly refuse a username whose token is
the compound itself ("jackass", "dumbass_7", «كسامك»; never "jackassery" or "dumbasses"); nothing else changes. (2) decided by Dhia the
same day: «Kike» stays on the allow-list. Coon (English) and Mong (Hmong) are `word` entries and stay refused, now also with one
letter or an affix (Cooney, Monge, Mongi pass by the allow-list). (3) is open.
**Question:** a full name shown to every player is free text (ADR-400). Options: (a) refuse it at the join only; (b) hide a failing
name where other players read it only; (c) both. **Recommended: (c)**, with the username lists and folding and nothing else: the join
says so while the player can change it ("That name can't be used. Enter another name."), and a stored name caught by a word added
later is flagged and hidden, so no listed word reaches the ranking, the results or the big screen. The staff still see the answer as
typed.
**Real names a list can refuse (review of the first version, 2026-11-08). Superseded by 0178:** run on the 0178 corpus, all
750 real names pass, these included (Siriporn, Supaporn, Somporn, Kanokporn, Pornthep, Shitole, Shitara, Slutskaya and
Wankowicz by the rule, Shittu, Skeete and Bastardi by the allow-list, «کسمایی» by the rule); Coon and Mong are still refused
(above); all 220 abusive names are refused. The paragraph as it stood: The lists were made for usernames. On full names the first
version refused, inside one word: «إسحاق», «يوسف إسحاق», Yamashita, Kinoshita, Wankhede, Atwater, Pornchai; across two words: «ملاك
سمير», «مبارك سمير», «عبدالملك سميح», «عبّاس كسّاب», Anas Lutfi, Ilyas Lutfy, Yunus Hitti, Abbas Hitti; and whole words that are list
entries: Ali Butt, Dick Smith, Kevin Poon, Kike Garcia, Hooker. The rewrite checks word by word and skips an allow-list of name words
(`full_name_allow`, 43 seeded; an Arabic entry also covers its article and nisba forms, so «محمد الإسحاقي», «الاسحاقي»,
«عبدالله البلوطي», «منذر البلوطي» and «علي السكسكي» now pass), and a corpus of 242 common names passes (ADR-817). Run on
2026-11-08 after the re-review, these real names are **still refused**, each holding a list word not on the allow-list: Thai
names with "porn" (Siriporn, Supaporn, Somporn, Kanokporn, Pornthep), Shittu (Yoruba), Shitole (Marathi), Shitara (Japanese),
Slutskaya (Russian), Skeete (Barbadian), Coon (English), Mong (Hmong), Bastardi (Italian), Wankowicz (Polish) and the Persian
«کسمایی» (Kasmaei). Each can be added to the allow-list by a migration.
**For Dhia (1):** should "porn" match only as a whole word in a full name? Inside a word it refuses many common Thai names
(above); as a whole word it would still refuse "Ahmed Porn" but let "Pornstar Ali" through. Recommended: whole word only in full
names, usernames unchanged.
**For Dhia (2):** «Kike» is on the allow-list because it is a common Spanish nickname (Kike García), but it is also an
antisemitic slur in English, so "Kike Smith" passes. Keep it allowed (recommended, as Spanish speakers use it as their name), or
take it off and refuse those names? Unchanged until you say.
**For Dhia (3):** a player whose stored name becomes hidden (a word added to the lists later) is not told and cannot change it: there
is no answer-edit route, and a rejoin keeps the answers given before (T-220). They show by username in the ranking, the results
and the big screen, while the staff still see the name. Is that acceptable, or should such a player be told and allowed to give
another name (a notice and an answer-edit flow, a separate task)? Recommended for now: accept it, since only an admin's list change
causes it and the allow-list can be widened by a migration.
**For Dhia (4)** (0178's second review, 2026-11-08): four words that are real names somewhere are left refused in a full name,
as each is also the plain bad word: «يانيك» (Yannick; also "I fuck you, O"), «نيكي» (Nicky; also "fuck me"), Semen (a Turkish and
Indonesian given name) and Porn (a Thai given name). Each can join the allow-list by a migration, which would let the bad word
through as well. Recommended: keep them refused until a player is affected.
**For Dhia (5)** (0179's review, 2026-11-08): the Arabic forms «نازي» and «هتلر» are not listed (نازي passes as a username); and
"Fuk You" passes a full name because Fuk is a Cantonese given name (Wong Fuk Wing). Likewise "Fuks Off" and "F U K" pass (pinned
as accepted passes). Say if you want any of them refused.

## Q-762 - When must the HTTP idempotency store leave the process? (hunter-tenant 6)

**Status:** open; recommended: before a second API instance, or rolling deploys with client retries.
**Question:** the HTTP idempotency layer keeps its replies in memory, per process (src/idempotency-store.ts). The points
doors also carry database keys (T-105), so a retry that lands on another instance is still paid once; a route with no
database key is not. Before running two instances, list the idempotent routes without a database key and either give
them one or move the store to PostgreSQL or Redis.

## Q-764 - Should a photo quest be able to ask for review even with auto-approve? (ADR-828)

**Status:** open; recommended: no change in phase 1. An auto-approved photo pays at once and waits in the queue as
"not yet seen" (ADR-187); only the event team sees it, never another player (FR-205).
**Question:** an organizer may want photos checked before they pay. Should a photo quest refuse auto-approve, or warn
the organizer when both are on? Product direction, not a technical call.

## Q-765 - Does a player's data request include their photos? (ADR-828, PDPL access right)

**Status:** open; recommended: yes, as signed links valid for a short time in the data download, once counsel answers
Q-075. Today the download (T-708) lists submissions with their text and kind, not the photo.
**Question:** PDPL's access right covers personal data a player sent; is a link to each stored photo enough, and for
how long may it work?

## Q-766 - Photos from players aged 13 to 17 (ADR-828, with Q-042)

**Status:** reopened 2026-11-12 with a new premise (T-504b, ADR-830): a player's photo can now be shown on the event's
big screen and on the photo wall in the app to every member of the event, not only to the event team. Interim rule:
the player's own per-photo choice (ADR-084), off by default, and the team's pick; no full name is ever shown, the app
names the username only. To ask Dhia and counsel: may a player aged 13 to 17 allow their photo on screen at all, or only
with a guardian's consent, or never (the switch hidden for them)?
**Earlier status:** open; recommended: allowed, as text is, since only the event team sees them and they are deleted on
rejection, erasure and after 365 days; counsel to confirm with Q-042.
**Question:** does a photo from a minor need anything more (a guardian's consent, a shorter retention, or none at all
for quests that show faces)?

## Q-772 - Android permission list is stale; Firebase file and notification icon missing (T-806 prep)

**Status:** Proposed (developer, 2026-11-13); gap G4.
STORE_COMPLIANCE 2.7 says Android asks for `INTERNET`, `VIBRATE` and `CAMERA` only (checked 2026-10-21). Since then
`expo-location`, `expo-notifications` and `react-native-nfc-manager` joined, adding location (fine and coarse), `POST_NOTIFICATIONS`
and `NFC`, plus small library permissions. `android.googleServicesFile` is unset (the RUNBOOK's hard gate on the store build) and
the notification icon is unset.
**Recommended (developer):** read the merged manifest of the first release bundle (check no `READ_MEDIA_*`, no SMS, no
`AD_ID`, no background location), rewrite 2.7 from it, and declare in Data safety both location types. Wire the Firebase file
when Dhia has it; it stays the Done-when gate of T-806.

## Q-776 - Privacy policy v0.1 and the contact page do not match the build (T-806 prep, T-807)

**Status:** Proposed (developer, 2026-11-13); gap G8.
The draft names wallet passes and device-integrity checks (T-801 and T-812 are not built) and an Android install link (no
code); says a location reading "is kept only with a flag" while DATA_MODEL says no coordinate is stored; says all personal
data stays in Saudi Arabia while the email provider is Google (ADR-112) and photo storage is open (Q-768); every retention period is
a placeholder (Q-075); the contact page still says its details are being prepared (`contact.pending`).
**Recommended (developer):** counsel's pass (T-807) trims the policy to what ships and fills the placeholders before the first
submission; Play's Data safety is checked against the final text. The store forms in `docs/store/` follow the as-built state and
list the lines to update when T-801 and T-812 land.

## Q-778 - Is the organizer "shared with" in Play's Data safety? (T-806 prep, PD-17, Q-043)

**Status:** Proposed (developer, 2026-11-13); gap G10.
STORE_COMPLIANCE 1.11 calls the organizer a third party; the DPA draft makes Questify the organizer's processor, which would
make the organizer the first party for event data. Play's "shared" column depends on which reading counsel confirms.
**Recommended (developer):** declare the rows the organizer sees (name if asked, username, activity, submissions, photos,
help requests) as shared with the event's organizer, backed by the join card's consent. Over-disclosure is safe; revisit when
counsel answers Q-043.

## Q-781 - Play Console, Google Cloud and Apple setup for the device check (ADR-833, ADR-835, T-812)

**Status:** open; waiting on Dhia. The server side is built and off until set.
**Needed:** (1) a Google Cloud project linked to the app in Play Console (App integrity → Play Integrity API), the API
enabled, and a service account with permission to decode tokens; its key file as `PLAY_INTEGRITY_SERVICE_ACCOUNT` and
the package as `PLAY_INTEGRITY_PACKAGE`; (2) the App Attest capability on the app id in the Apple Developer account
and the team id and bundle id as `APP_ATTEST_TEAM_ID` and `APP_ATTEST_BUNDLE_ID`; (3) the go-ahead for the native
module and new build in ADR-835; (4) a test on one real iPhone and one Android phone, then one rooted or emulated phone.

## Q-784 - Dhia: the production API URL for the store build (Q-771, ADR-838)

**Status:** Open (for Dhia, 2026-11-14). The `production` build profile in `apps/app/eas.json` sets
`EXPO_PUBLIC_API_URL` to the staging API (`https://questify-api-staging-3ez01s.cranl.net`) because no production API
exists yet. JSON allows no comment in that file, so this entry and the RUNBOOK ("Store builds") carry the warning.
**Needs Dhia:** the production API's address when it exists. Until then a `production` build talks to staging and must not
be submitted for review as is. The `ascAppId` placeholder (`SET_ASC_APP_ID_DIGITS`) is waiting for his App Store Connect id.

## Q-786 - CranL facts for the media database (ADR-840, ADR-841)

**Status:** open (T-814 plan, 2026-11-15); recommended: ask CranL with T-811's questions.
**Question:** (1) Is a second CranL PostgreSQL database its own server, and does the plan allow three databases? (2)
Its disk size and how it grows, for the size alert. (3) Any egress or bandwidth limit on the API's public host, now that
photos are served from it. (4) Its PostgreSQL version (as Q-767). (5) Point-in-time restore for it (T-811).

## Q-788 - The bottom bar outside events in Arabic (ADR-110 note, Q-100, FR-830)

**Status:** Answered (owner, 2026-12-24): yes, right to left everywhere (ADR-884).
The owner chose left to right for the global and staff bars in October. Since ADR-843 the bar inside an event mirrors, so the app does both.
**Question for the owner:** should the bars outside events also run right to left in Arabic? Recommended: yes, one rule everywhere. Until the answer they stay
left to right; the change is one property in `apps/app/src/components/Dock.tsx`.

## Q-789 - Where production runs (ADR-107, T-811, Q-613)

**Status:** Answered in part (owner, 2026-12-24: "later, we will have it In another server"). Production will not use the current CranL account.
**Still open:** which server, who runs it, and that it stands in Saudi Arabia (personal data, `docs/rules.md`). Until then the release work stays independent of the
host: the two container images, PostgreSQL 17 (two databases), a Redis-compatible cache, one address with TLS, and the settings list in `ops/`.

## Q-790 - When do join codes get a seventh character? (ADR-847, T-111)

**Status:** Open (developer, 2026-12-24).
Six characters are enough up to about 1,000 open events that are not in the public list; above that, one address that guesses all day finds more than one event
in ten days.
**Recommended (developer):** make new codes 7 characters when 500 such events are open at the same time. The database already accepts 4 to 12, old codes keep
working, and the change is one number (`CODE_LENGTH` in `apps/api/src/events/store.ts`). Check then that the printed poster and the big screen have room for it.
