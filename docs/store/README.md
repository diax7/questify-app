# Store submission pack

Everything the two stores ask for, ready to copy. Written for version **1.0.2** of the app, its first submission. First prepared 2026-11-13
(T-806), brought up to date on 2026-12-24 from the app as it is built and from the stores' own pages of that month (section 10). 1.0.2 (2026-12-25) only adds
`expo-brightness`, which changes no answer in any form. Nothing here was
entered into a store, and the T-806 box stays unticked until something is.

**Section 1 is the owner's list.** Everything after it is for the engineer who helps.

## 1. What only the owner can do, in this order

The owner's answer of 2026-12-24 to the store accounts, the company details and the final hosting is "later". Nothing here has to start today. Steps 2
to 5 wait on other people, so they decide the date.

| Step | What to do | Why, or what it gives | How long |
|---|---|---|---|
| 1 | **Confirm or change three earlier decisions**: whose accounts, which countries, and whether the app contains ads. The new facts are below the table | Every later step uses the answers | none |
| 2 | **Company accounts only: get the company's D-U-N-S number**, a free company number both stores check | Apple and Google accept a company only with it | up to 5 business days, then up to 2 until Apple sees it; Google says up to 30 days |
| 3 | **Open or convert the accounts**, Apple first. A company needs a person who may sign for it, a work email and a public website on its own domain | Without them there is no signed app | no time is published; Apple may ask for documents |
| 4 | **Create the app in both stores** with the name in `screenshots-and-listing.md` (have a second name ready), and answer the trader question. Then give the engineer the values of section 3 | Reserves the name. The website must know two of the values **before** the first signed app is installed | the same day |
| 5 | **Company details and the lawyer**: the blanks in the privacy policy and the terms (Q-075, Q-776, Q-078), the contest wording (Q-040), players of 13 to 17 and their photos (Q-042, Q-766) | Both stores read the privacy policy, and every form must agree with it | the lawyer's |
| 6 | **Three things of the service**: the address of the live server (Q-784), a contact address someone reads every day, and a phone number used only by the stores' reviewers (Q-520). The engineer sets up the photo database together with that server; `docs/SERVER.md` tests it | The reviewer signs in with that number. Our own rules promise an answer to every report within 24 hours, and within one hour while an event is live | none |
| 7 | **Try the signed app on one iPhone and one Android phone** through TestFlight and Google's internal test, with the list in section 8. **Film one minute for the reviewer** while both phones are there: what to show is in `app-store-review-notes.md` section 3 | Only a real phone shows these things, and a reviewer alone cannot see all of them | internal tests start at once. A new personal Google account also needs a test with 12 people for 14 days, then about a week |
| 8 | **Fill in the forms** from the files in section 2 | | an afternoon |
| 9 | **Open the reviewer window for 30 days and submit** (console, App Review demo) | | Apple answers most within 48 hours, a new app and an app with contests can take longer; Google up to 7 days |

**Step 1, whose accounts.** Decided: your personal ones (ADR-010, confirmed 2026-10-17). New since then:

- Google shows a personal seller's **phone number and address to everyone** from 2027-03-01 if the app is a business and is offered in Europe or the
  United Kingdom.
- A new personal Google account needs the 12 people and 14 days of step 7. A company account does not.
- Advice: the company's accounts. If you stay personal, also leave out the United Kingdom, Norway, Iceland and Liechtenstein. Google then lets you
  answer "non-trader", and your address stays private.

**Step 1, which countries.** Decided: every country except the European Union (ADR-092). New since then:

- Laws in Texas and Brazil now, and in California from 2027-01-01, can oblige an app to read the age range that the phone offers. Our app asks for the
  year of birth itself and does not read it. The United Arab Emirates and Indonesia are next on Apple's list.
- Advice: leave out the United States and Brazil as well until the lawyer has answered Q-793. Countries can be added later without a new version.

**Step 1, ads.** Decided: "No" on Google (2026-11-15, Q-773), and "No" on Apple with it. The forms here say "No". Before you confirm it:

- **Our question of that day left out most of it.** It named the row of sponsors and "Presented by". The app can also show a sponsor's banner, and slides, links, cards, a page and
  messages about anything, written by an organizer or by Questify. Some of them open a web page.
- **One thing is plainly paid advertising: the invitations that organizers pay Questify for**, sent to players picked by city, interests and earlier events. They are built and
  switched off. "No" can only be right if they stay off for good.
- Advice, ours and that of the audit of 2026-12-24: "Yes" on both stores. It costs a small label on Google and changes no age rating outside Brazil; a wrong "No" can cost
  the listing. The whole list and both stores' own words are in `play-content-rating.md` section 3.

## 2. One file for each form

| Store | Form, and where it is | File |
|---|---|---|
| Apple | App Privacy; and beside it export compliance, trader, content rights, copyright | `app-store-privacy-labels.md` |
| Apple | Age Rating (App Information) | `app-store-age-rating.md` |
| Apple | App Review Information: sign-in, Notes for Review, sample codes | `app-store-review-notes.md` |
| Google | Data safety | `play-data-safety.md` |
| Google | Content ratings, target audience, ads and every other declaration on App content | `play-content-rating.md` |
| Google | Sign-in details, account deletion, release track and release notes | `play-review-notes.md` |
| Both | Name, texts, keywords, screenshots | `screenshots-and-listing.md` |
| Google | Icon, 512 x 512 | `play-icon.png` (made by `scripts/app-icons.mjs`) |

The answers describe the app that is live and every feature in it as switched on (ADR-073). One exception: until the owner has answered about ads (section 1),
they leave out what the invitations that organizers pay for would add (`play-content-rating.md` section 3). When the app changes, the forms change with it. The
privacy answers of both stores can be changed at any time without a new version.

Two tests in `apps/app/plugins` read these files on every run. `store-build.test.ts` fails when the app's settings no longer have the permissions, the links or Apple's data
types written here, or when a package can reach something Apple guards and its text is missing. `store-forms.test.ts` fails when Google's data types no longer match Apple's;
when a button is gone that a text to paste names, or a path like "My account" > "Delete account"; when the notes for Apple do not name a feature that a switch can bring back; when a
text is longer than its field; when a web page does not exist; and when the app's version is no longer the one at the top of this page. **No test sees what the app sends.** Whoever
adds a feature that sends something new changes section 5 and the forms with it.

## 3. The values the engineer needs from the accounts

| Value | Where the owner finds it | Where it goes |
|---|---|---|
| **Apple team ID** (10 letters and digits) | Apple Developer, Membership details | Website setting `APPLE_TEAM_ID`, **before the first signed app is installed** |
| **Android signing fingerprint** (SHA-256, the *app signing* key, not the upload key) | Play Console, Release > Setup > App signing | Website setting `ANDROID_CERT_SHA256`, **before the first signed app is installed**. More than one is allowed, with commas: add the fingerprint of the test build while testing |
| App number, "Apple ID" (digits) | App Store Connect, App Information | `apps/app/eas.json`, both `ascAppId` |
| App Store Connect key (file, key ID, issuer ID) | App Store Connect, Users and Access > Integrations | The three `EXPO_ASC_...` settings (RUNBOOK, "Store builds") |
| Google service account file | Google Cloud, linked in Play Console | `EXPO_GOOGLE_SERVICE_ACCOUNT_KEY_PATH` (RUNBOOK) |
| Push key of Apple (file, key ID) | Apple Developer, Keys | Server settings `APNS_...` (RUNBOOK, "Push notifications") |
| Push files of Google | Firebase, Project settings | `google-services.json` into the app with one line, `android.googleServicesFile`; the service account into the server setting `FCM_SERVICE_ACCOUNT` |
| The app's page in each store | Its public address, once the app is live (after step 9) | Settings `APP_STORE_URL` and `PLAY_STORE_URL`, of the website **and** of the API. The event page then shows the store buttons, and an app that is too old opens its page in the store |

The first two settings are read when the website runs: no new version of the website is needed. While they are empty the website answers "not found",
and a link simply opens in the browser. **The order matters:** a phone reads the website's answer when the app is installed, and Android 14 and older
never ask again until the next update.

## 4. Facts the forms rest on

### Sign-in and account

- Our own accounts only: a Saudi mobile number with a code by SMS, or an email address with a code (ADR-030). No Google, Apple or social sign-in, so
  Sign in with Apple is not needed (Apple 4.8).
- Sign-up asks for the terms and the privacy policy, a username, one of six pictures and the year of birth. Under 13 is refused (ADR-028). Questify never
  asks for a real name.
- **Delete account:** Profile > "My account" > "Delete account", confirmed with a code. The website does the same without the app,
  `/{ar|en}/delete-account`. **Download my data** is beside it.

### Who receives anything from the app

| Who | What | When |
|---|---|---|
| Our server | The list in section 5 | While the app is used |
| **Expo** (United States), the service that delivers small fixes | A random number for this installation, the phone's system, the app's version and update numbers, and the internet address. Once, the error text if the last start failed (deleted after 3 days) | At every start |
| **Google's code scanner**, inside the Android app (ML Kit) | The phone's model and system, the app's name and version, a number for this installation, speed and error codes. Never a picture | When the scanner is used |
| **Apple and Google**, to deliver notifications | The phone's push address and the notice itself, never a phone number or an email | After the player allows notifications |
| Nobody else | No analytics, advertising, attribution, payment, social or AI kit; no web view; nothing that follows people between apps | |

### Packages that matter to a form

| Package | What it does here |
|---|---|
| `expo-camera` | Scans codes; takes a photo for a photo quest. Reading happens on the phone |
| `expo-image-picker`, `expo-image-manipulator` | The phone's own photo picker: the app never sees the library. The photo is made smaller on the phone. On Android 9 a photo can be chosen but not taken, see below |
| `react-native-nfc-manager` | Reads a tag when the player asks for it. On iPhone with the one format Apple allows, `TAG` |
| `expo-notifications` | Notifications through Apple and Google |
| `expo-updates` | Small fixes between versions (STORE_COMPLIANCE 1.5) |
| `expo-secure-store`, `@react-native-async-storage/async-storage` | The sign-in and the random installation number, on the phone only |
| `expo-device`, `expo-application` | The phone's model, **sent at every sign-in** so the player can see which phones are signed in, and in a problem report the player writes. On Android the app also reads once which invitation link led to the installation, and opens that invitation |
| `expo-audio` | Plays short sounds; no recording |
| `expo-brightness` | Makes the screen bright while the player's own code is open, and puts it back; reads nothing else |
| `react-native-view-shot`, `expo-sharing`, `expo-clipboard` | Draws a picture to share, opens the phone's share sheet, copies a code |
| `expo-location` | **Not in the store build** (ADR-856, section 7) |

### Permissions on Android

What the finished app holds. "App" is what our own settings ask for, "Library" is added by a package while the bundle is made, "Taken out" is what a
package asks for and our settings remove. Only `CAMERA` and `POST_NOTIFICATIONS` show the player a question.

| Permission | From | What for |
|---|---|---|
| `CAMERA` | App | Scanning codes, and photos the player chooses to send |
| `INTERNET` | App | Talking to our server |
| `MODIFY_AUDIO_SETTINGS` | App | Playing short sounds |
| `NFC` | App | Reading a tag when the player asks for it |
| `VIBRATE` | App | A short vibration on a scan |
| `ACCESS_NETWORK_STATE` | Library | Knowing whether there is a connection |
| `POST_NOTIFICATIONS` | Library | Notifications; asked after joining an event |
| `RECEIVE_BOOT_COMPLETED` | Library | Notifications after the phone restarts |
| `WAKE_LOCK` | Library | Receiving a notification while the phone sleeps |
| `com.google.android.c2dm.permission.RECEIVE` | Library | Google's push service |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | Library | Reading which invitation link led to the installation |
| `app.questify.mobile.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Library | Keeps other apps out of the app's own messages |
| 16 "badge" permissions of phone makers (Samsung, Huawei, Sony, Oppo and others) | Library | The number on the app's icon |
| `ACCESS_BACKGROUND_LOCATION` | Taken out | Location is not in this version |
| `ACCESS_COARSE_LOCATION` | Taken out | The same |
| `ACCESS_FINE_LOCATION` | Taken out | The same |
| `FOREGROUND_SERVICE_LOCATION` | Taken out | The same |
| `READ_EXTERNAL_STORAGE` | Taken out | The phone's picker is used, never the storage |
| `WRITE_EXTERNAL_STORAGE` | Taken out | The same. Only Android 9 would want it, for taking a photo inside the app; there the player chooses a photo instead |
| `READ_MEDIA_IMAGES` | Taken out | The same |
| `READ_MEDIA_VIDEO` | Taken out | The same |
| `RECORD_AUDIO` | Taken out | No recording |
| `SYSTEM_ALERT_WINDOW` | Taken out | No window over other apps |
| `USE_BIOMETRIC` | Taken out | Not used |
| `USE_FINGERPRINT` | Taken out | Not used |
| `WRITE_SETTINGS` | Taken out | The app makes only its own page brighter, never the phone's setting |

**A camera is wanted, not needed** (`uses-feature`, `required="false"`): without that line Google Play hides an app with the `CAMERA` permission from every phone and tablet that
has no back camera with autofocus. Everything but scanning and taking a photo works there.

There is no advertising ID (`AD_ID`), no SMS, contacts, calendar, Bluetooth or background permission. The "Library" rows were worked out on 2026-12-24 from the
published files of 246 libraries; the first real bundle confirms them (section 8).

### Questions and texts on the iPhone

**Three questions the player can see:** `NSCameraUsageDescription` (camera), `NFCReaderUsageDescription` (NFC) and `NSPhotoLibraryAddUsageDescription` (saving the event picture), plus
notifications, which need no text.

**Three texts no player ever sees:** `NSPhotoLibraryUsageDescription`, `NSMicrophoneUsageDescription` and `NSFaceIDUsageDescription`. The packages for photos, sounds and the safe
storage of the sign-in contain code that could ask for these. Apple searches every upload for such code and refuses it when the text is missing (ITMS-90683), also when the
app never uses it. So each text says what the app does and what it never does. Do not take them out (STORE_COMPLIANCE 1.10).

The words are in `apps/app/locales/en.json` and `ar.json`. There is no text for location, contacts, Bluetooth, motion, health or tracking, because nothing in the app can reach
them; `store-build.test.ts` searches the code of every package for that.

### Other settings

| What | Value |
|---|---|
| App ID on both stores | `app.questify.mobile`, fixed for good after the first upload |
| Name under the icon | Questify. The name in the stores is longer (ADR-131) |
| Devices | iPhone with iOS 16.4 or newer; iPad runs the iPhone app, no iPad pictures are needed. Android 9 or newer (NFR-008) |
| Languages | Arabic and English on both |
| Links that open the app | `https://questify.nafes.com/{ar\|en}/e/...` and exactly `/{ar\|en}/op`, nothing else (ruling R1) |
| Icons | iPhone light, dark and tinted; Android with the one-colour layer; a notification icon (ADR-857) |
| Encryption | Only the phone's own HTTPS; `ITSAppUsesNonExemptEncryption` is `NO` |
| Android copies | Nothing of the app goes into a backup or to the next phone |
| Android code shrinking | On, as Google wants from 2027-02-15 |
| Fixes without a new version | Reach only installed apps with the same version; a change to the native half needs a new version, and a test holds that (`apps/app/plugins/native-record.mjs`) |

### Web pages the forms ask for

`{{WEB_ORIGIN}}` is `https://questify.nafes.com` (ADR-838). Paste an address only once it answers from the live website.

| Page | Address |
|---|---|
| Privacy policy | `{{WEB_ORIGIN}}/en/legal/privacy_policy`, Arabic `/ar/legal/privacy_policy` |
| Terms of use | `{{WEB_ORIGIN}}/en/legal/terms_of_use` |
| Support | `{{WEB_ORIGIN}}/en/contact`; it still says that the contact details are being prepared (step 6) |
| Account deletion | `{{WEB_ORIGIN}}/en/delete-account` |
| An event's contest rules | `{{WEB_ORIGIN}}/en/e/{code}/rules` |

## 5. The data inventory: one list for both stores

"Linked" means attached to the player's account. How long things are kept comes from the privacy policy draft; its `{{RETENTION_...}}` blanks wait for the
lawyer (Q-075). The engineer's checked list, with what deletion does to every table, is `apps/api/test/db/personal-data-catalog.ts`.

| # | Data | Why | Must the player give it? | Linked | Seen by | When the account is deleted |
|---|---|---|---|---|---|---|
| 1 | Mobile number | Sign-in, protection; offers by SMS only after a separate yes | One of phone or email | Yes | Questify; the SMS company (Msegat) to deliver | Deleted; a one-way fingerprint stays, so that a ban and a one-time reward still count |
| 2 | Email address | The same | One of phone or email | Yes | Questify; the email service (Google, ADR-112) to deliver | The same |
| 3 | Username, picture | The player's name in the ranking and on the profile | Yes | Yes | Players of the same events; the event team | Cleared |
| 4 | Year of birth | Under 13 is refused | Yes | Yes | Questify | Deleted |
| 5 | City and interests, both picked from a list | Suggesting events; choosing who gets an offer, among those who said yes to offers (13) | No | Yes | Questify | Deleted |
| 6 | Join answers the organizer asks for (full name, company, ticket number and so on) | Running that event. The join card shows who will see them before the player joins | The organizer decides; the player may not join | Yes | That event's team; other players see the full name only if the join card said so | Deleted |
| 7 | What the player does: quests, points, levels, rank, prizes, votes, quiz and survey answers, sessions, ratings, streaks, mini-game rounds | The game itself; the organizer's figures; choosing who is invited to an event by the events joined before, among those who said yes to offers (13) | Yes, while playing | Yes | The event team; players see username and points | Answers and votes are deleted; the points record stays without the player |
| 8 | Texts and photos sent for a quest | Proof of a quest; the photo wall, if the player allowed that photo and the team picked it | Only in those quests | Yes | The event team; for the wall, players of the event | Deleted; photos at the latest 365 days after the event |
| 9 | Help requests and reports. A problem report to Questify also carries phone model, system and app version, if the player sends them | Help | No | Yes | The event team or Questify; the phone's details only Questify | Deleted; otherwise 90 days after the event (Q-210) |
| 10 | Where the phone is | **Not in this version** (ADR-856). The city of row 5 is no measurement, but both stores count it as an approximate location | | | | |
| 11 | Installation number, random, made at the first start | Limits for each installation, unfair play | Yes | Yes | Questify | Cleared |
| 12 | Push address, system, language, app version | Notifications | Only if the player allows them | Yes | Questify; Apple and Google to deliver | Deleted; otherwise at sign-out or after 60 days |
| 13 | Consents: which terms and when; offers yes or no for each channel | Proof | Terms yes, offers no | Yes | Questify | Deleted (Q-095) |
| 14 | Safety records: flags, bans, blocked players, earlier usernames | Fair play and safety | | Yes | Questify; the event team for its event | Deleted; a ban carries over by the fingerprint |
| 15 | Server logs | Security | | No | Questify | They hold numbers only, no names or contacts, and are short-lived |
| 16 | **Signed-in phones**: system, model, time of sign-in | The player sees and ends sign-ins (Profile > "My account") | Yes | Yes | The player; Questify | Deleted |
| 17 | **Update check**: see Expo in section 4 | Delivering fixes and noticing a fix that breaks the start | Yes | No | Expo | It is not tied to an account |
| 18 | **Scanner figures** on Android: see Google in section 4 | Google's own quality figures | Yes, when scanning | No | Google | It is not tied to an account |

**Never collected:** payment details, contacts, the photo library, sound, the advertising ID, health data, movements, browsing, a list of other apps.

**Outside Saudi Arabia** go rows 2 (email delivery), 12 (delivery of notifications), 17 and 18. The privacy policy draft names the first two only; the lines
for the other two are in the report of the finish program and wait for the lawyer.

**Not built yet:** passes for the phones' wallets (T-801), and in the app the checks of Apple and Google that a phone is genuine (T-812). They come into every form on
the day they ship.

## 6. What became of the gaps found in November

| Gap | State on 2026-12-24 |
|---|---|
| G1 no legal, support or deletion entry in the app (Q-769) | Done: Profile > "About and privacy" (ADR-832) |
| G2 privacy manifest without data types (Q-770) | Done (ADR-832); 13 types since 2026-12-24, held by a test |
| G3 no store build settings (Q-771, Q-784) | Done: the `production` settings name our own address, `https://api.questify.nafes.com`. Open: the live server behind it (step 6) and `ascAppId` (section 3) |
| G4 Android permissions, notification icon, Firebase file (Q-772) | Permissions worked out and held by a test; icon done. Open: the Firebase file (section 3) |
| G5 ads (Q-773) | Decided "No" on 2026-11-15, on a question that left out most of what the app can show, above all paid invitations; the owner answers again (section 1) |
| G6 photos wait for their storage (Q-774) | Decided and built: a photo database of our own (ADR-839). Left is one step of the installation, which `docs/SERVER.md` tests. The forms declare photos |
| G7 location declared but switched off (Q-775) | Settled: where the phone is, version 1 cannot read (ADR-856) and no form claims. Both forms name the city a player may pick, as an approximate location |
| G8 the privacy policy does not match the app (Q-776) | Open, with the lawyer: take out phone wallets and the phone check; add NFC, Google's scanner, Expo's update service and the model of signed-in phones; fill the blanks. The line about the Android installation link is right now, because that is built |
| G9 age questions and the photo wall (Q-777) | Answered again from Apple's page of today: 13+ |
| G10 is the organizer a "third party" on Google? (Q-778) | Unchanged: declared as shared until the lawyer answers Q-043 |
| G11 small things | One Arabic word for a tag, «بطاقة NFC» (done); a reviewer's number (Q-520, step 6); "NFC Tag Reading" and "Associated Domains" must be on for the app ID in the Apple account (the build service does it when it makes the profile; check it once) |

## 7. Bringing location back

Location quests exist in the code and are switched off (ADR-856). To bring them back in a later version, say 1.1.0:

1. `apps/app/app.json`: set `enabled` of `./plugins/with-location.cjs` to `true` and raise `version`.
2. Run `node apps/app/plugins/native-record.mjs`. It writes down the new native half.
3. Make a new store build. The one setting brings back the package, both location permissions, the question in both languages, a text about movement (no player sees it; Apple
   wants it, because the package's code could read movement) and the "Precise Location" line of the privacy manifest. The tests in `apps/app/plugins` fail if one of them is
   missing.
4. Update the forms: Apple's Precise Location and Shared Location, Google's Precise location and two more purposes for Approximate location, the reviewer notes, this page. **Google also wants its
   form for precise location, with a film, from 2027-01-27**, and allows it only for "a core, persistent feature".
5. Tell the lawyer: the privacy policy's location lines come back.
6. When the version is in the stores, switch `locationQuests` on in the console.

Steps 1 to 3 were tried in a copy on 2026-12-24: exactly those five things came back and nothing else.

## 8. How this was checked, and what only a phone shows

**Checked on 2026-12-24 without a store account.** The native projects for both systems were generated from the final settings in a scratch copy, and the generated
files were compared with the forms: permissions, questions in both languages, privacy manifest, languages, links, icons, copies, shrinking, NFC, encryption.
The two tests of section 2 hold the result on every run.

**Not possible without a signed app. Look at these in step 7:**

| Look at | Where |
|---|---|
| The upload to Apple is accepted. This is where a wrong NFC setting or a missing text would show, or a doubt about the texts for the microphone and Face ID, which mostly say "never" (the answer is ready in `app-store-review-notes.md` section 6) | App Store Connect, TestFlight |
| The final list of Android permissions equals section 4, and there is no `AD_ID` | Play Console, App bundle explorer |
| Memory pages of 16 KB: supported. Code shrinking: at least 25% | The same page |
| After shrinking everything still works: scan a code, tap a tag, get a notification, stay signed in after a restart, send a photo, hear a sound | Android phone |
| Tags: read one with "Tap NFC tag", and write one in "Operator mode" > "Tools" > "Write NFC tag". Only a real iPhone shows whether the one format Apple allows is enough for both | Both phones |
| An event opens, and a scan counts, in the app without location | Both phones |
| An invitation link opens the app; the "stop messages" link opens the browser | Both phones, after the two website settings are in place |
| Icons in dark and tinted style, the notification icon, the first picture at start | Both phones |
| Xcode's privacy report equals `app-store-privacy-labels.md` | A Mac, once; not required for the upload |

## 9. Dates

The app is not in a store yet, so everything up to its first submission applies from day one.

| Date | What | State |
|---|---|---|
| 2027-01-12 | Apple: every app must have answered the two new age questions; a new app does it with its first submission | Answers ready |
| 2027-01-27 | Google: form for precise location | Not needed, location is out |
| 2027-02-01 | Google: trader status; memory pages of 16 KB for updates | Owner, step 4; ready, check on the first bundle |
| 2027-02-15 | Google: code shrinking and memory use | Shrinking on; check on the first bundle |
| 2027-03-01 | Google: a personal seller's phone and address are shown | Owner, step 1 |
| April 2027 | Apple: built with the iOS 27 kit, for iOS 15 or newer | Needs Expo 58; ours starts at iOS 16.4 |
| About August 2027 | Google: the next Android version (API 37). Expected from earlier years, not announced yet | Needs Expo 58 or later |

## 10. Sources

Read on 2026-12-24 unless another date stands beside it.

- **Apple:** [review guidelines of 2026-10-16](https://developer.apple.com/app-store/review/guidelines/),
  [App Privacy](https://developer.apple.com/app-store/app-privacy-details/),
  [age rating questions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/),
  [the two new age questions](https://developer.apple.com/news/?id=yxkh08us),
  [age checks by country](https://developer.apple.com/support/age-assurance/),
  [what an upload needs from April 2027](https://developer.apple.com/app-store/submitting/),
  [version information and its limits](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/),
  [screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/),
  [how review works: times, films, a talk with a reviewer](https://developer.apple.com/distribute/app-review/),
  [NFC formats](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.nfc.readersession.formats),
  [texts for guarded things, used or not](https://developer.apple.com/documentation/uikit/requesting-access-to-protected-resources),
  [encryption](https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption),
  [trader status in the EU](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/).
- **Google:** [App content](https://support.google.com/googleplay/android-developer/answer/9859455),
  [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469),
  [content rating](https://support.google.com/googleplay/android-developer/answer/9859655),
  [target audience](https://support.google.com/googleplay/android-developer/answer/9867159),
  [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111),
  [listing pictures](https://support.google.com/googleplay/android-developer/answer/9866151),
  [trader status](https://support.google.com/googleplay/android-developer/answer/17594752),
  [precise location](https://support.google.com/googleplay/android-developer/answer/17033915),
  [code shrinking and memory use](https://support.google.com/googleplay/android-developer/answer/19029379),
  [memory pages of 16 KB](https://developer.android.com/guide/practices/page-sizes),
  [what the camera permission implies](https://developer.android.com/guide/topics/manifest/uses-feature-element),
  [testing for personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465),
  [what ML Kit sends](https://developers.google.com/ml-kit/android-data-disclosure).
- **Expo:** [what the update service collects](https://docs.expo.dev/eas-update/store-privacy-declarations/) (page of 2026-12-04).
