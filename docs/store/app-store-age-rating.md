# App Store Connect: age rating

Where: App Store Connect > the app > App Information > Age Rating. Brought up to date 2026-12-24 from Apple's page of that day, in its order. The highest age that one
answer causes is the result.

**Result: 13+**, because of "Contests: Frequent". That is also our own rule: nobody under 13 can sign up (ADR-028).

**Changed since November:** two new questions, Shared Location and Dating and Relationships, both "No". They must be answered from 2027-01-12 on.

## The answers

### In-app controls

| Question | Answer | Why |
|---|---|---|
| Parental Controls | No | There is no setting for parents |
| Age Assurance | No | We ask for the year of birth and refuse under 13. That is a question, not a check |

### Capabilities

| Question | Answer | Why |
|---|---|---|
| Unrestricted Web Access | No | There is no browser in the app. A link opens the phone's own browser |
| User-Generated Content | **Yes** | Usernames, texts and photos for quests, and the photo wall of an event. Players can report and block; a photo is shown only if its owner allowed it and the event's team picked it |
| Social Media | No | Apple means a feed that spreads posts with likes, comments and shares. The wall shows picked photos, without any of these |
| Social Media Disabled for Users Under 13 | No | There is no social media part to switch off |
| Messaging and Chat | No | Players cannot write to each other. A help request goes to the event's team |
| **Shared Location** (new) | No | This version cannot read where the phone is (ADR-856), and nobody else sees the city a player picks. When location comes back, the answer is Yes, because the event's team can see how far a scan was from the venue |
| **Advertising** | No (the owner's answer, to be given again, see below) | No advertising network. But the app has places for a sponsor's banner, for slides and for paid invitations |

### Mature themes

| Question | Answer | Why |
|---|---|---|
| Profanity or Crude Humor | None | Names and texts pass a word list in both languages (ADR-068) |
| Horror/Fear Themes | None | |
| Alcohol, Tobacco, or Drug Use or References | None | Organizers may publish only what Saudi law allows and what suits people from 13 (content rules, section 2) |
| **Dating and Relationships** (new) | None | "Meet someone" quests exchange a code for points at an event. No profiles to look through, no matching, no messages |

### Medical or wellness, sexuality or nudity, violence

Every question: **None** (or No). A quest that could hurt someone is refused by the content rules; votes never judge a person's looks (ADR-073); the four mini-games are matching
cards, a sliding picture, catching with a basket and tapping treasures.

### Chance-based activities

| Question | Answer | Why |
|---|---|---|
| Gambling | No | No money in or out, no raffles |
| Simulated Gambling | None | Points cannot be bet |
| **Contests** | **Frequent** | Players compete for points, places and prizes in every event |
| Loot Boxes | No | Nothing is sold and nothing in the app is random |

**Age categories and override:** Not applicable. Do not choose "Made for Kids", and do not raise the age by hand.

## To be answered again before saving: Advertising

- **Decided:** "No" (2026-11-15, Q-773; it followed the answer for Google). The question of that day named only the row of sponsors and "Presented by".
- **Apple's words:** "Paid promotion of products or services within the app. May include: banner ads, video and playable ads, rich media ads, or native ad formats."
- **What the app shows** is one table, `play-content-rating.md` section 3. In short: an event's own sponsors with names, logos and a banner; slides, links, cards, a page and messages that an
  organizer writes about anything; slides and offers of Questify; and invitations to an event, sent to players picked by city, interests and earlier events, for which its organizer pays
  Questify. The invitations are switched off today. No advertising network brings any of it.
- **Our advice is "Yes", like the audit's of 2026-12-24.** Sponsors may well pay an organizer for their place, and a banner is a banner. A paid invitation is exactly what Apple asks about, so
  "No" can only be right if the invitations stay off for good and Questify never sells a slide or a name on the daily challenge (ADR-311). "Yes" does not change 13+; only in Brazil it sets the
  age (A12).

Change the answer here and in `play-content-rating.md` together.

## Other places in the world

Apple works out the ages for Australia, Brazil, Korea and Vietnam from the same answers. In some places a law also asks the app itself to read the age range that the phone offers; our
app does not do that (`README.md` section 1, countries).

## Change the answers when

Location comes back; a feed, comments, likes or a chat is built; anything random or a raffle is added (18+, and a licence in Saudi Arabia); a browser or an advertising network enters
the app.
