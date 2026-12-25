# Player app

> What a player can do on each screen, in which order, and the rules behind it. Looks, moments and parts: [`LANTERN_TRAIL.md`](../design/LANTERN_TRAIL.md) and
> [`APP_PARTS.md`](../design/APP_PARTS.md). Requirements: [`SRS.md`](../SRS.md).

## 1. The two worlds

| | Bar | At the top |
| --- | --- | --- |
| Questify, outside events | Home, Explore, **Scan**, Journey, Profile. In Arabic every bar reads from the right | |
| Inside an event | Home, Quests, Map, **Scan**, Rewards, in the organizer's order with Scan in the middle. Map and Rewards go when the event has them switched off | The event (a tap lists the player's other events and the way out), what can be spent, notices, the player's own picture, which opens Profile |

The app opens the player's most recent live event on this phone, else Questify home (FR-624, FR-1610).

## 2. From a poster to the first points

Target: under 3 minutes, installation included (`METRICS.md`).

1. The player scans the event's QR code, opens a link, or types the code.
2. **The invitation** shows what the event is, its quests, how to join, and what the organizer will see. Nothing is asked yet (ADR-031).
3. **Join** asks for an account only now (ADR-089): phone or email, then the code. Accepting the terms and asking for the code are one step (ADR-845). A new player then chooses a username, a character and
   gives the year of birth; under 13 no account is made.
4. **The gate opens** when the server has said yes, and the welcome points arrive. A short story follows, once on a phone, and every card of it leads into the event (FR-1801).
5. **Home** names the next quest, and the first scan pays.

A first start without an invitation plays the language choice and the story first (ADR-096). It asks for no permission. The question about offers comes at a later start (ADR-845).

A private event ends in a request that waits for the organizer. A full one offers the waiting list. Every refusal has a way on.

## 3. Rules that hold everywhere

- **One next quest** (ADR-845). Home, the trail and the celebration name the same one: the one the organizer pinned, else the open flash quest that ends first, else the first open stop. The server decides.
- **One ending for every quest** (ADR-881): the seal, the points into the purse, what else was won, the way on. It looks the same whether the player, staff, a kiosk or a reviewer finished it.
- **Nothing is shown before the server confirms it.** A finished game and an answer on a lost connection are sent again with the same key, so nothing is lost and nothing counts twice.
- **One thing at a time** (ADR-877). What opens by itself waits for a calm screen: no camera, no game, no open sheet.
- **No connection:** the page says so, keeps what it last knew, and goes on by itself. Pages without data say what failed and offer "Try again".
- **Every state has a way on:** loading, empty, failed, locked, ended and not allowed are designed screens with a picture, a short title and one action (ADR-370).

## 4. The screens of an event

| Screen | What it is for | Rules |
| --- | --- | --- |
| Home | Where am I, what do I do next, what have I won | The next quest, the player's points and place, and the prizes that wait stand first in every event. The organizer orders the rest. A block with nothing true to say is not there (ADR-873) |
| Quests | The trail, and a list one tap away (ADR-858) | Finished stops keep their seal; locked ones say what opens them. A quest type that is switched off is not shown (ADR-876) |
| A quest | What to do, what it is worth, one main action | See section 5 |
| Scan | The camera, or My QR to show to staff | The same camera reads quest codes, and NFC tags where the phone can. A code that is not for this event says so |
| Map | The event's boards with quests, booths and services | A reference without routes and without the phone's position (FR-825). "You are here" is the last station scanned (FR-827) |
| Ranking | The first ten and the player's own row (ADR-052) | A second view for today in an event of several days. It never shows how far away the next player is (ADR-845) |
| Rewards | What the balance can buy, and what waits at the desk | See section 6 |
| Agenda | Sessions, registration, a place at the door | A place is given back until the session starts |
| Announcements, event information, sponsors, help | Practical matters | Help keeps one conversation per request |
| Points history | Every line of the player's own points in this event | Newest first (FR-410) |
| Recap | The story after the event, made to be shared | Rank only after the results are out |

## 5. Quests by type

| Type | What the player does | What follows |
| --- | --- | --- |
| Scan or NFC | Scans the code at the place, or taps the tag | The seal |
| Shown to staff | Opens My QR, staff scan it | The seal, on the player's own phone too |
| Photo or text | Sends an answer | It waits for the team, or counts at once when the organizer chose that. A refusal says why |
| Quiz | Answers question by question | The result with what was earned |
| Vote or survey | Chooses, or fills in | The bars of a vote after the seal |
| Code | Types the word or code | A wrong one stays in the field |
| Meet someone | Two players scan each other | Both get the seal |
| Stamp card | Collects the stamps in any order | The seal after the last one |
| Location | Checks in at the place | The phone asks for the position the first time, with the reason |
| Mini-game | Plays a round | The server checks the round. Going back before "Start" costs no try |
| Share | Opens the phone's share menu | The seal |

## 6. Rewards

1. The shop shows what is within reach, what is not yet, and what is gone. A player can choose one reward as a goal.
2. Reserving says the price and asks once. The points leave the balance, one piece is held, and a pass with the pickup time appears.
3. At the desk the player confirms in the app before anything is handed over (ADR-137, ADR-150). See [`OPERATOR_MODE.md`](OPERATOR_MODE.md), section 3.3.
4. A digital reward gives its code at once and keeps it.
5. Spending never lowers the rank, unless the organizer switched that on.
6. When reservations are off, the prize is chosen at the desk (ADR-397).
7. After the event the shop stays open for the days the organizer chose. Home says the date and the hour it closes. Then the balance rests; points, place and stamp stay.

## 7. Outside events

| Screen | What it holds |
| --- | --- |
| Questify home | The player's events, invitations, a field for a code, the daily challenge and word, the streak, Questify's own quests, and the events a person works at. The Questify team orders the blocks (T-713) |
| Explore | Public events, with filters by city and interest |
| Journey | The level, every level reward and every achievement, open or locked |
| Profile | The character in its frame, title and level; below it the way to the locker, the event history, requests for help, contacts, signed-in devices, notifications, blocked players, a copy of the data, deletion |
| Another player's profile | What they show publicly. From here a player can be reported or blocked |

Deleting the account says what is lost and what stays, then asks once (ADR-063).

## 8. Language

- Arabic and English have equal weight. The whole page mirrors, except maps, codes, logos and the camera.
- Digits are 0 to 9 (ADR-018). In Arabic a number stands after its noun (ADR-858).
- An event can rename its currency, player, operator, quest and category (ADR-058). The words of the app follow [`ARABIC_GLOSSARY.md`](../design/ARABIC_GLOSSARY.md).

## 9. Not built

What section 5 of [`SRS.md`](../SRS.md) calls partly built or not built. On these screens above all: the prizes on the app's invitation (FR-111; the web page shows
them), leaving an event (FR-1703), and a pass for Apple or Google Wallet (FR-1758 to FR-1763; My QR does the same work).
