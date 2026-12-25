# Google Play Console: sign-in details, testing and the first release

Where: Play Console > the app > Monitor and improve > Policy and programs > App content > Sign-in details. Brought up to date 2026-12-24 for version 1.0.1. The values in `{{ }}` are those of
`app-store-review-notes.md` section 0: the **same** number, the **same** six digits and the same window for both stores. Google can take up to 7 days, so open the window for 30.

**Changed since November:** location is gone; the instructions are split into four short sets; the notification icon and the store build settings exist now.

## 1. Sign-in details

Choose that parts of the app are restricted, then **+ Add new instructions** four times (Google allows five). User name and password are the same in every set: `{{REVIEWER_PHONE}}` and
`{{REVIEWER_CODE}}`. Paste the text into "Any other instructions". Each text is shorter than 500 characters, so it fits whatever the box allows.

**Set 1, name: `1 Sign in and join`**

```text max 500 characters
No SMS is needed. 1) Choose a language, tap "Skip", then "Sign in". 2) Mobile number: the user name above; accept the terms. 3) Code: the password above (6 digits). It works for this number and the demo event only, until {{WINDOW_END}}. 4) On "Home" type {{JOIN_CODE}} in "Event code or link", then "Open" and "Join". The event, its players and prizes are fictional. Nothing is sold; no ad network, no tracking.
```

**Set 2, name: `2 Quests without printed codes`**

```text max 500 characters
After set 1: "Scan" > "Pick a code (review only)" lists the codes of the event; picking one counts as a scan. "Quests" has one of every kind: codes, answers, vote, quiz, survey, share, stamp card, four mini-games, and NFC (its QR code works too). "Rewards" > "Reserve" uses points for a fictional prize. Only scanning and photo quests need the camera; everything else works without any permission. The app never asks for the location.
```

**Set 3, name: `3 Event staff, same account`**

```text max 500 characters
"Operator mode" on "Home" is the staff side of the demo event: review answers, hand over prizes, award points, write an NFC tag. One quest uses a code that changes on a screen: open {{WEB_ORIGIN}}/en/station on a computer, then "Operator mode" > "Tools" > "Pair a device", scan the computer and choose the quest. The computer then shows the code to scan.
```

**Set 4, name: `4 Delete the account`**

```text max 500 characters
Please do this last. "Profile" > "My account" > "Delete account", confirmed with the same 6 digits. Signing in again makes a new account. Without the app: {{WEB_ORIGIN}}/en/delete-account. Questions: {{CONTACT_EMAIL}}
```

## 2. If Google asks

| Question | Answer |
|---|---|
| Why the camera? | To scan the codes of an event and to take photos the player chooses to send. It is asked when the scanner or the camera opens; codes are read on the phone |
| Why notifications? | News of the event, places in the ranking and prizes to collect. Asked after joining an event; "no" changes nothing else |
| Why NFC? | To read a tag at a stand after a tap in the app. The printed code always works too. The event's staff can also write a tag |
| Why an approximate location in Data safety, without the permission? | It is the city a player may pick from a list in the profile. The app never reads where the phone is |
| Why `BIND_GET_INSTALL_REFERRER_SERVICE`? | To open the event whose invitation link led to the installation. Read once |
| Why the badge permissions of phone makers? | A library asks for them to show the number on the app's icon |
| What runs in the background? | Nothing but receiving notifications |
| Does the app load code from elsewhere? | Only fixes to its own JavaScript, which Google allows; never native code or a new permission (STORE_COMPLIANCE 2.12) |
| Contests? | Free, no luck, official rules inside the app; the organizer gives the prizes |
| Is it for children? | No. 13 and older; the year of birth is asked and younger people are refused |

## 3. Deleting an account

- The address goes into the Data safety form: `{{WEB_ORIGIN}}/en/delete-account`. The page names Questify as the listing does and works without the app.
- The privacy policy must say what stays and why: the points record without the player, final results without the name, proof of prizes handed over, and the one-way fingerprint. The times are blank until the
  lawyer fills them (Q-075).

## 4. Tests before the release

1. **Internal test**, first of all: up to 100 people by email, available within minutes. The settings of the store build already point to this track, as a draft.
2. **Closed test**, only for a personal account opened after 2023-11-13: at least 12 people who stay in the test for 14 days without a break, then the request for production, which takes about a week. A company
   account skips this step. The testers use their own numbers and real SMS, not the reviewer's.
3. **Production**, by hand in Play Console. A first release always goes to everyone at once; from the second one on you can start with a part of the users.

## 5. The first bundle: look at these

App bundle explorer (Test and release). Whatever differs from this list goes back to the engineer before anyone installs the app.

| What | Must be |
|---|---|
| App ID | `app.questify.mobile`, fixed for good from the first upload |
| Android versions | From 9 (API 28) on; built for 16 (API 36) |
| Memory pages of 16 KB | Supported |
| Code shrinking | On; at least 25% smaller than without |
| Permissions | Those of `README.md` section 4, nothing more; no `AD_ID` |
| Languages | Arabic and English |
| Signing | Google keeps the signing key (Play App Signing). Copy its SHA-256 fingerprint for the website (`README.md` section 3) |
| Notifications | They arrive. For that the Firebase file must be in the app: it is **still missing**, and without it Android gets no notification at all |
| Notification icon | The white lantern, not a grey square |

## 6. Release notes

| Field | Limit | English | Arabic |
|---|---|---|---|
| Release notes | 500 characters | `First release. Join an event with its code, finish quests, climb the ranking and trade your points for prizes.` | `الإصدار الأول. انضم إلى فعالية برمزها، وأكمل المهام، وتقدّم في الترتيب، واستبدل نقاطك بجوائز.` |
