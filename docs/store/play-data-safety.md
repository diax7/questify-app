# Google Play Console: Data safety

Where: Play Console > the app > Monitor and improve > Policy and programs > App content > Data safety > Start. Brought up to date 2026-12-24 for version
1.0.2, in the order and with the names of Google's form of that day. The numbers in brackets are the rows of the data inventory in `README.md` section 5; Apple's form is made from
the same list.

**Changed since November:** Precise location is out (ADR-856), and Approximate location now stands only for the city a player may pick. New: Crash logs and Other app performance
data. Gameplay stands under "Other actions", because Google's own description names it there. App interactions, and Device or other IDs, have one more purpose each.

**Google's words.** *Collected* means sent off the phone, by us or by a package inside the app. *Shared* means given to a third party. A company that works only for us, such as the SMS company or
Expo, does not count as shared. The event's organizer counts as a third party until the lawyer says otherwise (G10, Q-778), so what the organizer sees is marked as shared.

## 1. Overview

Nothing to answer. **Next.**

## 2. Data collection and security

| Question | Answer | Why |
|---|---|---|
| Does your app collect or share any of the required user data types? | **Yes** | Section 3 |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | The store build refuses to start with an address that is not HTTPS, and the packages inside use HTTPS too |
| How do people create an account? | **Username and another way to sign in**, without a password: a code by SMS or by email. No sign-in through another company | ADR-030 |
| Web address for deleting an account | `{{WEB_ORIGIN}}/en/delete-account` | Works without the app, names Questify, and deletes for real |
| Can people have some data deleted without deleting the account? | **No** | They can change their profile and switch off offers and notifications, but not delete single items |
| Independent security review | Leave empty | None was done |
| Families policy | Does not apply | Questify is for 13 and older (`play-content-rating.md` section 2) |

The three questions about accounts and deletion are printed only inside the console, so their words may differ a little. Answer them by meaning. If one of them is wrong,
Google refuses the release.

## 3. Data types: tick these fifteen, nothing else

| Group | Types to tick |
|---|---|
| Location | Approximate location |
| Personal info | Name; Email address; User IDs; Phone number; Other info |
| Financial info, Health and fitness | none |
| Messages | Other in-app messages |
| Photos and videos | Photos |
| Audio files, Files and docs, Calendar, Contacts | none |
| App activity | App interactions; Other user-generated content; Other actions |
| Web browsing | none |
| App info and performance | Crash logs; Diagnostics; Other app performance data |
| Device or other IDs | Device or other IDs |

## 4. Data usage and handling

For **every** type: "Is this data processed ephemerally?" **No**. "Required" stands for "Data collection is required", "Optional" for "Users can choose whether this data is
collected".

| Type | Collected / shared | Required? | Why is it collected? | Why is it shared? | What it is |
|---|---|---|---|---|---|
| **Approximate location** | Collected | Optional | Advertising or marketing; Personalization | | The city a player may pick from a list, for events nearby and for offers after a yes (5). Google's words for this type are "such as the city a user is in". The app holds no location permission and never reads where the phone is |
| **Name** | Both | Optional | App functionality | App functionality | The full name, only when an organizer asks for it on the join card (6) |
| **Email address** | Collected | Required | App functionality; Developer communications; Advertising or marketing; Fraud prevention, security, and compliance; Account management | | Sign-in (2). One of phone or email is needed, so both are "required". Offers only after a separate yes (13) |
| **User IDs** | Both | Required | App functionality; Analytics; Personalization; Account management | App functionality; Analytics | The username and the account's number (3) |
| **Phone number** | Collected | Required | App functionality; Developer communications; Advertising or marketing; Fraud prevention, security, and compliance; Account management | | The same (1) |
| **Other info** | Collected | Required | App functionality; Advertising or marketing; Personalization | | Year of birth, which everyone gives; interests, which are free (4, 5) |
| **Other in-app messages** | Both | Optional | App functionality | App functionality | Help requests and reports (9) |
| **Photos** | Both | Optional | App functionality | App functionality | Photos for a quest and for the photo wall (8) |
| **App interactions** | Both | Required | App functionality; Analytics; Advertising or marketing; Personalization | App functionality; Analytics | Quests done, sessions, streaks (7). The events somebody joined also help to choose who is invited to another one, only after a yes to offers |
| **Other user-generated content** | Both | Optional | App functionality | App functionality | Texts for a quest, quiz and survey answers, votes, ratings, join answers (6, 7, 8) |
| **Other actions** | Both | Required | App functionality; Analytics; Fraud prevention, security, and compliance | App functionality; Analytics | Gameplay: points, levels, prizes, rounds of the mini-games (7). Also consents, and safety records, of which an organizer sees only the flags of its own event (13, 14) |
| **Crash logs** | Collected | Required | Analytics | | Expo receives the error text once if a start failed (17) |
| **Diagnostics** | Collected | Optional | App functionality | | Phone model, system and app version, when a player attaches them to a problem report. Only Questify sees them (9) |
| **Other app performance data** | Collected | Required | Analytics | | Google's scanner sends speed and error codes (18) |
| **Device or other IDs** | Collected | Required | App functionality; Analytics; Advertising or marketing; Fraud prevention, security, and compliance | | The random installation numbers of ours, of Expo and of Google's scanner, and the push address (11, 12, 17, 18). Never the advertising ID. Google has no type for the model of the signed-in phones (16); it belongs here |

**Left out on purpose:** Precise location (this version cannot read it), search history (a search is answered and not kept), installed apps, videos, sound, payment details, contacts.

## 5. Store listing preview

Compare before "Submit". Google should show:

- *Data shared*: Personal info (Name, User IDs), Messages, Photos, App activity.
- *Data collected*: Location, Personal info, Messages, Photos, App activity, App info and performance, Device or other IDs.
- *Security practices*: data is encrypted in transit; you can request that data be deleted. No badge for families or for a security review.

## 6. Who receives what, in one place

| Who | What | Why |
|---|---|---|
| The event's organizer and its team | For their own event only: the name if asked, username, activity, points, answers, photos, help requests | They run the event and hand over the prizes. The join card says so before the player joins (PD-17) |
| Companies that work for us (not "shared") | Hosting in Riyadh, SMS, email, notifications (Google), fixes (Expo), the scanner (Google) | They deliver the service |
| Nobody else | No advertisers, data sellers or analytics companies | |

## 7. What must agree with this form

| With | State on 2026-12-24 |
|---|---|
| The privacy policy | **Not yet.** With the lawyer: Expo's update service, Google's scanner, NFC and the model of signed-in phones are missing; the phone's location, phone wallets and the phone check have to go; the times of keeping are blank (G8, Q-776) |
| The permissions of the finished bundle | Worked out in advance and held by a test (`README.md` section 4). Compare once in the App bundle explorer: no location, no storage, no SMS, no `AD_ID` |
| Apple's form | The same inventory, and `store-forms.test.ts` compares the types, and which of them serve offers and suggestions. Different by Google's own types: Diagnostics, Messages and Other app performance data |
| The answer about ads | "No" (`play-content-rating.md` section 3). A "Yes" there changes nothing here, because no advertising network receives data |

## 8. Open this form again when

- location comes back (`README.md` section 7): Precise location is added, collected, not shared, optional; it and Approximate location get App functionality and Fraud prevention, security, and compliance;
- a package is added that sends something of its own;
- passes for the wallet (T-801) or the check that a phone is genuine (T-812) ship;
- the lawyer decides that an organizer is not a third party: then every "Both" becomes "Collected";
- fixes are no longer delivered by Expo: Crash logs goes, and Device or other IDs keeps "Analytics" because of the scanner.

The form can be changed at any time without a new version, but it must always describe the app that is live.
