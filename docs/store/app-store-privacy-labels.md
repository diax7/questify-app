# App Store Connect: App Privacy

Where: App Store Connect > the app > App Privacy. Brought up to date 2026-12-24 for version 1.0.2. The numbers in brackets are the rows of the data
inventory in `README.md` section 5. What this form says is shown on the app's page in the store.

**Changed since November:** Precise Location is gone (ADR-856); Coarse Location, for the city a player may pick, Gameplay Content and Crash Data are new; Device ID and
Product Interaction have one more purpose each.

## 1. The first questions

| Question | Answer |
|---|---|
| Privacy Policy URL | `{{WEB_ORIGIN}}/en/legal/privacy_policy`; in the Arabic version of the page `/ar/legal/privacy_policy` |
| User Privacy Choices URL (optional) | `{{WEB_ORIGIN}}/en/delete-account` |
| Do you or your third-party partners collect data from this app? | **Yes, we collect data from this app** |

Then tick the thirteen types of section 2 and leave every other one empty. For each type Apple asks three things: what it is used for, whether it is linked to the
person, and whether it is used for tracking.

**Tracking is "No" for every type.** Questify has no advertising network, sells no data, and never joins its data with that of other companies. The app
therefore never shows Apple's tracking question.

**Partners.** Two services inside the app receive something of their own: Expo, which delivers small fixes (17), and Apple with notifications (12). Both work only
for us, so their data is declared here as ours.

## 2. The thirteen types

| Apple's group > type | Tick these purposes | Linked to the person | Why |
|---|---|---|---|
| Contact Info > **Name** | App Functionality | Yes | An organizer may ask for the full name on the join card (6). Questify itself never does |
| Contact Info > **Email Address** | App Functionality; Developer's Advertising or Marketing | Yes | Sign-in (2). Offers only after a separate yes (13) |
| Contact Info > **Phone Number** | App Functionality; Developer's Advertising or Marketing | Yes | The same (1, 13) |
| Location > **Coarse Location** | Product Personalization; Developer's Advertising or Marketing | Yes | The city a player may pick from a list, for events nearby and for offers after a yes (5). The app never reads where the phone is. Apple's words for this type, "information that describes the location of a user", fit a city too, so we declare it |
| User Content > **Photos or Videos** | App Functionality | Yes | Photos for photo quests, never videos (8) |
| User Content > **Gameplay Content** | App Functionality; Analytics | Yes | Points, levels and the rounds of the mini-games are kept on our server (7). Apple wants this from every app with game logic |
| User Content > **Customer Support** | App Functionality | Yes | Help requests and reports (9) |
| User Content > **Other User Content** | App Functionality | Yes | Texts for a quest, votes, quiz and survey answers, join answers, ratings (6, 7, 8) |
| Identifiers > **User ID** | App Functionality; Analytics; Product Personalization | Yes | The username and the account's number (3) |
| Identifiers > **Device ID** | App Functionality; Analytics; Developer's Advertising or Marketing | Yes | The random installation number (11), the push address (12) and Expo's random number (17). Offers by notification only after a yes. It is not Apple's advertising ID |
| Usage Data > **Product Interaction** | App Functionality; Analytics; Product Personalization; Developer's Advertising or Marketing | Yes | Quests done, ranking, streaks (7), for the game, the organizer's figures and the suggested events. The events somebody joined also help to choose who is invited to another one, only after a yes to offers |
| Diagnostics > **Crash Data** | App Functionality | **No** | If a start fails, Expo receives the error text once with the next start (17), so that we can take back a bad fix |
| Other Data > **Other Data Types** | App Functionality; Product Personalization; Developer's Advertising or Marketing | Yes | Year of birth, interests, consents, safety records, and the model of the signed-in phones (4, 5, 13, 14, 16) |

**Left empty on purpose:**

| Type | Why it is empty |
|---|---|
| Precise Location | This version cannot read where the phone is (ADR-856) |
| Physical Address, Other User Contact Info | Not asked |
| Emails or Text Messages, Audio Data | No messages between players, no recording |
| Search History, Browsing History | A search is answered and not kept; there is no browser in the app |
| Advertising Data | No advertising network, and nobody counts who saw a sponsor's name. It is ticked before the first paid invitation goes out (`play-content-rating.md` section 3) |
| Performance Data, Other Diagnostic Data, Other Usage Data | Not collected |
| Purchases, Financial Info, Health & Fitness, Sensitive Info, Contacts | Not collected (ADR-002) |

**The page in the store will then show** "Data Linked to You: Contact Info, Location, User Content, Identifiers, Usage Data, Other Data" and "Data Not Linked to You:
Diagnostics", and nothing under "Data Used to Track You".

## 3. The same list inside the app

Apple also reads a list in the app itself (the privacy manifest, `ios.privacyManifests` in `apps/app/app.json`). It must say the same as the form.
`store-build.test.ts` compares this table with the app, so change both together. Every type is linked except `CrashData`; none is used for tracking.

| Manifest data type | Purposes (`NSPrivacyCollectedDataTypePurpose...`) |
|---|---|
| `...Name` | `AppFunctionality` |
| `...EmailAddress` | `AppFunctionality`, `DeveloperAdvertising` |
| `...PhoneNumber` | `AppFunctionality`, `DeveloperAdvertising` |
| `...CoarseLocation` | `ProductPersonalization`, `DeveloperAdvertising` |
| `...PhotosorVideos` | `AppFunctionality` |
| `...GameplayContent` | `AppFunctionality`, `Analytics` |
| `...CustomerSupport` | `AppFunctionality` |
| `...OtherUserContent` | `AppFunctionality` |
| `...UserID` | `AppFunctionality`, `Analytics`, `ProductPersonalization` |
| `...DeviceID` | `AppFunctionality`, `Analytics`, `DeveloperAdvertising` |
| `...ProductInteraction` | `AppFunctionality`, `Analytics`, `ProductPersonalization`, `DeveloperAdvertising` |
| `...CrashData` (not linked) | `AppFunctionality` |
| `...OtherDataTypes` | `AppFunctionality`, `ProductPersonalization`, `DeveloperAdvertising` |

The second half of the manifest, why the app reads certain things of the phone, equals the lists of all built-in packages together (read again 2026-12-24): user defaults
CA92.1; file times C617.1, 0A2A.1, 3B52.1; time since start 35F9.1; free space E174.1, 85F4.1.

## 4. The fields beside this form

| Field | Answer | Why |
|---|---|---|
| **Export compliance** | Nothing to fill in: the app says `ITSAppUsesNonExemptEncryption = NO`. If a screen asks anyway: "None of the algorithms mentioned above" | The app uses only the phone's own HTTPS |
| Year-end report on encryption to the United States | Ask the lawyer once. Apple's page says that apps with exempt encryption "may" still owe it | |
| French encryption declaration | Not needed while the app is not offered in France (ADR-092) | |
| **Trader status** (Digital Services Act) | **Trader.** Apple wants the answer even from apps that are not offered in the EU, and shows the address only on EU pages | Questify is a business |
| **Content rights** | "Yes": the app shows third-party content, **and** you have the rights | Organizers bring their own logos and pictures and confirm their rights in the Organizer Terms, section 4. The word lists are in `docs/legal/THIRD_PARTY.md` |
| **Category** | Primary: Entertainment. No second one | Our advice. Decided is only "not Games" (ADR-073) |
| **Copyright** | The year and the seller's legal name, for example `2027 Name of the company`. Apple adds the sign itself | |
| License agreement | Apple's standard one | Our terms are accepted inside the app |
| Accessibility | Leave empty in the first version. It is voluntary today | Say only what was tried on a phone |
| Sign in with Apple | Not needed | Only our own accounts (Apple 4.8) |

## 5. Open this form again when

- location comes back (`README.md` section 7): Precise Location, App Functionality, linked;
- a package for errors, figures or advertising is added, or the app sends its own error reports: Crash Data, and perhaps Other Diagnostic Data;
- passes for the wallet (T-801) or the check that a phone is genuine (T-812) ship;
- fixes are no longer delivered by Expo: Crash Data goes, and Device ID loses "Analytics".
