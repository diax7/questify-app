# The web's shared parts

One set of parts for the organizer dashboard, the console and the public pages (`apps/web`). Read this page instead of their code.
Look and motion: `LANTERN_TRAIL.md`. If a part misses something, extend it with the smallest change and commit that at once; never
build a second one beside it.

## How a page is put together

```tsx
<PageHeader title={t("quests.title")}
  primary={<Button variant="primary" onClick={drawer.add}>{t("quests.addQuest")}</Button>}
  menu={<RowMenu language={language} items={[{ label: t("codes.link"), icon: "scan", href: codes }]} />} />
<ListToolbar language={language} list={list} total={quests.length} filters={filters} />
<List label={t("quests.title")}>{shown.map((quest) => <ListRow key={quest.id} … />)}</List>
{drawer.editing === null ? null : <Drawer language={language} title={quest.title} close={drawer.close}>…</Drawer>}
```

One green button per page, in the header; a drawer has its own. New components go into `components/{event,console,public,organizer}/`.

## What the frame does for you

The layouts draw the top bar, menu, search, tabs, strips and live bar. A page draws its header and what is under it, and nothing twice.

- **One order at the top of a page**: the title with the page's button and menu on its line, the facts, the tabs; never tabs over a title. The tabs of
  sister pages come by themselves: the frame hands them in (`PageTabsScope`), `PageHeader` draws them last, and `PageSkeleton` shows them while a page is on
  its way. A page's own `Tabs` stand right after its `PageHeader`, in the same `Stack`, and end the head in the same way. On a phone up to four share
  the row, two with names somebody typed (in a `<bdi>`) have half of it each, and in a longer row the open one stands in the middle.
- **The same places in both languages**: a line of text is as high in English as in Arabic. `--leading-tight` (names, headings, chips) and `--leading-body`
  are one number for both, a large title has `--leading-title` with `--room-title` over and under it, and the lines of a row are 2rem and 1.5rem. So no
  `line-height` for `:lang(ar)`, and none of your own that only one alphabet has room in.
- **A page's place** is one row in `lib/dashboard-nav.ts` (an event) or `lib/console-nav.ts` (the console); its link, its tab and the search all
  come from it. A page without a row fails a test. `group` + `icon` make a link; `parent` makes a tab beside another page; `away: "search"` leaves
  the tab out (a page about one thing, a tool). `view: "excluded"` is the same page at `?view=excluded`: read `searchParams.view` and draw another header.
- **Which event, and how it stands**, is said once, by the frame: over the menu on a wide window, in the top bar on a narrow one. Only Overview has a
  chip beside its title too, and only while the event is not open: leave `state` out there. "Not activated yet" leads to the activation card, so that card's heading keeps
  `id="activation-title"`. A page about one thing that has a state of its own passes its own `Badge`. An event in a list, on a card or in a menu has
  `EventChip` (`components/event/`): it says "Suspended" before anything its dates say.
- **The top bar stays** over everything that opens on a phone inside an event: `Drawer`, `PhoneSheet`, `ConfirmDialog` and `MenuPanel` start under it by
  themselves (`--clear-top`).
- **`back`** only on a page about one thing that has no place in the menu or the tabs (one submission, one ticket).
- **Numbers** in the menu and on tabs read again by themselves right after any change made through `requestJson` or `postJson`: never call `fetch`
  for a change. The same numbers in a page: `useWaits()` (`components/organizer/EventScope.tsx`), `useConsoleWaits()` (`components/console/ConsoleScope.tsx`).
- **The event around you**: `useEventInfo()` gives its name, state, times, the person's role and `gates`; `eventApi(info)` and `eventPages(info)` its two
  addresses. When a newer read fails, what was read last stays, so an open form never gives way to it. The console's first page takes all it shows from
  `useOverview()`.
- **Drawing the page again by the server**: `useRefresh()` (`lib/use-refresh.ts`), never `router.refresh()`; a test says so. It asks first whether the server answers.
  While it does not, the page stays with all that is typed on it, and the question is asked again. `useReadAgain(unread)` does it for a part that could not be read.
- **What opens is never older than the last change**: a drawer that is opened while its page still reads what a change made waits that moment
  (`useDrawerAddress`, `useOpening`), and says "Couldn't load" when the answer does not come. The reads take part by themselves: `useEventRead`, `usePages`, `useConsoleRead`.
  A read made by hand does with `useBehind()` (`lib/`).
- **A sign-in that has ended**: do nothing but end your busy state. The shell says it over the page, keeps unsaved edits, and leads back to the same
  address. Never jump to `/sign-in` yourself, and never show "signed out" as an error of yours.
- **No connection**: the shell shows a strip; `Failed` says it in the place that could not load.
- **Nothing can be changed** (a suspended event or organizer, documents to accept, support that only looks): the shell says why, once. `Switch`, `SaveBar`,
  `FormDrawer` and a header's `primary` shut or go by themselves; `primaryReads` keeps a main action that changes nothing (it prints, copies or leads on).
  A `Button`, `ButtonLink` or `IconButton` that changes something, or opens the form that does, says `changes` and goes too. In a `RowMenu` every `select`
  goes unless it `reads`, and every link stays unless it `changes`. Anything else stands in `<Changes>` or asks `useReadOnly()` (`ui/ReadOnly.tsx`). One
  event's card among others stands in `ReadOnlyPart`. The shell asks again when another page is opened or the tab is shown.
- **Page change**: the browser's title and the focus follow the page's `h1` by themselves. The same when a page takes away the button somebody stands on: inside an
  event and the console its title has the focus then, in a drawer or a question its heading. A page outside those calls `useKeptFocus()` (`lib/`).

```tsx
export default async function PrizesPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId); // the console: consolePage(lang)
  return page.kind === "member" ? <PrizeList language={page.language} … /> : null;
}
```

## A page that reads again by itself

```tsx
const { state, reload } = useConsoleRead(HEALTH_API, readHealth, 30_000); // the console; read() answers undefined for another shape
if (state.kind === "loading") return <Skeleton label={t("common.loading")} shape="figures" />;
if (state.kind === "failed") return <Failed language={language} retry={() => void reload()} />;
return <>{state.late ? <Late language={language} time={clockIn(state.at, SAUDI_ZONE)} retry={() => void reload()} /> : null}…</>;
```

Elsewhere `startBeat(tick, everyMs)` (`lib/beat.ts`): never in a hidden tab, and at once when the tab or the network is back. Send `FROM_A_TIMER` with every read
nobody pressed for, so a forgotten tab still signs out: `requestJson("GET", path, undefined, FROM_A_TIMER)`. To read after a change elsewhere on the page:
`afterChanges("/v1/…", read)`. A moment is told with `clockOf(iso, language)` in the console (Saudi time, and it says so), with `formatEventTime` in an event.

## A public page

```tsx
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, { path: "/help", title: "faq.title", says: "visit.meta.questions" });
// …
<AppShell area="public" language={lang} path="/help" narrow><PageHeader title={t("faq.title")} />…</AppShell>
```

- **The frame**: `area="public"` gives the mark, the other language and the footer with help, contact and the papers. The globe is on every page: leave
  `path` out where the address is not known (a page that is not there) or holds a secret (a private link, below). `narrow` is for one small form,
  `entrance` puts the gate beside a card, and `organizers` adds the "Organizers" menu, for the first page only. From 1024 px on the bar begins and ends
  where the page under it does (`--content-max`).
- **The name of a page**: every page that opens without a sign-in exports `generateMetadata`: `openPage` for a page anyone may find, `closedPage` for a
  private link or a device. `title` is the key of the page's own `h1`, so the tab keeps its name after loading; a longer heading passes `tab` to `PageHeader`.
- **Search engines**: a new folder in `app/[lang]` gets its line in `lib/search-engines.ts`, open or closed; a test fails until it has one.
- **Dead ends**: `notFound()` answers 404 with the lost fennec. A crash is caught by the nearest `error.tsx` and shows `CrashedPage`; inside an event, a
  workspace and the console the menu stays. `Failed` takes a `second` way out. `askedLanguage()` (`lib/session.ts`) is for a page that is given no params.
- **A private link** (`components/public/`): `linkTrouble(status)` (`lib/`) tells what an answer that did not open the link means. `DeadInvitation` is an
  invitation that is used, over or incomplete: its title says which, and it has one way on (support, unless the page knows a better one). `DeadLink` is
  any other link that is no good any more, `LinkWaits` one that was asked for too often, `Failed` no answer. The lost map is for a page that is not there,
  never for a link. `WaitButton` is any button that counts the server's wait down on itself: `wait={waitIn(body)}` (`lib/retry-after.ts`).
- **A private link when its page is opened again** (Back, the other language): `useFragmentLink` takes the token out of the address and finds it again in
  the memory of the open window (`lib/link-memory.ts`), never in an address or a request. A form that uses its link up says so with
  `keepEnding(token, state)` and begins with `endingOf(token)`, so the page opened again shows how it ended.
- **The public list of events**: `forEveryone(() => fetchPublicEvents({ apiOrigin }, 12), 60_000)` (`lib/public-events.ts`) at the top of the module, so a crowd
  is one read.

## How a public page stays light

A guest's phone fetches 170 KB of script, not the dashboard. What keeps it so:

- **Texts**: a public page brings the texts that public pages name, in its own language, inside its document. The list is `lib/public-text-keys.ts`; a test finds
  the keys in the imports of the pages, and when a new text makes it fail, one command writes the list again: `pnpm exec vitest run
  apps/web/src/lib/public-texts.test.ts -u`. A text that did not come is named in the browser's log and shows nothing, never its key. The pages of a team
  have the whole table (`AllTexts`, in the layouts of `organizers`, `account` and `console`).
- **No text is read while a file loads** (`const LABEL = t("…")` at the top of a module): the table may not be there yet. Read it inside the component or a function.
- **The first page of a guest** is `app/[lang]/welcome`: the proxy puts it at `/ar` and `/en` for a browser with no session, so the dashboard's home stays out of it.
- **The shared package** has no file that does something only by being imported (`"sideEffects": false`), so a page takes the parts it names. A public page reads a small
  answer of the API by hand (`lib/is-text.ts`), because the schema library is 60 KB.
- **Pictures**: site art that stands beside words is `smallArt("…")` (`lib/site-pictures.ts`, 144 px; `scripts/site-pictures.mjs` makes them). An uploaded picture
  shown at 200 px or less is asked for as `publicPicturePath(code, which, "small")`.
- **Letters**: the four files in `src/fonts` hold what the pages use: Arabic with پ چ ڤ گ, Latin with its accents, and the weights of the styles. A new weight or
  another alphabet needs its file made again from the full face (fonttools: `subset`, then the weight range of `[lang]/layout.tsx`).
- **The player app at `/play`** has no staff pages in the browser (`STAFF_PAGE` in `apps/app/metro.config.js`), and `scripts/build-play.mjs` packs its scripts with Brotli.

## Which part for what

| You need | Part (`src/ui/` unless named) | Notes |
| --- | --- | --- |
| The top of a page | `PageHeader` | `title`, `state` (see above), `primary` (one button; on a phone it stays at the bottom edge), `menu`, `back`, `info`, `meta`. `compact` is for a live event's Overview and Control room: on a phone the button stands in the head and the picture is 56 px, so nothing covers the list. `search` is one search over all the page holds, its own tabs included (Catalog). `beside` is what has to be in sight but is no action: a choice, a count, links of the start page. A second action goes into `menu` |
| Search, filters, one more action over a list | `ListToolbar` + `useListFilter()` | Search from 8 rows on; the filter lives in the address (`?show=&q=`). Lists of people: `useListFilter({ personal: true })`, so no name reaches the address. On a phone more than three filters are one choice ("Waiting 9 ▾") by themselves; `oneChoice` makes it one however few they are, for filters named by the organizer. `jump` is one button before them that leads to a part of a long list ("Categories 4") |
| A list | `List` + `ListRow` | Picture (`art`, `icon` or `picture`), name, `state`, `facts`, **one** `action`, `menu`. The name opens the row's `href`. `ordered` for a ranking. `menuRoom` on the rows of a list without menus that stands over one with them: all its switches share their line. `figure` is the one short thing that is compared down the list (how long somebody waits, how many points): it has a column of its own and ends the name's line on a phone. `long` on the `List` is for names that are sentences: on a phone only the menu stands beside a name, and the figure ends the line under it. `quote` is what somebody wrote. Where a button's words are longer in one language the page sets `--action-room`, where names carry chips `--facts-room`, so both languages share their columns |
| The other actions of a row or a page | `RowMenu` | `{ label, icon, select }` or `{ label, icon, href }`. `danger: true` puts it last, after a line, red. Leave out what is not allowed: `canEdit && {…}`. `sign` stands in place of the icon where the thing has a picture of its own; `id` tells two lines of the same words apart |
| Editing one item, adding one | `Drawer` + `useDrawerAddress()` (`ui/address.tsx`) | `?edit={id}`, `?new=1`: a link opens it, Back closes it. `beside` holds the live phone and makes it wide. `picture` stands before the title when the drawer is about what a person sent: their `Avatar`, 44. More than one kind of thing opens over the page: `useOpening(names)`; a view or a day in the address: `useAddress(names)` |
| A rule a person truly needs | `infoTip(t, "key")` (`info.tsx`) as `info` of the title, part, field or switch it belongs to | It is named after that title, gives a finger 44 px and never stands alone on a line. By hand: `InfoTip`, and `Titled` around a heading of your own |
| Something beside the page that a phone has no room for | `PhoneSheet` | Same inputs as `Drawer` |
| The player app beside a form, as it will look | `usePhoneSource()` + `usePhone()` + `PhoneFrame` (`components/phone/`) | The real app, with what is on the page, saved or not. Example below; never a second phone. `usePhoneBeside(language, phone)` gives a drawer its three places: `beside`, `second` (the button where there is no room) and `sheet` |
| Saving a form | `SaveBar` | One per page or drawer. It guards unsaved edits by itself, links and Back included; do not add a `DraftGuard`. `outcome` says over the button what becomes what and for whom, where that is not plain to see: a change in the console reaches every phone |
| Saying it worked, or did not | `useToast()` (`Toast.tsx`) | `saved(undo?)`, `say(text, undo?)`, `failed(reason?)`. No message above a form. What went wrong stays in the layer it was said in, so it never lies on the buttons of a question that opens later; `again()` takes it away when the same thing is tried once more. `pressed()` at a press that can be taken back: the older Undo goes, and the answer says later whether it still was the last |
| Showing which field is wrong | `Field error={…}` + `focusFirst(form)` | The text stands under the field; `focusFirst` brings the first one into sight. `focusFirst(form, nowhere)`: `nowhere` hears that no field on the form is marked, so what is wrong has to be said another way. In a drawer the form's hook does both with `show(sheet)`, once the errors are drawn |
| Asking before something | `useConfirmation(language)` (`components/`) | `tone: "danger"` for what takes something away (`lib/harmful-questions.test.ts`). `ConfirmDialog` takes `children` for facts and `noteLabel` for a reason |
| Nothing here yet, closed, gone, not included | `StateView` | Picture, short title, one action. `size="page"` when it is the whole page; there `tab` is the page's own name for the browser's tab when the title says something else. `said` (`"alert"`, `"status"`) has a title that is news read out at once |
| The fennec anywhere else | `Guide` | `pose`, and `side` or a class with a width. It blinks and waves by itself; `StateView` uses it too. Never `<img src="/art/guide-…">` |
| A picture from `WEB_ART` beside words that say it all | `ArtImage` | Leaves its place empty when it cannot be loaded, never a broken frame. `onArrived(image)` says when it is there, for what may only be shown with its picture |
| Nothing matches the search | `NoMatch` (`ListToolbar.tsx`) | Brings its Clear button |
| Could not load | `Failed` | In the place of the list; header and tabs stay. Knows "No connection" by itself |
| The server could not read what a page needs | `FailedPage` | For the whole page. The server is asked again on a press, and by itself for five minutes |
| Loading | `Skeleton`, `PageSkeleton` | `shape`: `list`, `form` or `figures`. Appears after 150 ms |
| A file | `FileButton` inside a `Field` | Our words instead of the browser's |
| A day and a time | `DateTimeInput` inside a `Field` | "Fri, 25 Dec 2026 · 23:30" over the browser's own field and picker, which writes dates by the browser's settings. Takes what `Input type="datetime-local"` took, and `language`; `day` for a day alone, `empty` for other words than "Choose". The year 26 stays in sight as it was typed: your form refuses it with `isTime` (`lib/wall-clock.ts`). The zone stands once, in the group's title |
| A QR code | `QrImage` | |
| A player's picture | `Avatar` | What they wear, as in the app: `name`, `username`, `frame`, `photo`. `size` in pixels or as a length, `free` without the round. Decorative; the row names the player |
| Numbers as a line or as bars | `LineChart`, `BarRows`, `Tile` in a `PanelGrid` (`Charts.tsx`) | The line can be read point by point with a pointer or the arrow keys, and `summary` says it in words. `marks` names hours or days, the highest point and an end that still grows. A few numbers in one card: `NumberStrip` (`components/run/`) |
| A photo somebody sent | `RemotePhoto` | Its signed link runs out: `expired` is what stands there then. `square={44}` as the picture of a row |
| A line that must stay one line | `ShortLine` (`Text.tsx`) | Keeps the dots of a last «ي» |
| Facts in a line | `Facts` (`ListRow.tsx`) | "Quiz · 30 points · 96 done". Each fact keeps its own direction; empty ones are left out |
| An answer that should be newer by now | `Late` | Over the last answer, with its time and Try again |
| A link inside a text or a row of your own | `AppLink` | The next page comes in place, without a new load. Leading out of the app or into the player app it is a plain link by itself |
| A small menu on another button | `useMenu()` + `MenuPanel` (`Menu.tsx`) | `RowMenu` is this one with "More"; the account menu and the event switcher are built from it |
| A sign that something needs another look | `LookAgain` (`Icon.tsx`) | The amber triangle, dark enough for paper. `--color-highlight` and `--brass` are for surfaces and for night ground: as a sign or a word on paper nobody sees them |
| A number on a tab or a link | `Waiting` (`PageTabs.tsx`) | `count` and what it says to a screen reader. Nothing at zero |

## The pages of an event

These parts (`components/organizer/`, unless named) know the event around them: its zone, its words, its address in the API (`eventApi(info)`, below `api`).

| You need | Part | Notes |
| --- | --- | --- |
| To read something of the event | `useEventRead(path, read, api, everyMs?)` + `Awaited` | Read again by itself after any change made in the event. `Awaited` draws the shape, the failure or how old the answer is, then what stands in it. `allOf(…)` makes one of several reads |
| A list that comes in pages | `usePages` (`lib/use-pages.ts`) + `EventList` | The same, with `empty` and "Show more", which gives the focus to the first new row |
| To change something | `useChange(language, api)` | `change({ method, path, payload }, says?, undo?)`: it carries the request key and says "Saved" or why it was refused. `send` leaves saying it to you |
| A switch that is saved at once | `useFlip` | Goes back when it is refused; its message has Undo |
| A drawer that is one form | `FormDrawer` | Its button stays at the bottom edge and is never grey for what is missing; leaving asks first when something was typed. `outcome` as in `SaveBar` |
| A text in both languages | `TwoLanguages` | Side by side where there is room, the page's own first. One of the two is enough (ADR-898): the empty field shows the other's words and a quiet mark. With neither written, `error` becomes one sentence under the pair; `errors` stand under one of the two. Where a text may be missing, `own` is what players see then and stands in both empty fields. `pairLabels(t, name)` names the two. A list of short texts (answers, stamps) is made of `PairRow`s: the same pair without labels, its mark in the empty field. In the console `InBoth` holds the pair as one value; its `needsBoth` is for the texts Questify itself keeps in both. A form opens with `asWritten(…)`, a preview shows `filledIn(…)`, and a request is read with `eitherLanguage(…)` (`packages/shared/src/text/one-language.ts`) |
| A form as it is typed | `useTyped(first, wrongIn)` | `typed`, `set`, `dirty`; `shows(field)` and `refusal(field)` under the field, `leave(field)`, `send()`, `refuse(field, says)`. It holds `useChecked` |
| A form outside the workspace (sign-in, sign-up, a password, an invite) | `useFaults(check)` + `lib/entrance-faults.ts` | `noValidate` on the form, `onInput={typed}`, and `passes(form)` before the call: what is wrong stands under its field in the page's language and goes when it is put right. `EmailField` and `NewPasswordFields` take it as `error` and `errors`. A new text needs `public-text-keys.ts` written again |
| One button that makes several calls | `useSteps` | Each only once the one before it was taken; what was saved is not sent again |
| When a field may say it is wrong | `useChecked()` | Never before it was left (`leave(name)` for `onBlur`) or the form was sent (`send()`); then `says(name, empty)` |
| What is wrong with a form, field by field | `useProblems(language, draft, own, refusedAs)` with `lib/form-problems.ts` | It holds `useChecked`. `problem(name)` under each field, `checked.send()` at every send, `show(form)` after one that did not go through, `refuse(body)` for what the server says. What has no field on the form just now is said in the page's message. Models: `lib/quest-problems.ts`, `lib/goal-problems.ts` |
| One of several in a form: a question, a milestone | `FormCard` | Folded to its name and a few words of what is in it |
| A whole number in a form | `NumberBox` | Takes the digits of any keyboard; an emptied box is `NaN` |
| A whole number held as it is typed until Save checks it | `NumberField`, or `typedDigits(box)` (`lib/typed-digits.ts`) in a box of your own | The digits of an Arabic keyboard become Western ones where the caret stands; `type="number"` takes none of them |
| What is typed, on the live phone | `typedText`, `typedTime` (`lib/typed-preview.ts`) | A text and a time as the server would keep them |
| An order changed by hand | `useCarry` (`components/design/use-carry.ts`) | `move` hears of every new place at once; for an order that is saved when the row is let go, give `put(key)` |
| The way to a quest's sign | `signHref(pages, id)` (`lib/qr-codes.ts`) | Also for a quest without a printed code: it leads to its line on QR codes, with where it is scanned (`lib/scan-places.ts`) |
| One press that players see at once | `useLiveChange` | While people play it asks first, otherwise it saves and offers Undo, for the last press only. A change that sends a thing whole reads it fresh right before: `asked` is then a function with `useReadNow` in it |
| A document that is saved whole, or a question about something others can change too | `useUnchanged` with `useDraft` (`components/console/`) | What the form or the question was made from is read again right before sending. When it is another by now nothing is sent, that is said, and what was typed is laid over the new state (`lib/laid-over.ts`): a field nobody typed in follows. In a browser check `colleague` (`e2e/colleague.ts`) is the second person |
| Taking something off a list | `useRemoval` | Asks with its name, then says what is gone |
| A change that needs a fresh sign-in | `useFreshChange` | The code from an email comes in between, then the same change is sent again |
| Own words for a refusal | `useRefusal` | For a form that sends by itself; `useChange` has it inside |
| A question that needs a reason | `NoteDialog` | `usual` offers the words people mostly send, one press each. Without a reason: `useConfirmation` |
| What comes after an answer | `useAnswered(open, close)` (`components/inbox/use-answered.ts`) | The drawer goes, what happened is said, the next request takes the focus. `settled: true` when what the drawer is about was saved or is gone: then nobody is asked about what is still typed in it |
| A named part of a drawer or a page | `DrawerPart`, `PagePart` | Both take `info`. `DrawerPart` takes `state` beside its heading: a chip, a number. `PagePart` takes `count` beside its name ("Help 3") and `aside` at the end of that line: a short fact, one button |
| A player's name | `handleIn(name, language)`, `handleOf` (`lib/players.ts`) | `handleIn` inside a sentence, so the @ stays in front in Arabic; `handleOf` alone in a `<bdi>` |
| Copying a text | `useCopy(language)` | Says "Copied", or that this browser does not let it |
| "Explain this" in a page's menu | `explainItem(…)` | Opens the page's step of the guided setup, or nothing where it has none |
| The zone of a time | `useEventZone()` | A part that shows one event on another page stands in a `ZoneScope` |
| A time in a row | `lib/clock.ts` | `shortTime` until when, `dayTime` when it begins or was, `dateTime` for a row named after a moment. The full date (`formatEventTime`) stands where the thing is opened |

## Examples

**A row**

```tsx
<ListRow language={language} art={questArt(quest.type)} title={quest.title} href={drawer.editHref(quest.id)}
  state={quest.paused ? <Badge tone="warning">{t("studio.list.paused")}</Badge> : null}
  facts={[t(`quests.type.${quest.type}`), points, done]} action={<Button size="sm" onClick={pause}>{t("quests.pause")}</Button>}
  menu={[{ label: t("studio.row.copy"), icon: "copy", select: copy }, { label: t("studio.row.delete"), icon: "trash", danger: true, select: askDelete }]} />
```

**A list that can be narrowed**

```tsx
const list = useListFilter();
const shown = quests.filter((quest) => (list.show === "all" || quest.state === list.show) && findsText(list.query, [quest.title]));
const filters = [{ key: "all", label: t("studio.list.all"), count: quests.length }, { key: "paused", label: t("studio.list.paused"), count: paused }];
return shown.length === 0 ? <NoMatch language={language} list={list} /> : <List label={title}>…</List>;
```

**A form in a drawer**

```tsx
<Form onSubmit={(event) => { event.preventDefault(); if (wrong) return focusFirst(event.currentTarget); void save(); }}>
  <Field label={t("quests.titleField")} error={wrong?.title}><Input value={title} onChange={…} /></Field>
  <SaveBar language={language} unsaved={dirty} saving={busy} live={isLive} discard={reset} />
</Form>
// after the answer: toast.saved(); drawer.close();   or: toast.failed(describeProblem(body, language, t).text)
```

**A new item**: the same, with `<SaveBar … always label={t("studio.row.add")} />`.

**The live phone beside a form** (ADR-864). It is the player app in a page of its own that has no session and can call nothing: it shows what `team` says, at once. Tab passes it, and a button that shows with the focus leads into it: a sheet open in the app would keep the focus, and Save comes after the phone.

```tsx
const { read, retry } = usePhoneSource(eventApi(info));   // the event as its own team reads it
const team = useMemo(() => (read.kind === "ready" ? withQuest(read.source.team, draft) : undefined), [read, draft]);
const phone = usePhone({ ...info, team });
const { open } = phone;
useEffect(() => open({ screen: "quests", questId: draft.id }), [open, draft.id]);
const app = <PhoneFrame language={language} phone={phone} broken={read.kind === "failed" ? { retry } : undefined} />;
const room = useRoomForPhone();                            // lib/use-wide.ts
<Drawer … beside={room ? app : undefined}>
```

Without room a button "Preview" opens the same `app` in a `PhoneSheet`, as on the Design pages (`components/design/DesignBench.tsx`): what does not show must not load
either. A new item needs an id while it is a draft (`crypto.randomUUID()`). The phone shows what a player would see, so a hidden quest is not on it: lay the draft over
`team` with `visible: true`. Its page opens too, with what its type asks a player: give a passport's draft its `steps` (`[{ id, name }]`, any id); a vote with `live` in its
rules is a card over the app and has no page, so leave `live` out to show it; a quiz says how long it is, and its questions never leave the dashboard. Keep `team` in `useMemo`:
the phone reads every new one. Until the app has drawn, its place shows the town by day or night with a lantern that breathes; after 40 seconds without it, "Could not load"
with Try again.

The phone has language keys of its own on its stand. Beside texts in both languages it also follows the field somebody writes in: `phone.setLanguage` with the field's own
`lang`, as on Layout and Words (`DesignForm` in `components/design/DesignPage.tsx`).

**Something harmful**

```tsx
const { ask, dialog } = useConfirmation(language);
ask({ title: t("quests.delete.title"), body: t("quests.delete.body"), confirmLabel: t("studio.row.delete"), tone: "danger", run: remove });
return <>{page}{dialog}</>;
```

**An empty page**: `<StateView art="guide-chest" title={t("studio.empty.rewards")} action={<FirstAction onClick={drawer.add}>{t("rewards.add")}</FirstAction>} />`. `FirstAction`
(`ui/MainAction.tsx`) is the header's `primary` in the empty page: the header has none while it is there. Without `onClick`, or where nothing can be changed, it is not there

## Rules the parts expect

- **Words**: `studio.*` (organizer), `hq.*` (console), `visit.*` (public), `design.*`, `venue.*`, in `packages/shared/src/i18n/areas/`. Use what is
  there first: `studio.row.*` (More, Edit, Copy, Delete, Add, Share), `studio.list.*`, `studio.save.*`, `studio.toast.*`, `studio.empty.*`. Both
  languages, no explaining sentence (ADR-370), no "tap" or "press". Inside an event use `useTranslator(language)`: it knows the event's words.
- **Pictures**: only by name from `WEB_ART` (`lib/art-names.ts`); quest types through `questArt`, the currency through `CURRENCY_ART`, avatars through
  `Avatar`. Another picture: `node scripts/trail-art.mjs --web <name>` in the repository root, then add the name. One picture has one meaning, and
  the fennec stands only in empty and closed states, never where someone is working.
- **Buttons**: `primary` once, `secondary` for the rest, `quiet` only for Cancel and Discard (`lib/quiet-buttons.test.ts`), `danger` for the
  harmful one. A switch saves at once and says so with a toast; a form saves with its bar. Nothing mixes the two.
- **A class you give a part** is written with its place, `.form > .go` and not `.go`: alone it weighs as much as the part's own class, and whichever
  style file the browser read last wins.
- **Undo** only where nothing was asked before and the opposite call exists. It goes when the next change starts, not when that one is answered.
- **A button that is on its way** gets `disabled={busy} aria-busy={busy}`: it keeps the focus and takes no second press (`Button.tsx`).
- **Lists** up to 70rem, forms 40rem. Text 14 px or more, press areas 44 px, one level of boxes. Spaces, colours and corners only from the theme's
  variables; logical CSS (`inline`, `block`), so Arabic mirrors by itself. Each style sheet has a hand-kept type file beside it.
- **Check** at 1440×900 and 390×844, English and Arabic, with the keyboard: loading, empty, no match, error, offline, long names.

## In the browser checks (`apps/web/e2e/`)

```ts
await openFromMenu(page, "Rewards shop"); // opens the phone's sheet and the link's group by itself
await openTab(page, "Souvenirs");
await (await openAccount(page)).getByRole("menuitem", { name: "Sign out" }).click();
await expect(await menuLink(page, "Inbox")).toContainText("(waiting: 2)");
```

- Go through `nav.ts`, never through a menu's own markup: the next change of the menu then touches one file. `closeMenu(page)` puts a phone's sheet away.
- An event, or a quest in it, that a check only needs is made with `makeEvent` and `makeQuest` (`new-event.ts`), through the API. Only the check of a form fills that form.
- A check of the quest's or the category's own form takes its steps from `quest-form.ts`; `makeCategory` and `openRehearsal` stand in `new-event.ts`.
- In an Arabic text that is filled with a percentage an unseen mark keeps the number and its sign together: look for `\u200e67%`, as `control-room.spec.ts` does.
- What a page shows is looked for in `page.locator("main")`. A closed menu keeps its lines in the document, so a text on the whole page can match twice.
- A new page, or a new text on it, gets its line in `pages/<your part>.ts`: the layout check and the accessibility check read their pages there.
- `eventOf(page)` reads the event's id and address from the page that is open; `makeQuest(page, event, title, more)` takes any other field of a quest, such as `{ flash: true }`.
- `signInHere(page, email)` signs in on a sign-in page that is already open, `same-document.ts` proves that a link changed the page in place.
