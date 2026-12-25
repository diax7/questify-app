# Open questions

> Only what somebody still has to answer, sorted by who that is. A question leaves this page on the day it is answered.

[Owner](#owner) · [Lawyer](#lawyer) · [Native Arabic reader](#native-arabic-reader) · [Real phones](#real-phones) ·
[First real events](#first-real-events) · [New server](#new-server) · [Later versions](#later-versions) · [Developer](#developer)

- **In:** whoever meets an unknown adds one row to the table of the person who must act, with the next free ID. Nothing open hides as a
  TODO in another document.
- **Out:** the answer goes into the document it belongs to, most often [`DECISIONS.md`](DECISIONS.md). The question moves to
  [`archive/questions-answered.md`](archive/questions-answered.md) with the answer as its first line.
- **Next free ID: Q-795.** An ID is never used again, not even after its question is answered.
- **The long texts** of these questions (reasons, options, measurements) stand in
  [`archive/questions-open-2026-12.md`](archive/questions-open-2026-12.md).

## Owner

The most urgent first. The last four wait for the store accounts ("later", owner, 24 December); every step towards the stores is in
[`store/README.md`](store/README.md), section 1. What else waits for the owner stands in [`_blueprint/STATE.md`](_blueprint/STATE.md).

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-784 | Does the server keep the address `api.questify.nafes.com` for good? Every phone app carries it. Recommended: yes | The store build already names it, but the address does not exist yet, so a store build cannot connect. The App Store Connect id is missing too | ADR-838, `apps/app/eas.json` |
| Q-584 | Who is called when something breaks, and which outside service checks that Questify is up? Recommended: a free one that looks from two places and also notices when our own monitoring falls silent | Alerts only show on a dashboard. If that stops, nobody is told | ADR-624, T-018b |
| Q-022, Q-077 | When is the first event, and what is left out if the work runs late? | Work follows the order of `TASKS.md`; nothing is left out | ADR-069 |
| Q-794 | Does the app contain ads, as the stores mean it? The question of November named only the row of sponsors and "Presented by". It left out a sponsor's banner over its quests, and the slides, links and cards an organizer writes for an event's "Home". Recommended: yes, in both stores | The forms say "No" (Q-773). A wrong "No" can cost the listing; a "Yes" costs a small label on Google | [`store/README.md`](store/README.md), ADR-862 |
| Q-764 | May a photo pay its points before anyone has looked at it, when the organizer switched on automatic approval? Recommended: yes, as today | It pays at once and waits in the queue as "not yet seen". Only the event team sees it | ADR-187, ADR-828 |
| Q-034 | What does Msegat charge at volume, may we send promotional SMS under a sender ending in "-AD", and which company in Saudi Arabia sends the players' emails? | Msegat sends the sign-in codes. Email goes through Google, 1,000 a day. No promotional SMS is sent | ADR-103, ADR-117, T-013, T-706c |
| Q-701 | Who holds each account Questify runs on (host, Google Workspace, Apple, Firebase, Msegat), and does each one ask for a second proof at sign-in? | Nobody has written it down | [`SECURITY.md`](SECURITY.md), "Sign-in pathways" |
| Q-696 | When do we rehearse, once and on staging, changing the key that protects the reward codes? ("Later", 5 November) | Only tests prove that it works. Ask again before the first change on production | ADR-725 |
| Q-772 | Later: the Firebase file for Android | Android phones get no push | T-806 |
| Q-781 | Later: Google Cloud with Play Integrity, Apple App Attest, and a yes to building the device check into the app | The server's part is built and off; no phone is checked | ADR-833, ADR-835, T-812 |
| Q-520 | Later: which phone number do the store reviewers sign in with? Recommended: a SIM card the company owns | Their sign-in is built and has no number | ADR-561, T-806 |
| Q-049 | Later: which declarations does Google Play ask of our account, for example EU trader status? | Cannot be seen before the account exists | T-806 |

## Lawyer

One batch (T-807): this table, its long texts (link above) and the drafts in [`legal/`](legal/README.md); "list" is the numbered list of
questions there. The third column is what Questify does today. The rules behind it: [`STORE_COMPLIANCE.md`](STORE_COMPLIANCE.md), section 3.

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-078 | Who is named as responsible for player data: the person who holds the store accounts, or the company that signs with organizers? | Name, number and address are blank in the drafts | ADR-010, ADR-076, list 1 |
| Q-043 | At an organizer's event, is Questify controller, joint controller or processor? What covers data that leaves the Kingdom: email, push, Expo's update check, Google's code scanner, later wallet passes? | The drafts: controller of accounts, processor of event data. The owner says a lawyer accepts wallet passes (17 October 2026); to be confirmed | ADR-091, list 1, 8, 11, 12 |
| Q-778 | Does Questify "share" data with the organizer, in Google Play's sense? | Declared as shared, the safe side | ADR-831 |
| Q-083 | May sign-in emails go through Google, a foreign company? | They do | ADR-112, ADR-117, list 8 |
| Q-044, Q-422 | Must Questify register with SDAIA, name a data protection officer and give privacy a contact address of its own? | None of it is done; the support address serves both | ADR-462, list 5 |
| Q-085 | Which legal basis for each purpose, how fast must a request be answered, how far may liability be limited, which court decides? | Blank or general in the drafts | list 10 |
| Q-047 | Is the draft Consumer Protection Law in force, with its duties in Arabic? | Every text exists in Arabic and English | list 6 |
| Q-406 | Must a new version of the terms be announced some time before it counts? Is the screen that asks for a new yes worded right? | It counts at once. Until the yes a player can look but not play | ADR-445, ADR-446, texts `signIn.consent*` |
| Q-088 | What do the organizer terms say on refunds, notice, data afterwards, a breach, audits, and an organizer who closes the account? | Blank in the drafts | list 14 |
| Q-090 | Must every editor accept the content rules, or is the owner's yes enough? (Not legal: should the team list show names instead of emails?) | The owner accepts for all. The list shows emails | ADR-079 |
| Q-042, Q-286 | From what age may a person agree alone, to the terms and to marketing? For ages 13 to 17, is attending an event enough, or must a guardian agree? | 13 to 17 use the app like adults. Nobody under 18 is asked for marketing | ADR-084, ADR-317, list 2 |
| Q-095 | A minor accepts the terms before we ask the birth year. Is that order right? | It stays so | ADR-446 |
| Q-766 | May a photo by a player aged 13 to 17 stand on the big screen and the photo wall? (Also for the owner) | Yes, if the player allows that photo and the team picks it. The full name is never shown | ADR-084, ADR-830 |
| Q-040 | Is it enough for Apple that Questify runs the contest and the organizer gives the prizes? | Every event's rules say so. Also ask Apple with the first submission | ADR-011, ADR-165, list 3 |
| Q-041 | Do prizes for the best ranks need a Chamber licence, at a commercial event and at a company's own? | The organizer terms put the licence on the organizer | ADR-051, list 4, 13 |
| Q-131 | Is the wording about winners enough for official rules, in Saudi Arabia and for Apple? | It stands in every event's rules (text `rules.howWinners`) | ADR-165 |
| Q-280 | Is "Presented by" («برعاية») enough for a paid placement, or must it say "Ad" («إعلان»)? | "Presented by" | ADR-311 |
| Q-288 | Is the wording of the marketing consent right, for push, email and SMS? | It is used as it is; nothing promotional is sent | ADR-317, texts `marketing.*` |
| Q-075, Q-084, Q-115, Q-210, Q-443 | How long may each kind of data stay? Which sentence tells people that erased data lives on in backups for a while? | After the event: photos 365 days, support tickets 90, a guest list 30. Backups about 46 days (30, one or two until a newer whole copy is old enough, 14 that the bucket keeps deleted files); the policy should say "up to 60 days", or the bucket keeps less. No end: the mark of a Questify ban, the record of who changed what (ids, no contacts). No period set: logs, closed events, unused accounts, organizer exports | ADR-176, ADR-248, ADR-337, ADR-484, ADR-828, ADR-859, ADR-902, list 7 |
| Q-086, Q-092 | May the points record stay, without the name, after an account is deleted? | It stays without the name | ADR-175 |
| Q-051, Q-142 | How long must records of prizes and moderation stay after an account is deleted? May a handed-over prize stay once it names nobody? | Prizes stay without the name; a report loses who sent it | ADR-178, list 7 |
| Q-143, Q-289 | Must the proof that a person accepted the terms, or agreed to marketing, outlive the account? | Both go with the account | ADR-175, ADR-316 |
| Q-080 | May players see each other's full name when the organizer chooses it, and what must the join card say? Do volunteer operators, who see it too, count as the organizer's own people? | Yes to all; the join card says it before the join | ADR-106, ADR-400, list 9 |
| Q-221 | The event team may pass a ticket on to Questify. Is one line before sending enough to tell the player? | The line is shown | ADR-257 |
| Q-440, Q-441 | A player asks for their data. Is a JSON file enough, how fast must it come, and which proof of identity is needed, in the app and through an admin? | In the app: a JSON file, three times a day, no extra code. An admin's file downloads in the admin's browser; Questify sends nothing | ADR-480, ADR-485 |
| Q-442, Q-765 | Must that file hold photos, fraud flags, reports by others and internal notes? May a banned player get it from an admin only? | It holds none of the four. A banned player asks an admin | ADR-481, ADR-828 |
| Q-444 | Must a player be told when an admin exports their data? | They are not told | ADR-483 |
| Q-776 | Does the privacy policy say what version 1 does? Out: wallet passes, location, the check of the phone. In: NFC, Google's code scanner, Expo's update service, the model of every signed-in phone, all blanks | The draft says it since 2026-12-24 (version 0.2). The lawyer's review and the company's details are missing, so it cannot be published or go to a store. The contact page has no details either | [`legal/privacy-policy.md`](legal/privacy-policy.md), the data list in [`store/README.md`](store/README.md), T-807 |
| Q-791 | May one button accept the terms and ask for the sign-in code, with both links above it? | Two steps: first the terms, then the code | ADR-856 |
| Q-792 | About 15 sentences on privacy and rights read better in new words. May they change? | The old words stay | the lawyer's list of the words job, T-807 |
| Q-793 | Texas, Brazil and, from January, California want an app to read the age range a phone offers. Does that bind us, or do we leave those places out at first? | Ours does not read it | [`store/README.md`](store/README.md) |

## Native Arabic reader

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-217 | Do the lines of ADR-253 and the [glossary](design/ARABIC_GLOSSARY.md) read naturally? | They are in the app as they stand | ADR-253, ADR-858, T-808 |
| Q-296 | Are the words of the Arabic guess list real and decent? A sample is enough, plus the extra list of blocked words | The list is not imported yet; the daily word needs it | ADR-327, [`RUNBOOK.md`](RUNBOOK.md), `data/word-lists/` |
| Q-754 | Should «نازي» and «هتلر» be refused as names? Should the real names «يانيك» and «نيكي» stay refused? | The first two pass, the last two are refused. A player whose stored name is hidden later is not told | ADR-817 |

## Real phones

One iPhone and one Android phone are ready. All of this is built and was tried on a computer only: no record says that anybody looked at it
on a phone. Older screens to look at: T-009 in [`TASKS.md`](TASKS.md).

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-091 | Do event times show the right zone, the Gregorian date and Western digits? | A phone that gets it wrong shows people the wrong hour or a Hijri date | `packages/shared/src/time/event-time.ts` |
| Q-173 | Can a meeting code be scanned from a dim screen? If not, the app must make the screen brighter, which needs a new build | The code shows for one minute, as bright as the phone is set | ADR-209 |
| Q-364 | Does a desk sale work between two phones: offer on one, pay on the other? | Only an event that has switched off reserving ahead sells this way | ADR-397 |
| Q-283 | Is the word game right: letters from right to left, the Arabic keyboard on a small phone, VoiceOver and TalkBack? | It opens to players only once its word list is in (Q-296) | ADR-314 |
| Q-247 | Do badges, short messages and the level-up card look right, in Arabic and with Reduce Motion? | Players see them as they are | ADR-281 |
| Q-309 | Does the recap card look right as a shared picture, on both phones? | Players can share it as it is | ADR-340 |
| Q-362, Q-363, Q-365, Q-366 | Do the screens an organizer arranges look right on a small Android phone, in both languages: Home slider, podium and grids, Event info and the extra page, renamed tabs? | Every organizer can use all of it | ADR-395, ADR-396, ADR-398, ADR-399 |

## First real events

These numbers are a start. Watch them at the first events, then adjust or keep them.

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-074 | When is a player flagged, when is a prize "running low", how long is a pickup held? | 10 scans in 5 minutes, the last 10%, 2 hours unless the organizer sets it | `packages/shared/src/config/registry.ts`, ADR-153 |
| Q-081 | Is one answer per ticket enough, and how fast must Questify answer? | One answer, then the ticket is closed. No promise for questions; for reports the draft guidelines promise 24 hours, one hour during an event | ADR-105, ADR-246, [`legal/community-guidelines.md`](legal/community-guidelines.md) |
| Q-093 | How many sign-in codes may go out? Set it from the largest booked event | 5,000 SMS an hour and 1,000 emails a day, all events together | ADR-690, [`RUNBOOK.md`](RUNBOOK.md) |
| Q-650 | How many codes may one address ask for? A venue's Wi-Fi is one address for everybody | 600 SMS codes and 200 email codes an hour at first; every right code adds 2, up to 5,000 and 2,000 | ADR-850 |
| Q-178 | Are the levels of the memory and puzzle games right? | 6 to 10 pairs in 2 minutes; 3 minutes for a small puzzle, 5 for a large one | ADR-215 |
| Q-182 | Are the levels of the catch and tap games right? | 45 and 30 seconds | ADR-218 |
| Q-344 | Are 30 cheers a minute for each player right when the crowd is very large? | 30, fixed in the database. Never measured with a large crowd | ADR-377 |
| Q-187 | Is a community goal paid fast enough? | 500 players at a time, about 10,000 in 30 seconds | ADR-223 |

## New server

What the server must provide stands in [`SERVER.md`](SERVER.md); the kit that installs Questify on it is `ops/server/` (new, 24 December,
and never run on a real server). These rows are closed by looking at the real one; the last two are about today's staging.

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-789 | Which server in Saudi Arabia, and who runs it? ("Later", owner, 24 December) | Production does not exist | [`SERVER.md`](SERVER.md) |
| Q-611 | Do the backups run, and does one restore? | Never proven: on 4 November staging's schedule had not made a single one. The kit copies every day to two places and tries one copy every week. No real player before that was seen to work | T-019, `ops/server/database/keeper` |
| Q-620, Q-630 | How big must it be? One event may bring 20,000 finished quests in a minute | An 8-core desktop managed 14,400. The estimate is 8 cores, 16 GB and 200 GB; repeat the test there | NFR-003, T-804 |
| Q-664 | Are the ways to the database and the cache encrypted, who can read the secrets, and does a copy of the log stand elsewhere? | Not confirmed for staging. With the kit the database takes encrypted connections only and the cache never leaves the machine | [`SECURITY.md`](SECURITY.md) |
| Q-700 | Who can read the stored keys, and how are the keys of Apple, Google, Msegat and the database changed? | Only our own keys have written steps | [`SECURITY.md`](SECURITY.md) |
| Q-750 | Who may put a version on production? Recommended: GitHub or a computer in Saudi Arabia, never a server abroad | Nobody yet. The kit's command runs on the server itself, so it would be whoever may sign in there | ADR-810, `ops/server/questify` |
| Q-762 | When does a second copy of the API run? The memory of answered requests must move out of the process first | One copy serves. The kit starts a second one only to change versions | ADR-848, `ops/server/compose.yaml` |
| Q-786 | How fast do the photos fill the disk, is traffic limited, can they be restored to a chosen minute? | The kit copies the photos together with the rest, so any minute can come back. Disk and traffic are unknown until the server is chosen | ADR-840, ADR-841 |
| Q-632 | Staging still has PostgreSQL 16; the tests and production's images have 17.12. Move staging too, or test on 16 before each deploy? | Tried on 16 once, by hand, on 4 November | ADR-861 |
| Q-580, Q-610 | Staging: does the new monitoring keep its data over a restart, does its sign-in work, why does the host still show "deploying"? Then delete the old one | Numbers arrive; the old one stands stopped and takes a place | ADR-626, ADR-812 |

## Later versions

A feature that version 1 leaves out on purpose is answered, not open. These have a moment to watch for, or a requirement that is only
partly built.

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-076, Q-207 | Wallet passes: does Apple accept an organizer's logo and our account's certificate? Do kiosks refuse the pass, as recommended? | Not built | T-801, ADR-242 |
| Q-790 | Are 500 events that are not public open at the same time? Then new join codes get seven characters | Six characters | ADR-847 |
| Q-107 | Does an organizer ask for booths as a thing of their own? | A station is a choice of quests | ADR-139 |
| Q-472 | When do the slides of Questify Home get pictures? The photo storage they waited for exists now | They hold text | ADR-512 |
| Q-358 | When can Questify's own bar, the operators' bar and the Profile rows be arranged (FR-1749)? | Only an event's bar and Home can | ADR-391 |
| Q-361 | When does the usage page count sign-in SMS, promotional email, push and storage (FR-1730)? | It counts events, players, invitations and alert emails | ADR-394 |
| Q-400 | When does the XP of the streak milestones get a console page? | The amounts are fixed (migration 0068) | ADR-298 |
| Q-420 | When does the sign-in SMS take its words from the console? | Its words are fixed in the code | T-706c |

## Developer

The code does something else than the question recommends, and no decision says so. Build it or decide it.

| ID | Question | Until it is answered | Where |
| --- | --- | --- | --- |
| Q-070 | Should the iPhone app offer to paste the event link, as the event page promises? | It does not. The player scans or types the code again | `apps/web/src/components/CopyEventLink.tsx` |
| Q-228 | Should the dashboard use an organizer's own words for "player" and "operator"? | About 190 texts kept Questify's words. They are being changed on 24 December; this row leaves the page when that work is in | FR-941 |
