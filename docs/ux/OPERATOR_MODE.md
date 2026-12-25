# Operator mode

> What event staff do in the app, and the rules behind it. Looks and parts: [`LANTERN_TRAIL.md`](../design/LANTERN_TRAIL.md) and
> [`APP_PARTS.md`](../design/APP_PARTS.md). Words in braces, such as {player}, are the event's own words (ADR-058).

## 1. Who and when

An operator stands on a busy floor with one hand free and a queue in front. A scan takes seconds, a wrong action is hard to do, and a result can be read
from an arm's length. Operator mode exists in the phone app only, never in a browser (T-803).

## 2. Ways in and out

### 2.1 Invite by email (FR-901)

The owner adds the person's email. The person opens the link, signs in and confirms on a page that names the event. There is no invite by phone or SMS (ADR-138).

### 2.2 Personal operator code (FR-902 to FR-904)

The owner makes a long, single-use QR code for one named person. Whoever scans it signs in and is asked to confirm. After that the code is used, and the owner sees who
claimed it. Declining leaves the code unclaimed. A used, cancelled or unknown code gives no access and says so.

### 2.3 Operator and player (FR-906, FR-907)

- The events a person works at stand on Questify home, under "Operator mode".
- Only an operator the owner lets play sees "Switch to {player} mode", in Tools. It opens the player's event with the player's bar.
- An operator never scans their own code.
- A removed operator is refused at the next action and led out of the mode (FR-905).

### 2.4 Rehearsal (ADR-080)

Before the event opens, the team uses the same screens. A strip at the top says that everything is deleted when the event starts.

## 3. The screens

The bar holds Home, Prize desk, **Scan** in the middle, Inbox with its count, and Tools (FR-920). What the owner switched off for an operator is not offered: a tool is missing
from Tools, and a tab says that it is off for them.

### 3.0 Rules for all of them

- **Entering** goes straight to the camera of the station this phone was last at, once, and only from Home. Back leads to Home, and a push that opened a request is not taken over.
  With no station yet, Home shows the list. The phone keeps the event and the station for the person signed in, so the mode opens without a connection. The server decides every scan.
- **Nobody is moved.** When the station or the session an operator stands at is gone, nothing takes its place by itself: the list opens and they pick the next one.
- **One scanner** serves the station, a session's door and the prize desk. The camera fills the screen. On top: leave, the name (a tap changes it), sound and light; at a door the title
  says what is done there and the session stands under it. The frame for the code never moves: "Checking…" hangs under it on a dark strip. Below at a station: "Your scans today" and
  **Manual award** with this station's quest filled in, for a code that will not scan.
- **Four answers**, each with its own ground, sign, word, tone and buzz: counted (green, a check), done before or nothing to do (amber, a warning triangle), refused with the reason (red, a
  cross), and **not counted** when the server gave no answer (charcoal, a crossed cloud). A check means "counted" and nothing else. An answer stays until another code is read or someone
  taps, and at least 0.8 seconds, "Not counted" 1.5. Android's Back takes it away as a tap does, and a screen reader finds nothing of the page under it.
- **One code, one scan**, for as long as it stays in the picture and for 5 seconds after that. One that was not counted may be scanned again at once and goes out under its first key, so it
  never pays twice. While it does, "Not counted" stays on the whole screen until the server has answered. If the server had counted it the first time, the answer is the green one and not
  "done before". "Your scans today" follows the answer and never comes before it.
- **No connection:** the camera rests, the page says so with a crossed cloud and asks the server every 3 seconds, never two questions at once. Nothing is queued or replayed. Lists stay
  readable, their buttons are off.
- **No answer to a hand-over, a cancelled reservation or an award:** "Not saved", and the app asks the server every 2 seconds until it knows. If it was saved after all, it says so once: a
  hand-over and an award over the whole screen, a cancelled reservation on its row. Until then a second award waits, and the same one sent again counts as the first. So does a sale or
  a scan: for ten minutes, also when the next try is turned away before anybody looked at it (new terms, too many calls) and when operator mode was left in between. A tag that is written
  and not registered yet waits as long as its page is open.
- **Sound** has its own switch, on from the start. It is heard on a silent phone only inside operator mode. The phone buzzes either way.

### 3.1 Home

The chosen station with "Today", "Last hour" and "Waiting" (the inbox count, hidden without the right to it), **Start scanning**, and the sessions whose door is open now. "Today" and "Last hour" count
the station's quest for everybody; "Your scans today" on the scanner counts this operator's own (ADR-251). An operator limited to some quests sees only those, and no session doors. Staff
who scan nobody see the work they do have instead.

- **Hours:** a station whose quest opens or closes says so in one line, here and in the list of stations: "From 18:00" before, "Until 23:30" while it is open, "Ended" after. They follow the
  server's clock, by which a scan is judged. A station that is always open says nothing.
- **A quest that is hidden or deleted** is no station: no scan counts there, so the list leaves it out, and whoever stood there picks the next one.
- **No station yet:** Home and the scanner say so and whom to ask, and Scan rests in the bar.

### 3.2 Station

The operator holds the camera on the player's My QR; no button is needed. The answer always shows the username, so it can be compared with the person.

### 3.3 Prize desk

The tab shows the desk's place and hours, and under the thumb the two ways to a player: their code or the search. From there the desk goes round: camera or search, the player with what
waits for them, **Hand over**, "Handed over" over the whole screen, camera again. It never awards points (FR-926), and it shows no price, score or balance.

- **What waits** stands on the tab under the desk's place: how many, and of each prize its picture, its player and how long it has waited, the oldest first. Whoever has tapped Show my QR on
  the pickup pass comes before them, marked "Ready to collect"; "On hold" marks one that cannot be handed over now. A row opens that player's page; nothing is handed over from the list.
- **The picture** is the organizer's photo of the prize, so staff find it on the table behind them. Without a photo it is a drawing of such a thing.
- **The player confirms in their own app** (ADR-137), the way the owner chose (ADR-150). *Collect first* (default): the player taps Show my QR on the pickup pass, then the operator
  hands over. *Desk offer*: the operator offers, and the player accepts on My QR within 2 minutes.
- **The main button is the next thing to do.** A player's only prize has its Hand over at the bottom, with "Next player" above it. Of several, each has its own button. "Next player" is
  the main one when nothing is left to hand over.
- **One player at a time.** "Next player" and Back wait while a hand-over is on its way. An offer that the player accepts in the moment it is withdrawn counts as accepted.
- **A handover is final.** Cancelling a reservation asks first and gives the points back.
- **Search** takes an exact username or mobile number (FR-1848, ADR-156). Finds are limited per operator.
- **Held:** while a player has an open flag and the event's hold is on, or is banned, the row says "Held, ask the owner" and cannot be handed over (FR-1815). The desk is never told which of
  the two it is.
- **Paused:** a player whose redeeming is paused can neither reserve nor collect (FR-1604). Stations go on paying them.
- **Closed desk:** the tab says when it opens. Looking up works, handing over waits.

### 3.4 Inbox and review

- One list, oldest first: answers to review and requests for help, each with how long it has waited, and "Photo" where one came along (FR-927).
- **Review** shows one answer at a time, the next one already there. Approving pays at once; an answer with a photo can be approved only when its photo is on the screen. **Reject** offers
  four reasons and "Something else"; the player reads the reason in their own language. Where a quest takes one answer only, the reasons say "Rejecting is final". What became of an answer is
  said on that answer; a moment later the answer, its player and the count change together. One that someone else dealt with says so and goes the same way.
- **A request for help** can be answered and solved here; passing it on to Questify is done in the dashboard. Who opened it first is shown to the others; the second reply is refused, and its text stays in the box.

### 3.5 Tools

- **Manual award** (FR-308 to FR-310) is one page: the last five people scanned or a search, a quest or points with the limits beside them, a reason. A sheet says it back before it is made
  (F-196). Only while the event is live.
- **Review** and **Session door** (check-in of an agenda session) open the same pages as from the Inbox and Home. A door is for operators who are not limited to some quests.
- **Rotating QR** fills the phone with a code that changes. It opens at once when only one quest uses it. A code that cannot be renewed is taken away; its frame then says why, with "Try
  again", and never stands empty.
- **Write NFC tag** writes a quest's tag, or says why this phone cannot.
- **Pair a device** and **My devices** connect a station, a kiosk or a big screen, and end it (T-309).
- **Practice mode** (FR-929, ADR-250) shows real answers to station scans and saves nothing. A strip says so on every page, and the tools that write are locked meanwhile. It ends with a restart or
  when the mode is left.

## 4. What an operator may meet

| Case | What the app says | What to do |
| --- | --- | --- |
| The code is unknown or old | Refused, with the reason | Ask the player to open My QR again |
| The player has not joined this event | Refused | They join with the event's code, then scan again |
| The player is banned or no longer in the event | Refused, without the reason for the ban | Send them to the owner |
| The quest is paused, over or not open yet | Refused | Choose another station |
| The quest is not one that staff scan | Refused | Choose another station |
| Done before | Its own answer, no points | Next player |
| A right was switched off, or the station is not theirs | Refused | Ask the owner |
| The event is about to open | Refused | Try again in a minute |
| Two operators at one answer, request or prize | The first one counts, the second sees that it is dealt with | Next one |

## 5. Words

- {player}, {operator}, {quest} and {category} are the event's own words in both languages. Outside the event Questify's words are used.
- Results use very few words, with the reason in a second line. Colour is never the only sign.
- Digits are 0 to 9 in both languages (ADR-018). The camera, codes and photos do not mirror.
