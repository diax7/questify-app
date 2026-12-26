# The app's shared parts

One set of parts for every screen of the player app and of operator mode (`apps/app`). Read this page instead of their code.
Look and motion: `LANTERN_TRAIL.md`. If a part misses something, extend it with the smallest change and commit that at once; never
build a second one beside it. Paths are under `apps/app/src/` and are imported as `#src/…`.

## Which frame

| The screen | Frame | Header |
| --- | --- | --- |
| Home and Explore, at the crossroads outside every event | `home/RoadFrame.tsx` | a bar of its own that floats in the painted sky |
| A page that begins with a player on the stage: Profile, another player | `screens/StagePage.tsx` | on the dark over the arch: title and tools, or `"event"` for that event's bar |
| A choice that is tried on in sight: My locker | `screens/StageDesk.tsx` | Back and title on the same dark |
| The road of levels: Journey | `CliffPage` in `questify/LevelRoad.tsx` | large title, and under it the player's level, which stays |
| Another first-level screen | `components/Screen.tsx` | large title, no Back |
| Any page under it: settings, history, a result | `Screen` with `back` | Back, title, at most one action |
| A tab of an event | `event/EventScreen.tsx` | the event bar, then the title |
| A page of an event that is not a tab | `EventPage` (same file) | Back to the event by itself |
| One step on the way in: sign-in, an invitation, terms | `components/Arrival.tsx` | Back and the lanterns of the steps, floating over its picture |
| A camera | `components/CameraPage.tsx` | Back, title and light over the picture |
| One big moment: a win, a level, a finale, the update | `components/Moment.tsx` | none |
| Something short over a page | `components/Sheet.tsx` | title and the round close button |

```tsx
<Screen title={t("nav.explore")} scroll pull={read}>…</Screen>

<Screen title={t("profile.edit")} back="/profile" scroll
  footer={<Button label={t("profile.save")} busy={saving} onPress={save} />}>…</Screen>

<EventScreen title={t("nav.ranking")} scroll pull={read}>…</EventScreen>

<EventPage title={t("agenda.title")} scroll pull={read}>…</EventPage>

const room = useSceneRoom("steps");
<Arrival title={title} back={leave} scene={{ room, picture: <GateScene room={room} />, folded: useTyping(), steps: { at: 2, of: 3 } }}
  footer={<Button label={t("arrival.acceptAndSend")} busy={sending} onPress={send} />}>…</Arrival>

<CameraPage title={t("scan.title")} back onRead={onCode} read={seen} notice={wrong}>{otherWay}</CameraPage>

<Moment skip={{ label: t("signIn.notNow"), onPress: leave }}
  footer={<Button label={t("common.continue")} onPress={next} />}>…</Moment>
```

- **`back`** says where Back leads when the page was opened from a link or a push: a path, or a function for a page with several steps.
  A button on the page that does the same calls `goBack()` (`components/PageHeader.tsx`).
- **`action`** holds a `RoundButton`, a small chip or a `Button kind="text"`. On an inside page: one.
- **`footer`** is the one main button. It stays in reach above the keyboard and above the phone's edge. Leave it out when there is nothing to do.
- **`scroll`** makes the whole page scroll. A page with a list of its own leaves it out and gives the list the pull: `<FlatList {...pullControl(read)} />`
  (`components/pull-control.tsx`); under a bar that floats over the list, `pullControl(read, 60)` says how much it covers, and on a dark page `pullControl(read, 0, "night")` gives it a light circle. `flush` on `EventScreen` leaves the
  sides to a map or a board.
- **`tone="night"`** on `Screen` or `Sheet` is a dark page. `strip` takes a line about the whole page, such as `<RehearsalStrip shown />`.
- **`backdrop`** on `Screen` is a painted place behind the header and everything else, instead of the plain paper or night (the ranking's climb).
  The page then ends at the window's edge: what stands at the foot keeps clear of it itself (`useBottomEdge`).
- **`<NightPlace corner="well" />`** (`home/NightPlace.tsx`) is that place for a page that belongs to Home, such as a daily game: a quiet corner of the same crossroads, always at night.
  What such a page says instead of its content (empty, failed) goes into `<OnSand>`, down where nothing is painted behind words.
- **`<RoadSign title={…}>`** (`home/RoadSign.tsx`) is the header of a section whose words would stand on the painting itself, on `RoadFrame` and `NightPlace`: a sign, dark at night,
  ivory by day. `children` stand at its other end, such as a day. On the page's own ground the title of `Section` is enough.
- **`fine`** on `Screen` makes the title smaller, for a small phone with a long title and a tool beside it.
- **`RoadFrame`** draws the place by the phone's own hour and moves it slower than the page. `looks` says what the page is about (`gate`, `signpost`, `shut`, `roads`), `lit`
  whether an event is on; `children` and `scene` get the `road`, which says where the painting has its gate and its sky. Nothing in the painting may stand where a header has words.
  A `Note` between the place and the first card goes in with `notes={notesRoom(texts, width, fontScale)}` (`home/road.ts`): the card's picture gives way and its button stays in view.
- **`StagePage`** begins with the stage a player's character stands on (ADR-844) and lays everything else over its floor, like a sheet of paper. `stage` is a `<Hall look={…} level={…}>`
  (`screens/PlayerStage.tsx`), whose children are the words on the floor. On **`StageDesk`** the stage stays in sight while the rows scroll under the line `top`; `bar` may come up from
  below, over the `kept` height at the end of the rows.
- **`Arrival`** begins with a picture that reaches the window's edges and stands beside the page in a wide window. `useSceneRoom(kind)` gives picture and
  frame the same room: `plain`; `card` leaves more of it to the words of an event; `line` keeps the line at the top free; with `steps` the lanterns lead, large
  and lit one after the other, and the picture stands smaller behind them. `folded` makes room for the words: `useTyping()` while the keyboard is open or the
  window is that low, `useKeyboard()` for the keyboard alone. Keep `scene` through all steps of one way: only then a lantern is seen catching light.
  `bare` is for a picture without a ground of its own, such as the horn of the offers: no light lies on the paper under it.
- **`useBring()`** (`components/PageBody.tsx`) brings a part of a scrolling page into view, such as a field that is still empty; `null` goes back to its top. `bring(part, "whole")`
  goes only as far as it takes to see all of the part, and not at all when it can be seen: for a button that belongs to the field over it.
- **The frame does by itself:** the paper, the phone's edges, the open-book look on a tablet, room for the keyboard and the field somebody types in above it, "Practice mode", "No connection",
  "Back online" and the platform's own notices on every tab outside an event. Never draw one of these yourself, and never use `KeyboardAvoidingView`, `SafeAreaView` or `RefreshControl` in a screen. A field to type in
  belongs on a page or in a sheet: `Moment` and `CameraPage` make no room for the keyboard, and `Moment` says nothing about the connection.
- **`Moment`** and **`CameraPage`** keep everything that opens by itself away (polls, notices, level cards). A game or another page that must not be
  disturbed calls `useNothingOver()` (`components/sheet-count.ts`); what opens by itself asks `useCalm()`.
- A moment over a running page: `<Sheet bare visible title={…} onClose={…}><Moment …/></Sheet>`. `backdrop` puts a scene behind it, `onBack` (steady, with
  `useCallback`) says what Android's Back does.

## Sheet

```tsx
<Sheet visible={open} title={name} onClose={close} busy={sending}
  footer={<Button label={t("souk.reserve")} busy={sending} onPress={reserve} />}>…</Sheet>
```

- **Keep it mounted and turn `visible`.** It rises and falls by itself and still shows what it last held while it falls. One that is mounted and unmounted
  vanishes without the fall.
- **A page that opens over it,** such as the scanner or a game, hides it as it is. When the player comes back it stands there without rising again, or is gone when it was closed meanwhile.
- **One sheet per screen.** Change what it holds; never close one to open another: an iPhone cannot open the second while the first is leaving.
- `busy` keeps it open until the server has answered. `closeLabel` gives closing other words ("Not now") on a quiet button; the round one stays.
- `compact`: the content shows the title itself; `lead` then stands at the start of the head, such as what can be spent above something with a price. `page`: the whole height, for long content. `bare`: only the frame, for a `Moment`. `only`: the button in the
  footer is the one way on, as before the phone's own question on an iPhone.
- `crest` puts a picture on its upper edge, for a card that comes by itself: what it is, seen before it is read. No other sheet has one.
- Content that is still on its way shows bones inside the sheet, never an empty sheet.

## Reading

```tsx
const read = useRead(() => fetchForYou(api.session), []);
<Screen title={t("forYou.title")} back="/explore" scroll pull={read}>
  <Loaded read={read}>
    {(events) => (events.length === 0 ? <StateView pose="search" title={t("forYou.none")} /> : <Rows>…</Rows>)}
  </Loaded>
</Screen>
```

- **`useRead(load, reloadOn)`** (`questify/use-read.ts`) reads when the page opens, is looked at again, comes back to the front, gets its connection back, is
  pulled, or when something in `reloadOn` changed. `load` answers `null` when it failed. The last good answer stays while a newer one is on its way or fails.
- **`Loaded`** (`components/Loaded.tsx`) shows bones only the first time, then the data, or `Failed`. `outline` replaces the bones of a list, `rows` says how many,
  `size="section"` is for a part of a page.
- A screen with rules of its own: `const again = useFresh(load)` with a steady `load` (`api/use-fresh.ts`), then `pull={usePull(again)}` and `<Failed onRetry={again} />`.
  What belongs to the whole event reads again with `useReturn(read)`.
- **`Failed`** (`components/StateView.tsx`) says "No connection" when that is the reason, and goes on by itself when it is back. Never write your own failure text for a read.
- **A page of several reads** (`questify/together.ts`): `together([partOf(events, kept), partOf(daily, null)], useSignal() === "lost")` is one pull, one retry and one `missing`, and
  `<MissingCard read={all} />` (`home/MissingCard.tsx`) says that once. What was read stays; `kept` is what the phone shows before the first answer. Without a connection
  `missing` is true at once, not after the reads have run out of time.
- **The profile and what Questify says to everybody** are read once for the whole app, and grow old on a page that stays open. A page outside an event takes `useAppWide()`
  (`home/use-app-wide.ts`) into its `together`. A page of its own asks `usePause()` (`home/use-home-config.ts`) why nothing can be played now, in the team's words, and says so
  where the next move would be; `<PlatformNotices only="pause" />` draws one kind of notice.
- **`<ProfileGate />`** (`questify/ProfileGate.tsx`) stands in for a page about the player until the profile is there: bones (`outline` for the page's own), the way to sign in, or a retry.
- **What can be spent:** `useBalance(eventId)` and `noteBalance(eventId, balance)` (`event/purse.ts`), drawn by `PurseChip` (`event/PurseChip.tsx`). In the event bar
  it leads to the points history; on a sheet and in the history itself it only shows. Note a new balance when the server's answer is there, never before.
  A payment that only the quest list tells of (a scan by the team, an approved photo) has the balance read again by itself (`event/purse-read.ts`).
- **A change** (`POST` and so on): `busy` on its button, `<Problem problem={…} />` under it for the server's own words, a steady `oneAtATime(call)` (`api/one-at-a-time.ts`)
  where a second press must not send twice.

## Nothing here, closed, gone, waiting

```tsx
<StateView pose="search" title={t("shop.empty")} action={{ label: t("nav.quests"), onPress: toQuests }} />
```

A picture (`pose` of the fennec, or `art`), a short title, at most one fact and one action (`second` for another). Every such state has a way on.
`size="section"` inside a page; `alert` for something that went wrong.

## When a quest is finished

```tsx
const { taken, settling, picture, take } = useAward(eventId, quest.type);
take({ questId, quest, answer }); // any answer that paid, whatever the kind of quest
return (
  <>
    <SealPicture {...picture} />
    {taken === null ? <Form busy={settling} /> : <SealStage eventId={eventId} taken={taken} out={out} />}
  </>
);
```

- **`useAward(eventId, type)`** (`seal/use-award.ts`) gives `taken` only when everything on the seal's page is there: its way on (the new list, or after 0.6 s the one
  the phone holds) and its picture, decoded by the hidden `SealPicture`, which every screen with a seal draws from the start. Until then it is `settling`: what is on the
  screen stays and is at work, so nobody ever sees a page without its seal. The forms of a quest are told through `SendingContext`.

- **`SealStage`** (`seal/SealStage.tsx`) is the one ending of every kind of quest: the seal, the coins into the purse, every other win on a row, the way on. It takes the
  place of what is on the screen, never a sheet over a sheet. `taken={null}` is "Scanned! Checking…", or the words of `checking`. It shows only what the server confirmed.
  Sounds, the new balance and place, the list, the level and the achievements follow by themselves: add none of them. A new level is a quiet row here; its own moment
  comes after the seal.
- **`useMyTurn()`** (`seal/turn.ts`) turns true when what stands under a seal has its turn, such as the bars of a vote; anywhere else at once.
- **`out`** is where its buttons lead. On a page over the trail: `useWaysToTrail(eventId, taken !== null)` (`seal/use-ways-to-trail.ts`), which also closes the quest's own page behind it.
- **`QuestWatch`** (`seal/QuestWatch.tsx`) goes around a page a player holds out to the event's team, such as My QR: when a scan has finished the quest, its seal takes the page's place.
- **`BigBeat`** (`seal/BigBeat.tsx`) is the full-screen picture at night after a stage, the event, a hidden stage or the community goal.
- **`WayOn`** (`seal/WayOn.tsx`) is the one way on at the foot of a moment. Where that has a name it carries it: `to={{ art, title }}`, or `{...toQuest(label, quest, language)}`.
- **An answer that did not count** stands directly under its cause, and what was typed stays: `const { refuse, ...refusal } = useRefusal()` (`event/use-refusal.ts`) and
  `<SendButton refusal={refusal} label=… onPress=… />` (`event/SendButton.tsx`), which says why over the button, keeps both in view and turns into a quiet "Try again in
  4 minutes" while the server allows no more tries. `<QuestOutcome answer={…} />` is the reason alone; `toldOf(answer, t, language)` (`event/outcome-text.ts`) its words,
  the server's own first.
- **`useSending()`** (`event/sending.ts`) sends one thing at a time, and the same thing with the same key until the server has said yes, so nothing counts twice.
- **A text or a photo belongs to the phone, not to its page:** `useAnswer(entry, wall)` (`event/use-answer.ts`) keeps both until the server has them, also while the page is closed. What did not get through
  comes as a card of its own that leads back to it.
- **A game whose last try did not pass** is done for the server, not won (`isSpent` in `event/quest-state.ts`): no seal falls for it, only the moment of a stage or the event that it closed.
- **What a phone remembers of an event** for its player, such as the lanterns it has shown lit: `keptPerEvent(key, read)` (`event/kept-per-event.ts`).

## Which part for what

| You need | Part (`components/` unless named) | Notes |
| --- | --- | --- |
| Words | `AppText` | `variant` `display`, `title`, `label`, `body`; `muted`; `own` for what a person or a team wrote at length. Its colour follows what lies under it: never set cream or ink yourself. A text in the other language than the page's runs its own way by itself (`own-way.ts`) and begins on the page's side, in line with what stands around it |
| A surface | `Card` (`Card.tsx`) | `tone` `ivory`, `plain`, `glow` (the one that matters now), `night` (a few shining moments); `onPress` + `label` make it one button; `bare` starts with a picture |
| A part of a page with a title | `Section` (`Card.tsx`) | `action={{ label, onPress }}` is the way to see the rest; `info` puts an `InfoTip` beside the title; `end` is a fact of the part at the end of the title's line, such as "3 / 8" |
| A line of a list | `Row` in `Rows` (`Row.tsx`) | `art` for a thing of the game **or** `icon` for a tool, `title`, `note` (a fact), `facts` (small facts with a picture each, on a line of their own), `end`, `selected`, `chooses` (one of a list to choose from: no arrow), `danger`, `ltr` for a user name; `whole` never cuts what an organizer wrote that stands nowhere else, such as an address; `info` for a setting that needs a rule said first |
| A setting with a switch | `SwitchRow` alone on its surface; several are `Row`s with `end={<RowSwitch …/>}` | `SwitchRow.tsx`; the name is the switch's name for a screen reader; a finger has 48 by 48 for it |
| Two to four views of one thing | `Segmented` | `choices`, `chosen`, `onChoose`, `label`; dark by itself on a night page |
| The halves of a page under it that stay once they were opened | `Halves` (`components/Halves.tsx`) | `shows` (the name of one), `halves`. The one that does not show keeps its place, and nothing in it plays: `useInView()` is false there |
| One of as many as there are: maps, days, shelves | `Choices` | `choices` with `id` and `label`, `chosen`, `onChoose`, `label`. Few short words share the width as a `Segmented`; more, or longer ones, slide, and the chosen one comes into view |
| One out of a longer list, such as an event or a city | `PickSheet` (`components/PickSheet.tsx`) behind the `Row` that shows which one it is | `choices` with `id` and `label`, `chosen`, `onChoose`; `search` for a list longer than a screen, which finds a name in either language when `also` holds the other one |
| A page to read in an event | `BoardPage` with `Notice` (`places/Board.tsx`) | The event's board: papers on dark wood, each held by a brass stud. `Lines` puts a rule between the rows of one paper, `Hung` hangs anything else, `BoardOutline` stands there while it loads |
| A question with its answer | `Question` (`help/Faq.tsx`) | Closed until it is asked; `first` opens it from the start |
| The way to a venue | `venueLink(venue, mapsOf(Platform.OS))` (`event/venue-link.ts`) | The maps of an iPhone, of an Android phone, or a page on the web: a `geo:` link does nothing in a browser |
| Progress | `Meter` | `value`, `goal`, `label` says it in words; `settled` stands at its value from the first moment |
| A short state on a card | `Tag` | `tone` `good`, `hot`, `bad`, `calm`; `raised` on a picture; `lead` puts a small picture of your own before the word |
| A button | `Button` (`Controls.tsx`) | `kind` `primary` (one per screen), `quiet`, `text`, `danger`; `busy` turns the coin; `icon` is a line icon before the words, where the thing itself is a sign, such as the QR code; `after` draws what stands behind the words, such as a price with its coin, which says its currency itself; `muted` with `text` is quiet ink for what a person rarely wants, such as cancelling, and stands last |
| A round tool | `RoundButton` | `icon`, `label`, `selected` for one that stays on; `mirror` turns a sign that has a side around in Arabic, such as a list; `quiet` is only the sign, for a small tool beside words |
| A small control with its word, such as the flag of the goal | `Pill` (`souk/Pill.tsx`) | `icon`, `label`, `selected` for one that stays on, `raised` on a picture. Where the word has no room, a `RoundButton` with the same icon |
| A text field | `Field` (`Controls.tsx`) | `label` is also its name for a screen reader; `info` puts an `InfoTip` beside it |
| Why something waits or rests | `Note` | `art` and one sentence on a quiet card; `alert` when it came just now |
| What went wrong, under its cause | `Alarm`, `Problem` (`Controls.tsx`) | `Problem` takes the server's own words; `Alarm line` is for a few words, in one line |
| Time that runs out | `TimeBar` | `endsAt` by the phone's clock, `of` the whole span, `late` for the last moments. The words beside it say how long |
| Where a quest is, how long it takes | `QuestFacts` (`event/QuestFacts.tsx`) | The one line with place and minutes; a long place gets shorter first. `Fact` is one such fact with a line icon |
| Until when something can be done | `EndsTag` with `useClockFor(endsAt)` (`event/EndsTag.tsx`) | "Until 00:57", «حتى 00:57», counted down in its last hour. One rule for the whole app: the **hourglass** says until when, or that an answer is in review; the **clock** says how long something takes |
| The time that is left, by itself | `leftText(ms, language)` (`event/countdown.ts`) | "3 hours", «ساعتان». Inside a sentence it is `spanText` («ساعتين») |
| Who pays for it | `PresentedBy` (`event/PresentedBy.tsx`) | The sponsor's logo and name (FR-1303); `small` for a narrow place. `SponsorSign` is the logo as large as it gets, framed in the colour of its tier |
| Words in a drawn scene | `TextRoom most` | How many times its size a text may grow there. Give larger words another way, as the trail does with its list |
| One or several of a few answers | `ChoiceList` (`event/ChoiceList.tsx`) | `several`; `marks` shows right and wrong, and nothing can be pressed any more |
| A text of several lines | `LongField` (`event/LongField.tsx`) | `max` with its counter |
| The clipboard | `copyText(text)` (`platform/copy.ts`) | False when the phone or the browser refused |
| The phone's own share menu | `openShareSheet(text)` (`platform/share.ts`) | Says how it ended; `canShare()` first, for a browser without one |
| A rule a person truly needs | `InfoTip` | Everything else that explains is cut (ADR-370) |
| Points, currency | `Amount`, `CurrencyIcon` | The event's own coin and word. In Arabic the word comes first |
| An amount in words, for a sentence or a screen reader | `amountText(t, terms, language, amount)` (`event/amount.ts`) | "40 points", «نقاط: 40» (R26). On the screen the coin and the number say it alone |
| An event before one is in it | `EventRow` (`home/EventRow.tsx`), `GateWindow` (`home/GateWindow.tsx`) | A line of a list with its picture in a small gate; its picture seen through the large one. `phase` (`home/now.ts`) dims what has not begun and pales what is over |
| When and where an event is | `startFact` (`home/now-facts.ts`) in `FactTag` (`home/NowCard.tsx`), `daysText` (`event/when.ts`), `whereText` (`event/where.ts`) | `whereText` names the city once, also when the place names it |
| When something was: a receipt, a used ticket | `dateText(instant, zone, language)` (`event/when.ts`) | "24 Dec · 13:28", in the event's own time. A line may break before the time and nowhere else |
| The way to a place of the event | `openWay(way, eventId, id)` (`event/ways.ts`) | `id` is the quest or the prize that stands open there. From a page that lies over the tabs it is `leaveFor`, and that page is gone |
| The prize a player saves for | `GoalCard` (`event/GoalCard.tsx`) | `goal`, `zone`, `onPress`; `art` where the page knows the prize's kind and shelf (`drawingOf`, `souk/pictured.ts`); `facts` (its price, how many are left, what stands in the way) and `sponsor` where the prize stands nowhere else on the page; `shut` takes the button away where the page knows that it cannot be reserved now; `inside` puts its title on the card, with the flag, where every line of the page counts |
| What is still to earn for a prize | `ToGo` (`event/ToGo.tsx`) | `price`, `missing`: the exact number in brass, and the track under it, which says nothing of its own; `slim` in a list; the price or another thing before the number as its child |
| A ticket for something that waits at a desk | `Ticket` with `TicketFace` (`souk/`) | Green while it waits; cream, torn and sealed once it was used. `kept` draws the piece the player keeps, the children are the small one the desk takes. `tear` is `whole`, `tears` or `torn`, and only the server's word tears it. `sealed` on the face keeps its words clear of the seal beside them |
| A camera inside a page | `CameraBox` (`Camera.tsx`) | `height`, `onRead`, `on={false}` while a code is checked. It asks, explains a refusal, has the light, keeps the phone awake |
| A picture | `Art` (`art/Art.tsx`) | `name`, `size`, `dim`. Always decorative: the words beside it name it |
| A phone of 320 px, or one with everything drawn larger | `useSmallPhone()` (`components/small-phone.ts`) | True under 360 px: pictures are smaller there, and what another page says as well is left to that page |
| A picture the organizer sent | `OrganizerImage` (`event/OrganizerImage.tsx`) | `eventId`, `imageId`, `label`, a `style` with its size, and as `fallback` the drawn picture. Bones first, then it fades in |
| The fennec | `Guide` (`art/Guide.tsx`) | `pose`, `size`; it blinks and waves by itself. `lively={false}` where something else is already alive |
| A player's face | `Avatar` | `name`, `username`, `size`, `equipment`: the character in its frame. Room for one picture only: `faceOf(name, equipment)` (`avatar-look.ts`) in `Art` |
| A player on the stage | `CharacterStage` (`screens/CharacterStage.tsx`), with round corners and words on its floor `StageCard` | `room={stageRoom("hall", width)}` or `"close"` (`screens/stage-room.ts`) measures all of it on the painting: what you add stands at `at(room.…)`, in Arabic at `mirrored(room, …)`. `look={null}` while nobody stands there. Decorative: the words around it say the same |
| A thing on the player's own character, to look at it | `TryOn` (`questify/TryOn.tsx`) | Its name stands under it, after `lead`. What they would look like: `showing(worn, items)`, and `before(look, items)` for the moment before it comes (`questify/dress.ts`) |
| To put it on | `WearButton` (`questify/WearButton.tsx`) | `items`; once they are worn it says so |
| To save a change of the player's profile | `useSaveProfile()` (`questify/use-save-profile.ts`) | `save(change)`, then `busy`, `problem`, `saved`. The profile itself says what is saved, also when the answer got lost; while nobody can say (`unsure`) nothing is taken back. Whoever has left the page hears of a failure where they are, unless they have asked for something newer since; another player who has signed in by then hears nothing. `known()` of `usePlayer()` is the profile right now, for whoever has waited for an answer |
| To ask before unsaved changes are lost | `useUnsaved(changed)` (`screens/use-unsaved.ts`) | One question for the button, Android's Back and a swipe |
| A player's level | `LevelBadge` (`questify/LevelBadge.tsx`) | `level`; `size` is its width, never under 30. Beside a name or on the lower end corner of a face |
| How far it is to a level | `levelProgress(level, goal)` (`questify/level.ts`) for a `Meter` | To the next one without `goal`. Never count it yourself: the bars of one way are equally long on every page |
| What waits at the next level | `NextGift` (`questify/NextGift.tsx`) | The locked thing with the number of its level; the same on every page |
| An achievement | `AchievementBadge` (`questify/AchievementBadge.tsx`) | `tier` puts its medal on the corner; `tier={null}` is a silhouette with a padlock. `letter` stands in for a badge the app does not know. `news` strikes a new medal over the old one (`questify/use-new-medals.ts`) |
| A frame, a character, a title | `ItemPreview` (`questify/ItemPreview.tsx`) | On the player's own face, a title on its plate; `locked` fades it under a padlock |
| A title alone | `NamePlate` (`questify/NamePlate.tsx`) | `waits` is dull, for one that is not reached yet; `small` leaves the screws out; `lines` |
| An event in the passport | `StampCard` (`questify/PassportSection.tsx`) in a `Book` | The event's own logo in the ring (FR-709), without one its cover as a print in the stamp's ink: `StampRing`, `StampMark` (`questify/StampRing.tsx`) |
| The way back to one's own place on a long road | `BackPill` (`components/BackPill.tsx`) | `way` is null while that place can be seen. It floats over the page's lower end, or stands `docked` in a box of the header |
| To report something | `ReportButton`, or `ReportSheet` for a button of your own (`questify/`) | `subject` says what. `PlayerMenu` (`screens/PlayerMenu.tsx`) is one button in a header for reporting and blocking a player |
| Dark ground of your own | `<OnTone tone="night">` (`Tone.tsx`) | Words, rows, text buttons and strips inside turn light; a light card on it says `tone="paper"` |
| What an operator's scan came to | `ResultCover` (`operator/ResultCover.tsx`) | `result={{ look, word, player, lines }}` over the whole screen until the next scan or a tap; a new `key` for every answer. Its colours are `EXPEDITION.result`: counted, before, refused |

**What a screen reader and a voice call it.** Something that can be pressed is called by the words on it, in the order they stand, and needs no `label` of its own. A number says its
unit itself (`accessibilityLabel={amountText(…)}` on the number), a picture beside its own name is `aria-hidden`. A `label` that says the words in another order, or leaves one out,
fails the browser check: somebody who steers by voice says what they see (WCAG 2.5.3). The check reads neighbouring words without a space between them, so a button that shows more than
one text never passes with a `label`. Leave it out; a picture in it that says something is an `accessibilityRole="image"` with a label of its own, and a `Meter` with `label=""` stands in
a `<View aria-hidden>`. What hangs over a button, such as a small number, is drawn inside it: beside it, its words lie on the button.

## Pictures

One picture has one meaning. A screen never loads a file: it asks `art/meaning.ts` and draws the answer with `Art`. Only scenery that belongs to one part (the town, a lamp post, the
pieces of a game) is named there by hand.

```tsx
<Art name={questArt(pictureKind(quest)).icon} size={48} />
<Art name={IDEA_ART.streak} size={24} />
```

| About | Ask |
| --- | --- |
| A quest | `questArt(pictureKind(quest))`: `icon` on rows, pins and buttons, `scene` on its page, `seal` when it is done. `pictureKind` is its type, and `photo` for one that takes only a photo |
| An idea that is the same everywhere | `IDEA_ART`: `agenda`, `announcement`, `dailyChallenge`, `dailyWord`, `device`, `done`, `doublePoints`, `help`, `hidden`, `invitation`, `light`, `locked`, `notice`, `open`, `photo`, `questify`, `ranking`, `rankPrize`, `season`, `shut`, `staff`, `streak`, `streakShield`, `time`, `xp` |
| An event without a picture of its own | `coverArt(event)`: the place its name speaks of, in either language (harbour, camp, garden, campus, hall, market), the same one in the app and on the web; a name that speaks of none gets one that suits any event. More words: `packages/shared/src/design/covers.ts`. `printArt(event)` is that picture as a print: only its shape, so give it a `tintColor` |
| A prize, a place, a tier, a coin | `rewardArt(reward)`, `rankArt(place)` (null after the third), `MEDAL_ART[tier]`, `CURRENCY_ART[icon]` |
| A player | `characterArt(key)` and `frameArt(key)` (both null for one the app does not know: show what you would without it), `crestArt(level)`, `badgeArt(visualKey)` |
| A notice, a request for help | `noticeArt(kind)`, `HELP_ART[kind]` |
| A session, a service on the map, a tab | `SESSION_ART`, `AMENITY_ART`, `TAB_ART` |

A new picture goes into `art/registry.ts`, a new meaning into `art/meaning.ts` and its `FAMILIES`; `meaning.test.ts` fails when two ideas share a picture. `art-use.test.ts` lists
the files that still load a picture themselves: when you rebuild one, lower its number or take its line out.

## Motion

Every duration is in `beat`, every curve in `ease` (`motion/timing.ts`); `beat.story` is how long a card of a story stays before the next one. Motion shows what the server has confirmed, and nothing waits for it: with Reduce Motion each part
below stands at its end at once. Your own animation asks `useReduceMotion() === false` (`motion/settings.ts`) and uses `nativeDriver`.
What moves on by itself also asks `useScreenReader() === false`; what helps a listener asks `=== true`. A browser never tells, so there it stays `undefined`.

| You need | Part (`motion/`) | Watch out |
| --- | --- | --- |
| Something arrives | `Enter index` | Never inside a `FlatList`: rows would arrive again while scrolling |
| Something has its turn later in a moment | `Enter when from` | `when` holds it back with its place kept free; `from` below 1 lets it grow into its size |
| A tap shows the end at once | `EndsOnTap` around a celebration | Everything inside stands still through `StillContext`; the tap still does what it was meant for. In a sheet it `hugs` what it holds |
| Something was given something, such as the purse | `Nudge cue` | Once for each time `cue` turns true |
| Several parts that take their places together | `allLand(run, parts)` (`motion/all-land.ts`) | A part that is replaced on its way stops the whole group in React Native: this puts all of them in their place |
| The next step of a moment that plays by itself | `useAfter(start, ms)` | At once with Reduce Motion and after a tap |
| A moment plays on the page itself | `useMoment(plays)` (`components/sheet-count.ts`) | What comes by itself, such as a notice or a poll, waits for it and for every sheet: it asks `useCalm()` (ADR-877) |
| A page has something to show once its sheet goes | `useCovered()` (`components/sheet-count.ts`) | False as soon as the sheet begins to fall, so the first look at the page has it already, as the trail with a quest just finished |
| Something new that must be seen to happen, such as a new medal | `useInView()` (`components/sheet-count.ts`) | True while the page is the one that is looked at, no sheet stays over it and its half (`Halves`) shows. Remember it as seen only then |
| News that comes by itself | `useAloud(words)` (`souk/aloud.ts`) | Read aloud on both phones, once for each text; `null` says nothing. In a browser the `alert` does it |
| A page changed what it holds | `lookAt(view)` (`platform/look-at.ts`) | A screen reader goes there and reads its label. Not on every update |
| A page goes on by itself | `useByHand()` (`onboarding/use-by-hand.ts`) | True with Reduce Motion and while a screen reader runs: a button goes on instead |
| A part comes and goes inside a page | `Fold open` | Keep giving it what it last showed |
| One thing takes the place of another | `Swap value` | The old one shrinks away, the new one settles; `children` draws whichever is there |
| Rows change places | `Settle index height` | The `key` is the row's own, never with the rank in it |
| A seal lands | `Stamp size ring onLand` | It plays the win sound and the buzz itself: add neither (`quiet` leaves both out, for a picture where nothing was won; `held` is there from the first frame, on a page that is about nothing else). `onLand` never comes when it leaves the screen before it lands |
| Points fly to the purse | `useFlight(art)` | `field` on the box that holds both places, `from`, `to`, and `layer` last in the same box |
| A number changes | `CountingNumber` (`components/motion.tsx`) | A new event is a new `key` |
| The one thing that is alive | `Breathe`, `Halo`, `useSwing` | One per screen. `Guide` already breathes, and so does a character on the stage (`lively={false}`). Without a `size` the `Halo` follows its box |
| A big win | `Confetti cue` | A rank prize, the goal, the end of an event. Nothing smaller |
| A painted place is alive at night | `RisingSparks` | `night` from 0 to 1; mount it only where things move |
| A page looks at another part of a painted place | `usePan(part, place)` (`home/use-pan.ts`) | The painting goes there; a window that changes its size moves nothing |
| Bones | `Loading` around `Bone`, `ListSkeleton` | As the real content will stand |
| A thing with its own rise and fall | `usePresence(open)` | `drawn` says how long to draw it. In a window that another page can cover, pass `seen: false` while it is covered: a motion that is cut off never says that it ended |

## Left and right

Anything that mirrors in Arabic is written with `start` and `end` (`marginStart`, `paddingEnd`, `borderStartWidth`, …). Anything drawn that must not mirror (a scene, a board,
a map, a code) sits in `<Directed direction="ltr">` (`i18n/Directed.tsx`); inside it, and only there, plain `left` and `right` are the real sides, on a phone and in the
browser. The box itself is placed with `start` and `end`; words inside get their direction back with `<Directed direction={rtl ? "rtl" : "ltr"}>`. Never write `direction` in a
style. `i18n/sides.test.ts` holds this.

## Testing a screen

`testing/draw.ts` draws real parts to HTML in both languages, as a browser or as a phone (`draw(node, { language: "ar", phone: true })`); `testing/screen.ts` with `testing/run-hook.ts`
runs a hook on a screen that is covered, shown, left and come back to; `testing/own-player.ts` is a signed-in player with a server that keeps what they save, loses its answer or never
hears of it; `testing/outside.ts` is the app outside an event: what the server says at each address, who holds the phone, and what was asked. Import them before the parts.
`components/pages.test.ts`, `questify/use-read.test.ts` and `home/use-home.test.ts` are examples.

## What only a phone does

A browser draws these right, so no check there finds them. `turning-point.test.ts` and `phone-traps.test.ts` hold the line.

- A `transformOrigin` comes from `turningPoint(x, y)`, never from text: a phone reads "205.7px" as 7.
- A box that stays half transparent and has pictures over each other in it gets `needsOffscreenAlphaCompositing`. Without it
  Android gives every layer the opacity by itself, and the picture comes out darker, with lines where layers meet.
- `scrollEventThrottle` is 16 at most. Above that Android may drop the last step of a scroll, and what follows it, such as
  the line at the top, stays wrong until the next touch.
- With larger letters `AppText` sets the size of letters and lines itself (`larger-words.ts`), because Android 14 lets a line
  grow less than its letters and cuts the feet of ح and ج. A plain `Text` does not have that.
- An Arabic text with `numberOfLines` gets a joiner behind every letter that holds on to the next one (`joined-letters.ts`, by
  `AppText`). Android cuts between two letters and counts with their joined shapes; without the joiner the last one stands
  alone, is wider, and pushes the "…" out of sight.
- A sheet of the whole height sets the colour of the clock and the battery for itself (`Signs` in `Sheet.tsx`).

## Not on a screen

A `Modal`, a `ScrollView` or a failure text of its own where a frame does it, `require` of a picture outside `art/registry.ts` (`art/art-use.test.ts` holds this), a colour or a duration written as a number.
`header` on `Screen`, `BackButton`, `Sign`, `Ribbon`, `Panel`, `ExpeditionArt` and `EventPill` are gone, with the pictures behind them.
