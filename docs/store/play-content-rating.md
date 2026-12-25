# Google Play Console: content rating, audience, ads and the other declarations

Where: Play Console > the app > Monitor and improve > Policy and programs > App content, tab "Needs attention". Brought up to date 2026-12-24 for version 1.0.1. Google wants this order:
**privacy policy, ads, sign-in details**, and only then the target audience.

**Changed since November:** location is out of every answer (ADR-856); four mini-games; the answer about ads is the owner's, to be given again; two new dates (precise
location and trader).

## 1. Content ratings

Start > an email address > the category > the questions > Save > Summary > Submit. The ratings come from an international body (IARC) that turns one set of answers into the
rating of each country. Saudi Arabia shows the general IARC rating (3+, 7+, 12+, 16+, 18+).

| Step | Answer |
|---|---|
| Email address | `{{CONTACT_EMAIL}}`; the rating bodies write there |
| Category | **All other app types.** Not "Game", and not "Social or communication": players cannot write to each other |

| The questions are about | Answer | Why |
|---|---|---|
| Violence, blood, weapons, fear | **No** to all | A friendly adventure without fights. The mini-games: matching cards, a sliding picture, catching with a basket, tapping treasures |
| Sexuality, nudity | **No** to all | Votes never judge a person's looks (PD-13); photos are checked by the event's team |
| Bad language | **No** | Names and texts pass a word list in both languages (ADR-068) |
| Alcohol, tobacco, drugs | **No** | Organizers may publish only what Saudi law allows and what suits people from 13 |
| Gambling, betting, games of chance | **No** to all | No money in or out, no draws, no luck. A prize has a fixed price in points or goes to the highest score (PD-05, PD-06) |
| Can users interact or exchange content? | **Yes** | Names in the ranking and on profiles, "Meet someone" quests, the photo wall. No chat. Report and block are built in |
| Is content of users shown to others? | **Yes** | Photos on the event's wall, after the owner allowed it and the team picked it |
| Is the user's location shared with others? | **No** | This version cannot read where the phone is, and nobody else sees the city a player picks |
| Can users buy digital goods? | **No** | Nothing is sold (ADR-002) |
| Free access to the internet, a browser | **No** | Links open the phone's own browser |
| Contests with prizes, if asked | **Yes**: free to enter, won by score, with official rules inside the app | ADR-008, PD-06 |

The rating may come out lower than 13, because it judges the content and not our age limit. That is fine: the next form says 13 and older. If it comes out higher, do not argue; compare the answers with
`app-store-age-rating.md` first.

## 2. Target audience and content

| Step | Answer | Why |
|---|---|---|
| Target age | **13-15, 16-17, 18 and over.** Not 5 and under, 6-8, 9-12 | Nobody under 13 can sign up (ADR-028); 13 to 17 play like adults (ADR-084) |
| App details | If asked whether the app could appeal to children without meaning to: **No** | It is about real events, and its pictures show events. See the warning below |
| Ads | Not asked, because no age under 13 is ticked | |
| Store presence | No to every programme for families or teachers | |

**Two things to know.** Google reads the words and pictures of the listing against this answer, and refuses an app that looks made for small children. Our drawn world and the fox are friendly, so the
first pictures must show a scan, a quest and the ranking, and the text says "from age 13" (`screenshots-and-listing.md`). And Google reminds makers that people under 18 can count as children in a
country's law: that is the lawyer's open question Q-042.

## 3. Ads

**Answer until the owner says otherwise: "No, my app does not contain ads".** The owner decided it on 2026-11-15 (Q-773), against the developer's advice. **The question of that day named only
the first two rows of this table, so it is asked again.** These are all the places in the app that can promote somebody:

| What | Where | Who puts it there | Who sees it | A tap opens |
|---|---|---|---|---|
| Names and logos of an event's sponsors | The event's "Home", and a page for each sponsor | The organizer | Every player of the event | The quests of that sponsor |
| "Presented by" and a name | Quests, groups of quests, prizes, souvenirs, the picture of an event that a player shares, the daily challenge | The organizer; Questify for the daily challenge | Everyone who sees the thing itself | Nothing |
| A sponsor's banner picture | Over the group of quests the sponsor presents | The organizer | The same. An organizer can keep a group for guests with a certain answer or tag | Nothing |
| The organizer's own blocks: up to five slides, six links, six cards and one quest or prize, most of them with a picture | The event's "Home" | The organizer, about anything | Every player of the event | Slides and links: a quest, the prizes, the agenda, the maps, **or any web page** after the player agrees to leave the app |
| The organizer's own page: up to twelve parts with texts, pictures and links. Up to five contacts | Behind a card on the event's "Home"; "About the event" | The organizer, about anything | Every player of the event | **Any web page** after the player agrees |
| Announcements and other messages, text only | The event's "Home", "Notifications", a push | The organizer; Questify too | Every player of the event, or of one session | The event |
| Up to five slides without a picture | Questify's own "Home" | Questify, about anything | Every player | Nothing, **or any web page** after the player agrees |
| Offers from Questify, text only | "Notifications", a push | Questify, about anything | Players who said yes to offers, picked by city and interests | Nothing |
| **Invitations to an event. The organizer pays Questify for them** (F-139). Switched off today | "Notifications", a push or an SMS | Questify | Players who said yes to offers, picked by city, interests and earlier events. Questify counts who opened one; the organizer sees rounded numbers | The event |

**"No" can only be right while the last row stays switched off** and Questify sells neither a slide nor a name on the daily challenge (ADR-311). The quoted words are Google's own of 2026-12-24.

| Speaks for "No" | Speaks for "Yes" |
|---|---|
| The label "isn't meant to cover whether an app contains other kinds of commercial content, like paid product placement" | Google wants to know of "display ads, native ads, or banner ads", also without an advertising network. A sponsor's banner is a banner |
| No advertising network. An event's sponsors come from its organizer, and Questify sells them nothing | Google's example of a native ad: "sponsored articles or ads within a feed". A slide can show a sponsor's offer and open its shop, and a paid invitation stands among the player's other notifications |
| Nobody counts who saw a sponsor, a slide or a link. A sponsor can learn how many players finished its quests, never who | Organizers pay Questify for invitations. Questify picks the players by what it knows about them, and counts who opened one |
| | Google "may verify this at any time and display the "Contains ads" label if appropriate". A wrong "No" "can result in the suspension of your app" |

**Our advice is "Yes", like the audit's of 2026-12-24:** the label is small, and a suspension is not. It is the owner's decision.

**If it becomes "Yes":**

- Apple's question follows (`app-store-age-rating.md`). Apple's words: "Paid promotion of products or services within the app. May include: banner ads, video and playable ads, rich media ads, or
  native ad formats." It changes the age only in Brazil.
- Before the first paid invitation goes out, Apple's privacy form and the app's own list change too: the purpose "Third-Party Advertising" (Apple: "displaying third-party ads in your app") for
  Coarse Location, Device ID, Product Interaction and Other Data Types; and the type "Advertising Data" (Apple: "information about the advertisements the user has seen"), because our server keeps
  who got and opened one until 90 days after the last was sent. The form can change at any time, the app's own list only with a new build, so the best day to decide is before the first one.
- Google's Data safety does not change. It has one purpose for all of this, "Advertising or marketing", which is ticked already, and no advertising company receives data.

**If it stays "No":** the switch "Invitations" in the console stays off for good. The notes for Apple go on naming the invitations, because their code stays in the app (Apple's
rule 2.5.19 on hidden features).

## 4. The other declarations

| Declaration | Answer | Why |
|---|---|---|
| **Privacy policy** | `{{WEB_ORIGIN}}/en/legal/privacy_policy` | Google wants a normal web page that opens everywhere in the world without signing in. The lawyer's text comes first |
| **Sign-in details** | See `play-review-notes.md` section 1 | |
| **Data safety** | See `play-data-safety.md` | |
| **Permissions declaration form** | Nothing to declare | No SMS, call log, background location, all files, or list of other apps |
| **Precise location** (form from 2027-01-27) | Not needed | The app does not hold the permission. It is needed on the day location comes back (`README.md` section 7) |
| Photos and videos permissions | Not needed | The phone's own picker is used, the permissions are taken out |
| Foreground services, full-screen notices, exact alarms | Not used | None is in the finished manifest |
| **Advertising ID** | **No**, the app does not use one | There is no `AD_ID` permission; look once in the App bundle explorer |
| Government apps | No | |
| Financial features | "My app doesn't provide any financial features" | Points have no value in money (ADR-002) |
| Health apps | "My app does not have any health features" | |
| News | No | |
| **Account deletion** | Inside Data safety | |

The list in the console decides: if it shows a declaration that is not here, ask the engineer before answering.

## 5. Beside App content

| Where | Answer | Why |
|---|---|---|
| Store settings > App category | App, category **Events** (our advice; decided is only "not Games", ADR-073). Tags: choose from Google's list what fits an event companion | |
| Store settings > contact details | `{{CONTACT_EMAIL}}` and `{{WEB_ORIGIN}}` | They are public |
| Manage account > Account details > About you: **trader status** (by 2027-02-01) | Trader: Questify is a business. Google asks for the web address of the terms: `{{WEB_ORIGIN}}/en/legal/terms_of_use`. With a personal account read `README.md` section 1 first, because phone and address become public | EU law, now asked of every developer |
| Then once for the app, on App content | The same answer | |
| Developer verification | The console's home shows the app ID `app.questify.mobile` as registered | |
| Countries | Every country except those of the European Union; our further advice is in `README.md` section 1 | ADR-092 |

## 6. Rules the answers rest on

| Google's rule | How the app keeps it |
|---|---|
| Content of users: rules accepted before the first upload, report and block inside the app, quick answers | Terms at sign-in, community guidelines before the first answer, "Report" and "Block", points of an answer wait for the check (PD-12), our promise of 24 hours, one hour while an event is live |
| No gambling; contests with public rules | Free, no luck, official rules in the app under "About the event" > "Official rules" |
| One app, one listing; no spam | Sharing uses the phone's own share sheet |
| Fixes from outside the store | Only the app's own JavaScript, never a new permission or native code (STORE_COMPLIANCE 2.12) |
