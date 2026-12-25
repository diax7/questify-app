# The organizer's dashboard and Questify's console

What the two websites are made of, and the rules they follow. How they look is in [`WEB_PARTS.md`](../design/WEB_PARTS.md) and
[`LANTERN_TRAIL.md`](../design/LANTERN_TRAIL.md); the words are in the message catalog and
[`ARABIC_GLOSSARY.md`](../design/ARABIC_GLOSSARY.md); what each part must do is in [`SRS.md`](../SRS.md). The decisions behind this page: ADR-853,
ADR-854, ADR-863, ADR-865, ADR-879.

## 1. Who uses them

| Person | What they can do |
|---|---|
| **Owner** (one per organizer) | Everything an editor can, and: the team, the request for activation, the limits for awards, operators, the event's features, handing over the organizer |
| **Editor** | Builds and runs events. The owner can limit an editor to chosen events (FR-1724); such an editor sees no other event and cannot make one |
| **Questify admin** | The console: one role, every action and every look at a person is logged (FR-1410) |
| Operator | Works in the player app, never here ([`OPERATOR_MODE.md`](OPERATOR_MODE.md)) |
| Sponsor | No sign-in and no report link (FR-1304) |

There is no read-only seat (FR-1013). The team is never on a ranking and wins no prize (FR-1014).

**Sign-in** is the same for all three: email and password, then a code by email. A session ends after 30 minutes without use, an
admin's after 15; it lasts 12 hours at most, an admin's 8. What a page's timer reads does not count as use.

## 2. From sign-up to a report

1. **Sign up** with email, password and the emailed code, and accept the organizer's documents (FR-1401, FR-1726). No approval.
2. **New event:** blank, from a template or as a copy. Five fields: name, start, end, kind, place. Then its look. Everything else has a
   default. The event is a Draft.
3. **Build:** quests in categories, rewards, the prize desk before the first item reward (FR-1716).
4. **Try it on a phone:** the team joins the Draft with the rehearsal code and scans the real printed codes (FR-1721). What they did is
   deleted when the event starts (FR-1722).
5. **Ask Questify:** the owner requests activation. Questify sets the player limit and the add-ons, or sends the request back with a note.
   Nothing is paid or priced here (FR-1020).
6. **Live** at the start time. **Ended** at the end time; the shop stays open for the days the organizer chose. The owner confirms the
   winners, then reveals them (FR-1719).
7. **Report:** the numbers, the files and the printed report. Later the event is archived.

The guided setup (FR-1751 to FR-1756, FR-1846) walks through the same forms in ten steps. It is optional and opens from the menu of the
event's page. "Explain this" in a page's menu opens the one step about that page.

## 3. The dashboard

### 3.1 The frame

- **Home** lists the events of every organizer the person works for, with what waits. Beside it an organizer has two pages: events and team.
- **An event's menu** has the overview and five groups that fold. Which stand open follows the event's life. Pages that belong
  together are tabs over the title. The list is `EVENT_PAGES` in `apps/web/src/lib/dashboard-nav.ts`; a test fails when a page has no row.

| Group | Pages (tabs in brackets) | Open while the event is |
|---|---|---|
| Build | Details (Features, owner only) · Quests (Community goals, QR codes) · Design (Layout, Words) · Sessions · Maps · Sponsors | draft, scheduled |
| Invite | Joining (Invitations, while Questify offers them) | draft, scheduled |
| Run | Control room · Inbox (Help, Flagged, Submissions) · Players (Points given, Exclusion list) · Announcements · Operators (Devices, Big screen) | live |
| Rewards | Rewards (Souvenirs) · Prizes · Double points | draft, scheduled, ended, archived |
| Reports | Analytics (Report) · History | ended, archived |

- The number beside a page says what waits there. On a phone the menu is a sheet, and a live event has a bar of four pages.
- One button in the top bar holds the account, the team, the other organizers, the language and "Sign out".
- The search in the top bar finds a page by its name or by an older one.
- A page the person may not open is not in the menu, and the server refuses it. A locked add-on is a line with "Ask Questify" (FR-1827).

### 3.2 Events

Each event shows its cover, its state (Draft, Scheduled, Live, Ended, Archived), its times and what waits. From here: a new event, a copy,
delete.

### 3.3 The event's page

It answers one question at each point of the event's life.

| When | What it shows |
|---|---|
| Before | What is still missing (needed first, then "have a look"), the first missing thing as the main button, activation, "Try on your phone" |
| Live | The numbers, "Needs you" beside "Right now", quick actions, the chart |
| After | The winners, the report and what is left to close |

The checklist advises; it blocks nothing.

### 3.4 Quests

- Categories hold quests in the order players meet them. A category can open at a time, after another one or together with the community;
  be played in order; start afresh each day or week; pay a bonus; be hidden behind a secret code; be for some players only.
- A quest's type is chosen first and stays. The form shows only the fields of that type. The types are in
  `packages/shared/src/quests/registry.ts`.
- Every text has an Arabic and an English field; one of them is enough (FR-1008).
- In a live event, a change that touches what players already did asks first (section 5).
- A quest's row says where it is scanned and leads there: to its printed code, or to the station, the kiosk or the operators of one that
  has none.
- Over a longer trail "Categories 4" lists the categories with how many quests each has, leads to one and adds one more. The filters name
  what is in the list ("Polls", "Flash quests"), also what is over; "Live" and green stand only for what is open now.
- A community goal is a bar with its steps under it: each number at its mark, and what it gives under the number.

### 3.5 Codes

- A sign for every code that is printed: the quests', the stamps of a passport, and the secret code of a hidden category. Over each stands
  what it is for, in both languages; its file is named the same way.
- The browser prints them, several to a page or one, or saves them as a PDF; what a category or a search leaves on the page is printed.
- Under them, only on the screen, "Not printed": the scan quests without a printed code, each with where it is scanned. One that nothing
  can scan yet says so and leads to pairing a device.
- A new code ends the old one at once (FR-1711). NFC tags are written in the app's operator mode, not here.

### 3.6 Rewards

- Three kinds: an item at the desk, a digital code, an experience. The kind is chosen once.
- The prize desk has one place, an optional map pin and optional hours. An item reward needs the place first.
- Codes are uploaded as a list; a code that was given out never changes. Stock cannot go below what is reserved.
- The desk stands in one line over the shelf, also while nothing is on it: prizes for places need it too.
- The shelf shows each reward with the picture players see, its price, and how many are left, reserved and collected. While the shop is
  open, what is gone or nearly gone stands first in a group of its own ("Running out 2"), the emptiest on top, each with "Add stock"; the
  others follow in the order players see them. A row has one chip at most, the number left, red for none and amber for a few or the last
  one; who presents it is a line under its name. One table sets the stock of all of them.
- Prizes for places of the ranking, what quests give and the reveal are on Winners and results (3.10).
- **Souvenirs** are what a player keeps on their profile: a frame, a title or a character. Each row shows it as players see it (a frame
  around the outline of a person, a title on its brass plate), says who gets it (everyone who joined, who finished a category or every
  quest, places of the ranking), and has one state and one number: how many have it, a dash while nobody can. A draft can change; once
  activated it cannot, and it goes out by itself. One for places awaits the confirmed results. Only when the server could not send some is
  there a button to send them.

### 3.7 Operators

- The owner invites by email, or prints codes that each make one operator (FR-1720). Editors only look.
- Each operator has abilities (all on by default, FR-908), the quests they may scan, and may play only if the owner allows it.
- The page also shows how each one's day is going and who got what from whom, and takes a message to the team.
- Devices are paired with a code from their own screen: stations, kiosks, big screens. Unpairing ends them at once. The paired ones
  stand first, each with its last contact; one that has been silent for five minutes in a live event is marked. The pages a device opens
  are large while nothing is paired, and a short list below after that.

### 3.8 Control room

Opens with the event; before that it shows when, and the way to try the event on a phone. It holds the live numbers (the Inbox and what
runs low lead to their lists), what runs right now (double points, flash quests, open polls, a cheers moment: what ends next first, each
with the button that ends it), the quests with how many finished them, the newest scans, and the actions: announce, launch a flash quest,
double points, start a live poll, give points or a quest, pause a quest, skip a broken step. An action whose feature is off is not there.
After the end only the numbers stay. When the connection is gone, the page says from when its numbers are.

### 3.9 Inbox

One queue for what needs a person: prize problems, other help requests, join requests, flagged players, answers to review; the oldest first
inside each. Every kind stands under its name, with how many wait and since when, and has a list of its own too, as a tab in the same order.
The number in the menu follows within a second of an answer.

Rejecting an answer needs a reason. The four usual ones are one press each and reach every player in their own language; other words go as
they were written. Where the quest takes no second answer, the question says first that rejecting is final.

### 3.10 Winners and results

- **Before the event:** the prizes for the places of the ranking with their switch, what quests give at the prize desk, and the
  organizer's own rules with the public page that shows them. From the start on, who wins what is settled.
- **While it runs:** the places as they are, the first three on a podium.
- **After the end:** three steps on one line, one word each (Confirm, Reveal, Handover), and one button on the page, the next step. The
  owner confirms: the places freeze, and a player with an open case is named in the question (FR-1719). The owner reveals, after reading
  what players, winners and the big screen will see, and sets the last day to collect. Then the last lantern shows how many prizes still
  wait, the day they are collected by stands under all three steps, and the button is **Open prize desk · 3**, for the whole team: where
  the desk is and when it is open, everybody who still waits there with their prize, and the way to the people on site. The lantern is lit
  when nothing waits any more, and the page leads to the report. An editor sees all of it and the words "Waiting for the owner".
- **A prize** says how many pieces to have ready ("Needed: 7" for places 4 to 10), and from the reveal on how many wait and how many were
  collected. **Equal points** that decide a prize or a place on the podium carry the word "Tie": whoever reached them first stands higher
  (FR-606).

### 3.11 Analytics

Four totals come first: joined, took part with their share, prizes collected and waiting. Both numbers of prizes count the same three kinds:
the shop's rewards, the prizes of the ranks and the things quests give. The last leads to where they wait: straight to the shop or to the
winners, or to a drawer that names each place when there are several. Under them the evening as two lines, the quests done and the people
who joined. Both are counted in the same steps over the same time and say so ("hour by hour"), the hours or days stand under their places,
the highest point says when and how many ("04:00 · 7"), and an hour that still runs is a ring. A running event opens on today, with All
beside it. The time runs from left to right in both languages.

Then how people came in, the way that brought most first (the ways nobody used stand behind "View more"), and on how many days they played;
the quests completed most and least, each with how many of its ratings liked it; and one card for a category in order: its steps measured by
the first one, and once, between two of them, where most stopped ("8 of 11 stopped"). A category in any order has no such card. Last the
points, and each reward in the shop's own words. With a sponsor chosen, only that sponsor's items count, and a count of 1 to 4 reads "Fewer
than 5" (FR-1626). The spreadsheet files are behind one button in the header. There is no time spent and no heatmap (FR-1203).

"Report" is one sheet of A4 to hand to a sponsor (FR-1208): the event with its cover and logo, four numbers, how it went, the quests
completed most, the prizes collected and the sponsors, in either language. The quests completed are the largest number; beside it how many
joined, how many of them took part with their share, and the prizes collected: people and no points. While the event runs the cover says how
far the numbers go ("Through 25 Dec · 11:10"); after the reveal the line of the rank prizes says until when they can be collected, as long
as one waits. Under a sponsor's logo stands what it is linked to and what came of it ("Sadu scarf", "Fewer than 5 collected"). The tables
behind it are a second sheet, printed only when asked for. **A number of one to four is nowhere on it** (ADR-393, ADR-887): not in a list, a
curve, its peak, a label or a total. The curve goes by the hour and its base stands for 0 to 4; where the hours are too small it goes by the
day, and a day under five has words and no bar; where nothing useful is left there is no chart and the lists are longer. A hidden number has
no empty bar beside it. Where the total would give a single small number away, also the prizes that no list counts, the smallest of the
others reads "5+". The paper is there as a whole or not at all; only on a visit of Questify's support it stands without the souvenirs, which
support does not see.

### 3.12 Team

- Everybody on the team in one list, the owner first, with the same columns in every row: their role, the events they may open, and where
  they stand. An editor's events are the button that changes them, for the owner. Under them who was invited by email, "Invited" and until
  when; what they will open once they accept has a dashed outline. The owner invites, and has the rest in each row's menu: hand over,
  remove, cancel an invite.
- The organizer goes to an editor from their own row, or to any address from the owner's. The former owner becomes an editor, and an editor
  can leave. Each step of a handover asks for a fresh sign-in and tells every owner by email (ADR-859).
- "Email alerts" beside the list are the reader's own switches, each saved at once (FR-1727). While Questify sends none, a chip says so
  (ADR-360).

### 3.13 Joining

- What is sent out stands first, in either language: the event's link as a chat shows it, its QR code and join code, and a poster of one
  sheet of A4.
- Who can join is a list of settings, each with how it stands now and "Edit" at its end, or "Fixed" with the reason where it stays as it
  is. The guest list stands under the rule that lets in nobody else, a switch whose message says how many are on the list (FR-132). While
  nobody is, "Add guests" stands in place of the switch. A guest is found by the whole number or email. Up to five questions follow
  (FR-129).
- Everybody sees every category and reward until one is kept for a group: those with an answer to a question, or a tag on the guest list
  (FR-1708).
- Showing full names adds the question for them; nobody has to answer it, and who leaves it empty shows by username (FR-1842).

### 3.14 Questify invitations

- One row for each request: whom it is for, where it stands and what came of it, with Questify's note under it. A press shows the whole
  request; nothing in it can be changed, only taken back while nothing has gone out (FR-738).
- "New invitation" is there while no other request is on its way. Until Questify offers invitations the page says only that.

### 3.15 History

- What was changed, to what, from which value to which, by whom and when, the newest first (FR-1029), each with the picture its page has in
  the menu. Every kind of change has words of its own: a sent announcement is not a scheduled one, a new map not an edited one. Under them
  stands what it was about: the map, the souvenir, the announcement. What one person did to one thing again and again within a minute is one
  line with its number.
- Changes prepared through the API stand in a view of their own, which is there only when an event has some. A set opens with everything
  that can be applied ticked already; applying lists the ticked ones and asks, and "Close without applying" is in its menu (FR-1034, FR-1035).

### 3.16 My account

- The email the reader signs in with, and the password, changed in a drawer. A password that is too short, leaked or typed differently the
  second time is said under its own field. Changing it signs out every other device (T-020).
- The devices signed in to the account, this one first, each by its browser and system with when it was last used. One other device or all of
  them can be signed out; it asks first, and a sign-in that is not fresh needs the code from an email (T-810c).

## 4. The console

For Questify admins only, on the same frame under a night bar, with six groups. The list is `CONSOLE_PAGES` in
`apps/web/src/lib/console-nav.ts`; a test fails when a page has no row.

| Group | Pages (tabs in brackets) |
|---|---|
| Today | Today · Activation (Add-ons asked for) · Readiness · Invitations |
| Organizers | Organizers · Usage (Features) |
| Players and safety | Players · Reports · Flags · Tickets · Blocked words (Allowed names) |
| Player app | Daily content · Questify quests · Seasons · Home · Intro · Catalog |
| Texts and legal | Translations · Messages · Legal and help |
| System | Health (Numbers) · Switches · Admins · Admin log · Review demo |

### 4.1 Today and activation

**Today** shows what waits, what is live, how the system is and what starts soon. The strip of recent actions names nobody, so opening the
page leaves no entry in the log. **Activation:** the admin chooses no limit, a soft one (warns at 80 % and 100 %) or a hard one (joining
stops), and the add-ons; or sends the request back with a note. An admin can activate an event that never asked.

### 4.2 Organizers and events

An organizer's page has its events, team, features, usage and the owner's email. An admin can suspend an organizer or one event, with a
reason, and bring it back. **Support** opens an event for 15 minutes, to look or to change, with a reason (FR-1408, FR-1837). The team
sees what support changed, not that it looked (ADR-409).

### 4.3 Reports

Reports from a live event come first and are due in one hour, others in a day. An admin dismisses one, or takes the content down and can
put it back. A ban from Questify is a decision of a person, with a reason; the player reads it with the address for an appeal.

### 4.4 Content

- **Daily content:** the schedule, the question bank and the daily words. It warns when fewer than 7 days are filled (FR-1733). A day
  without a question has no challenge and breaks no streak.
- **Catalog:** event templates, achievements, items, level titles, the XP table and the amounts. A change of a template changes no
  event that was made from it. A change that moves players asks first and says about how many.
- **Seasons** are read only: they turn over by themselves (FR-1786).
- **Translations:** a text is saved in force at once; legal and consent texts are read only there and have their own page with versions.

### 4.5 Switches

A feature's switch saves at once and carries the message players read while it is off. Tuning numbers have a range. Maintenance and the
banner on Home are here too. The arrow beside a value puts back what the app ships with.

### 4.6 Usage

Events, players, invitations sent and alert emails sent, for each organizer and each event. Nothing counts sign-in SMS, promotional
email, push and storage yet (Q-361).

### 4.7 Support contact

On Messages: a WhatsApp number, a phone number and an email. The contact page, the app and new versions of the legal texts read them. An
empty one is not shown.

### 4.8 Admin log

Every action of every admin, also what support did in an event, with who and when, never the value before or after. Reading it is
recorded. Nothing in it can be changed.

---

## 5. Asking before an action (ADR-063)

Before an action that matters, a dialog says what will happen, in plain words, with the real names and numbers (FR-1031, FR-1032).
Nothing runs until the person agrees.

- The title names the action and the thing. It never says only "Are you sure?".
- The button repeats the action. For what cannot be taken back it is red, and the focus starts on Cancel. Escape cancels.
- When there is a choice about players' points, nothing is chosen beforehand.
- A correction of points is a new entry in the record, never a change of an old one.
- What is one tap to undo does not ask: its message has "Undo".

| Action | Where | What the screen must explain | Branch choice | Code (`apps/web/src/components`) |
|---|---|---|---|---|
| Delete an event | Dashboard | Everything removed: categories, quests, rewards, players' records; cannot be undone | none | `overview/EventHead.tsx`, `EventsPanel.tsx` |
| Delete a category with quests | Quests | What happens to its quests (move to another category or delete) and to players' points | Move or delete quests; keep or remove points | `quests/use-stage-removal.tsx` |
| Delete a quest players completed | Quests | Number of players, points involved | Keep or remove points | `quests/use-quest-removal.tsx`, `quests/PlayedDialogs.tsx` |
| Edit points of a quest with completions | Quests, live event | Number of players who completed it, points before and after | Future completions only, or also past completions | `quests/use-quest-saving.tsx`, `quests/PlayedDialogs.tsx` |
| Hide a quest, or change the order, in a live event | Quests | That players see it at once ("The event is live") | none | `quests/use-asked-change.ts`, `quests/use-moves.tsx` |
| Edit a quest or a category in a live event | Quests | The button says it: "Save and publish" (ADR-891) | none | `quests/QuestDrawer.tsx`, `quests/StageDrawer.tsx` |
| Turn a feature off in a live event | Features, Rewards, Big screen | What players lose sight of; what happens to points, stock and reservations already made | none | `event/use-on-off.ts`, `EventFeatureSwitch.tsx` |
| Delete a reward | Rewards | It leaves the shop; what is reserved stays valid | none | `rewards/RewardsPage.tsx` |
| Activate a souvenir | Rewards, Souvenirs | Who gets it; that it and its rules cannot change any more, and stay with who earned it | none | `souvenirs/use-souvenirs.tsx` |
| Stop a souvenir | Rewards, Souvenirs | What was earned stays; giving it again takes a new one | none | `souvenirs/use-souvenirs.tsx` |
| Make a new code for a quest | QR codes | Old code stops working now; reprint | none | `codes/CodesPage.tsx` |
| Pause a quest | Control room | Players cannot complete it; they see it as paused | none | `run/use-room-actions.tsx` |
| Skip a broken step | Control room | Which step, how many wait behind it; a skip pays nobody (ADR-386) | none | `run/use-room-actions.tsx` |
| Award by hand | Control room, player page, Points given | Player, points, reason; a new entry in the points record | none | `players/GiveDrawer.tsx` |
| Award to a group | Control room, Points given | Group name and size, total points, reason; outside operator caps | none | `players/GiveDrawer.tsx` |
| Remove points or an award | Inbox, player page | Player, points removed, a new entry added | none | `players/PointsRecord.tsx` (asks for a reason) |
| Ban a player from an event | Inbox, player page | The player cannot play, collect or stand on the ranking; the record of their points stays | none | `players/use-standing.tsx`, `inbox/FlagDrawer.tsx` |
| Pause redemption for a player | Inbox, player page | What the player sees | none | `players/use-standing.tsx`, `inbox/FlagDrawer.tsx` |
| Stop holding the prizes of flagged players | Flagged activity | How many players can collect theirs at once | none | `inbox/HoldRow.tsx` |
| Launch a flash quest, boost or announcement | Control room | Who receives it; that a push goes to all players who allow pushes | none | `run/use-room-actions.tsx`, `run/AnnounceDrawer.tsx`; double points (`run/DoubleDrawer.tsx`) tell nobody, so their form is enough |
| Remove an operator | Operators | Access ends now; their record stays | none | `onsite/use-team-acts.tsx` |
| Remove an editor | Team | Access ends now; their change log entries stay | none | `team/use-team-acts.tsx` |
| Sign another device out, or all of them | My account | Which device; it needs a new code to sign in | none | `account/Devices.tsx` |
| Transfer ownership | Team | The new owner; the former one becomes an editor; the invitation expires | none | `team/use-hand-over.tsx` |
| Take back the request for activation | Overview | Event stays Draft | none | `overview/use-activation.ts` |
| Confirm the results | Winners and results | The places freeze; who has an open case | none | `results/use-closing.tsx` |
| Reveal the winners | Winners and results | What players, winners and the big screen will see; until when prizes wait | none | `results/RevealDrawer.tsx` |
| Change event dates or time zone | Details | Times that shift for players; quests with their own windows | none | `event/DetailsForm.tsx` (an event that is not a draft) |
| Change who may join a live event | Details | What it means for new people; the players of now stay | none | `event/DetailsForm.tsx` |
| Apply a change set (reviewed items) | History | The list of selected items with before and after values | Apply all, or only the selected items | `history/ReviewDrawer.tsx` |
| Open an event as support | Console | 15 minutes, to look or to change; the action is logged | Reason required | `console/EventSupport.tsx` |
| Activate an event, send a request back | Console | The limit and the add-ons; the note the owner reads | none | `console/EventDecision.tsx`, `console/ActivationPage.tsx` |
| Suspend an organizer or an event | Console | Its events are hidden from players and its dashboard is read only | Reason required | `console/Suspend.tsx` |
| Take reported content down, or retire a Questify quest | Console | Players stop seeing it; the event's history says so | Reason required for reported content | `console/ReportPage.tsx`, `ConsoleQuestify.tsx` |
| Ban a player from the platform | Console | The player cannot play anywhere; the appeal email address is shown to them | Reason required | `console/PlayerActions.tsx` |
| Save the XP table or the amounts | Console | About how many players go up or down; each amount, old and new | none | `CatalogXpTable.tsx`, `CatalogAmounts.tsx` |
| Sign out | Dashboard, console | The session ends | none | `useSignOut.tsx` |
| Leave a page with unsaved edits | Dashboard, console | The edits are lost | none | `DraftGuard.tsx`, `lib/use-leave-guard.ts` |

Also asked, beyond the table: leave the organizer; delete a question of joining with its answers; remove a guest or an exclusion; take a
rank prize or a quest item off; delete a map pin; delete the draft of a souvenir; make, replace or stop a public link to survey results;
clear the finale; stop a cheers moment; stop or delete double points; cancel a waiting announcement; cancel an operator's code or
invitation; unpair a device; accept every join request at once. All go through `useConfirmation`.

An owner cannot delete an organizer account: there is no route and no screen for it (Q-088 asks what the terms promise).

## 6. States

Every page has its loading, empty, failed and done state, built from the shared parts (`Skeleton`, `StateView`, `Failed`, the message with
"Undo"; examples in [`WEB_PARTS.md`](../design/WEB_PARTS.md)). The rules:

- **Loading** draws the shape of the page, never a blank one.
- **Empty** says what will be here and offers the one action that fills it.
- **Failed** says what failed and offers "Try again". What was typed stays. A read that fails later keeps the old values and says from when
  they are.
- **Done** says it once, with "Undo" where it can be taken back.
- **Not activated:** a chip in the header leads to the activation card. The team can build and rehearse; the public page and the links stay
  closed to everybody else (FR-1737).
- **Player limit:** a soft limit warns, a hard one closes joining and offers the waiting list. Only Questify raises it (FR-1821).
- **Suspended:** the dashboard reads only, with the reason (FR-1607).
- **No connection:** a strip over the page. Nothing is saved in half.

## 7. Edge cases

| Case | What happens |
|---|---|
| Session ended | The page says so. A page with unsaved edits stays as it is; after the new sign-in, also in another tab, the person carries on there |
| Two editors change the same thing | The last save wins; History shows who changed what |
| A choice the server refuses | It goes back to what it was and says why |
| The event starts or ends while a drawer is open | The page turns to its next face once the drawer is closed |
| Activation refused | The owner reads the note, the event stays a Draft and can ask again |
| Invitation to a team or to own it has expired | The person is told to ask for a new one; the owner sends it again |
| End before start | Refused, with the field named |
| Wide tables on a phone | Rows stack; nothing scrolls sideways at 360 px (FR-1746) |
| A long name or a missing language | The name wraps; the other language stands in |

## 8. Words

- The organizer renames "player" and "operator" once per event (Design, Words); every text about that event uses them, also in the
  confirmations. Pages about the account and the console use the usual words.
- The dashboard speaks Arabic or English, by the person's choice and first by the browser's.
- An Arabic field reads right to left and an English one left to right, whatever the page's language. Codes, phone numbers, emails and the
  time axis of a chart never turn.
- Digits are Western in both languages (ADR-018). Times are in the event's zone, and say so.
- A button is a verb that names the result. An error says what failed and what to do.
- No price, no invoice and no word about paying (FR-1020).
