# App Store Connect: App Review Information

Where: App Store Connect > the app > the version's page > App Review Information. Brought up to date 2026-12-24 for version 1.0.1. The buttons named here
are the app's own English words; `store-forms.test.ts` fails when one of them no longer exists.

**Changed since November:** location is only the city on the privacy label (ADR-856); four mini-games; Questify's own ranking and day streak; banners and slides; the texts for
things the app never asks; the way to delete an account; the changing code (the old text promised a link to a page that was already paired, which cannot work: every computer has
to be paired itself); a short film is new.

## 0. The values of the day

The console's page **App Review demo** gives the first four, after **Prepare for review**. Nothing secret stands in this repository.

| Placeholder | Where it comes from |
|---|---|
| `{{REVIEWER_PHONE}}` | Questify's own number for reviewers (Q-520), typed once when the demo is made |
| `{{REVIEWER_CODE}}` | Six digits, shown **once**. Paste it into App Store Connect and into Play Console right away |
| `{{WINDOW_END}}` | The last day of the window. Take 30 days, so that it outlasts both reviews and one rejection |
| `{{JOIN_CODE}}` | The code of the demo event |
| `{{WEB_ORIGIN}}` | `https://questify.nafes.com` (ADR-838), once the live server answers there |
| `{{CONTACT_EMAIL}}` | The address someone reads every day |

## 1. The form

| Field | Answer |
|---|---|
| Sign-in required | **Yes** |
| User name | `{{REVIEWER_PHONE}}` with `+966` in front |
| Password | `{{REVIEWER_CODE}}`; the app asks for it as "Code" |
| Contact: name, phone, email | The owner's. The phone needs the country code, for example `+966 5...` |
| Notes | The text of section 2 |
| Attachment | One ZIP file with the codes and the film of section 3 |

**Why the password is a code:** a reviewer cannot receive our SMS. While the window is open, the server takes one fixed code for one number, inside the demo event only (ADR-561, ADR-563).
It sends no SMS to that number, limits wrong tries, and a test proves that the code opens no other account.

## 2. Notes for Review: copy, fill in the values, paste

At most 4,000 bytes. English letters count as one byte each, Arabic ones as two, so keep this text in English.

```text max 4000 bytes
WHAT THE APP IS
Questify is a companion app for live events. A visitor joins an event, does short quests there (scan a code, answer a quiz, play a small game), earns that event's points, sees the ranking and uses points for the organizer's prizes. Nothing is sold: no purchase, no points for money, no ad network, no tracking. Arabic and English.

SIGN IN
1. Choose a language, tap "Skip", then "Sign in".
2. Mobile number: the User name of this form. Accept the terms.
3. Code: the Password of this form (6 digits). No SMS is sent.
It works for this number and the demo event only, until {{WINDOW_END}}. Its account is at level 3. No third-party sign-in.

DEMO EVENT
"Home": type {{JOIN_CODE}} in "Event code or link" > "Open" > "Join". "App Review Demo" is a live event made for you; its organizer, players and prizes are fictional.
No printed code is needed: "Scan" > "Pick a code (review only)" lists the codes; picking one counts as a scan. Codes for the camera are attached.

EVERY FEATURE AND WHERE IT IS
Event > "Quests": scan a code, enter a code, send an answer (text or photo), vote, quiz, challenge, survey, share (system share sheet, we post nothing), stamp card, meet someone, four mini-games (cards, slide puzzle, catch, tap; native code, checked by our server), a short rating after a quest. One quest reads an NFC tag, or its QR code instead.
Event > "Home": ranking, live poll, community goal, flash quest, double points, photo wall, agenda, announcements, day streak, sponsors (name, logo, a banner over their quests), slides (may open a web page).
Event > "Map". Event > "Rewards": "Reserve" holds the points and shows a pickup code or a digital code (DEMO-...).
Outside an event: "Explore" (real public events, "Questify ranking"), daily challenge and word, day streak, slides, "Notifications" (offers and event invitations only after a yes), "Questify quests", "Journey" (levels, what they unlock), "Profile" ("Edit profile"; "My locker": items earned, never bought; achievements; "Event passport").
"Operator mode" on "Home" is for event staff; this account may use it: review answers, hand over prizes, award points, session check-in, write an NFC tag, show a changing code. To try that code: open {{WEB_ORIGIN}}/en/station on a computer, then "Operator mode" > "Tools" > "Pair a device" and scan the computer.
The attached film shows what needs a second person, a tag or an ended event: staff scan "My QR", a kiosk, an NFC tag, a cheers moment, "Your story".
Not in this version: quests by location. Location on the privacy label is the city a player may pick.

CONTESTS (5.3)
"About the event" > "Official rules": Questify runs the contest, the organizer gives the prizes, Apple is not a sponsor and not involved. Free to enter and to win. No chance: the highest score wins.

SAFETY (1.2)
Terms and guidelines come before the first answer; names and texts pass a word filter. "Report" is on quests, rewards, announcements, sessions, photos and players; "Block" on photos and players. A photo shows only if its owner allowed it and the event team picked it. Reports are answered within 24 hours. "Get help" writes to the event team.

PERMISSIONS
None at launch. Camera: only to scan and for quest photos; everything else works without it. Notifications: after joining, never needed for points or prizes. NFC: after "Tap NFC tag". Add to Photos: if you save a shared picture. Never asked: location, contacts, microphone, Face ID, photo library. The last three have texts only because built-in packages contain such code.

DELETE ACCOUNT (5.1.1(v))
"Profile" > "My account" > "Delete account", confirmed with the same 6 digits. Signing in again makes a new account.

REMOTE SETTINGS (2.5.2, 2.5.19)
Our server changes data only: texts, points, prizes, and which features above an event uses. All of them are in this build. Between versions only fixes to the app's own JavaScript are delivered (Expo Updates).
```

**If the app was refused before:** add what changed on top, in one or two sentences, and cut "WHAT THE APP IS" if the space is needed.

**With every later version** write under a first heading "NEW IN THIS VERSION" what is new and where to find it. Apple refuses general words such as "fixes and
improvements" there (2.3.1).

## 3. What to attach

Apple asks for sample codes, and for a film of everything that needs other hardware or a second person. A demo event that never ends cannot show the story of an
ended event, so that is in the film too.

- **Codes** (PDF): one picture for each printed code of the demo event, and the join code. Make them on the dashboard **after** the live address is fixed, because the address is
  inside each code.
- **Film**, about one minute, recorded on a phone with a second phone beside it. No voice is needed. Show: a tag read with "Tap NFC tag"; staff scanning "My QR"; a kiosk; a cheers
  moment; and "Your story" with its share button, from a small test event of your own that you ended.

## 4. Every feature, for the person who prepares the demo

Try each line once with the reviewer's account. All of it must work before the submission (2.1).

| Feature | In the demo event | Where |
|---|---|---|
| Scan a code | One quest for each kind: printed code, "My QR", NFC tag, changing code, kiosk | "Scan". The camera question comes when the scanner opens |
| Enter a code | One; the code stands in the quest's hint | The quest |
| Send an answer | One text, one photo (needs the photo database of the live server, `docs/SERVER.md`) | The quest. The phone's own picker, so there is no question about the photo library |
| Vote, quiz, survey, challenge | One each. Never a vote on how people look | The quest |
| Share | One | The phone's share sheet. It pays once |
| Stamp card | One with a few codes | "Pick a code (review only)" lists them |
| Meet someone | One | The same list gives the code of a fictional player |
| Mini-games | All four | The quest. The server checks each round |
| NFC | One, with its printed code as the other way | "Scan" > "Tap NFC tag" |
| Changing code | One | Section 2, "Pair a device" |
| Live poll, community goal, flash quest, double points | Running, with long times | The event's "Home" |
| Rating after a quest | Switched on for this event; it is off in a new event | After a finished quest |
| Photo wall | Open, with a few approved photos | The event's "Home" |
| Agenda, announcements, sponsors, map | A few of each | The event's "Home" and "Map" |
| A sponsor's banner, slides | One of each. No slide that opens a web page is needed | Over that sponsor's quests; the event's "Home" |
| Prizes | A few, digital ones with codes that begin with DEMO- | "Rewards" > "Reserve" |
| Rules of the contest | Complete | "About the event" > "Official rules" |
| Daily challenge, daily word, Questify quests | One for each day of the window (console, Content) | "Home" outside an event |
| Questify's own ranking and day streak | On for everyone (console, switches `questifyRanking` and `dailyStreak`) | "Explore"; "Home" outside an event and "Profile" |
| Change name and picture | On for everyone (switch `usernameChanges`). The name at most once in 30 days | "Profile" > "Edit profile" |
| "Explore" | Shows real public events only. Best to have one there that day | "Explore" |
| Report and block | On quests, prizes, announcements, sessions, sponsors, the event page, photos and players | "Report", "Block"; the list is in "My account" > "Blocked accounts" |
| Staff | The same account | "Operator mode" on "Home" |
| Delete the account | Works with the same six digits. Do it last: "Prepare for review" must follow | "Profile" > "My account" > "Delete account", or `{{WEB_ORIGIN}}/en/delete-account` |

## 5. On the day

1. The live server answers, SMS, notifications and the photo database are on, and the support page shows real contact details.
2. The console's **Readiness** list is complete. One line stays "Missing" and is right so: the check-in at a spot, because location is not in this version.
3. **Prepare for review** with 30 days and this app version. Paste number, code and join code into both stores at once.
4. Sign in with that number on a phone where the app was never installed, and **play to level 3**, so that the reviewer finds two items of the levels.
   Do not press Prepare after that: it makes a new account (Q-522). If a second window is needed, prepare and play again.
5. Submit. Leave everything running until both stores have answered. An app with contests can take longer (5.3).
6. When both have answered: **Close window**. The fixed code stops and the number is an ordinary one again.

If someone guesses codes for that number, the log says `review_demo.code_guessing`; "Prepare" gives a new code.

## 6. Answers ready

| Apple may ask | Answer |
|---|---|
| Is the developer the sponsor of the contests? (5.3.1) | Questify runs every contest and says so in the official rules in the app; the organizer gives the prizes. The wording is with the lawyer (Q-040). Apple also offers a 30-minute video talk before a submission; ask this question there |
| Why is there a fixed code? | Section 1: one number, one event, only while the window is open |
| Who pays, for what, and where? (3.1.1, 3.1.3) | Event organizers pay for running their event, by contract and invoice outside the app (ADR-076). Players pay nothing, and the app names no price in money and no place to buy anything. Event invitations, if they are ever switched on, are paid in the same way (ADR-329), never in the app |
| Can you switch on features later? | Only the ones named in the notes, which are all in this build. A switch can turn a feature off, never bring in a new one (ADR-007) |
| Why NFC? | To read a tag at a stand instead of its printed code. The player starts it, and the printed code always works too |
| Do the prizes depend on luck? | No. The highest score wins, and points buy a prize at a fixed price. Draws are forbidden to organizers |
| Is there content by users? | Yes; see SAFETY in the notes and `app-store-age-rating.md` |
| Where is the location used? | Nowhere in this version. Location on the privacy label is the city a player may pick: "Profile" > "My account" > "Interests and city" |
| Why are there texts for microphone, Face ID and photo library? | Packages inside the app contain code that could ask for them, and an upload without the texts is refused (ITMS-90683). The app never asks |
| Who are the sponsors' names and banners from? | From the event's organizer. No advertising network brings them, and nobody counts who saw them. Everyone in the event sees the same, unless the organizer keeps a group of quests for some guests. A slide or a link on "Home" may open a web page after the player agrees. Whether this is advertising is answered in `app-store-age-rating.md` |
