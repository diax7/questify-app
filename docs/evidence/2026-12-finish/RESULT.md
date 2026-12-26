# The last round of the finish program (T-824): results

What is checked and how is planned in `docs/plans/2026-12-24-finish-program.md`. Logs and pictures stay on the working machine; this page keeps
the date, the commit and what came out.

## Candidate `f9bdc59a` (26 December 2026)

After two walks through the whole product as a player and as an organizer (15 places where a person got stuck, all repaired but three that are kept on purpose), an
independent review of those repairs (92 of 100, its one major finding repaired) and migration 0274.

| Check | Where | Result |
| --- | --- | --- |
| Browser suite, desktop and phone, eight parts | GitHub, `check/all5`, at `401d4738` | 631 passed, none failed. Since then only the order of a list of pictures and documents changed |
| Unit and database tests, lint, types, format, alert rules | GitHub, `check/u18`, at `401d4738` | 23,133 passed; one red test, the order of that list, repaired in `f9bdc59a`, on which the whole runs once more (`check/u19`) |
| The Android app on an emulator (Android 14): player in Arabic and in English, 104 pictures | GitHub, `check/w16` | signed in, no crash, no "not responding" |

## Candidate `4963dc0a` (25 and 26 December 2026)

| Check | Where | Result |
| --- | --- | --- |
| Unit and database tests, lint, types, format, alert rules | GitHub, `check/u16` | 23,071 passed, 27 skipped by their own rule. `ops/server/kit.test.ts` and `compose.test.ts` read the workflow files, which a check branch does not have: run here, 80 of 80 |
| Browser suite, desktop and phone, eight parts | GitHub, `check/all3` | 631 passed, none failed, 33 skipped by their own rule |
| Secrets in the new commits, attribution lines, packages with known holes | here | none, none, none |
| The Android app on an emulator (Android 14): player in Arabic, staff in English, 70 pictures | GitHub, `check/w15`, at `4eccf370` (the app is the same) | no crash, no "not responding"; every picture looked at in small |
| The engines of Safari and Firefox on every page | GitHub, `en1`, `en2`, at `1a4839bc` and `0745642f` | measures as in Chrome; one page error found and repaired |
| Independent review of the last code changes | `reports/app-close.md` | 94 of 100, no blocker, no major finding; its small findings are repaired or in `FOLLOWUPS.md` |

The run before it (`all2`, at `4eccf370`) had one red test: after a refused save the focus was pulled out of the box somebody had gone on to. It was a fault of
the page, not of the test, and is repaired in `3595d801`.

## Not checked yet

- A real iPhone, a real Mac, and the iPhone app: they need a Mac or the owner's phones.
- On a real Android phone: the brightness of My QR, push, NFC, vibration, sound.
- The largest load on the server the product will run on: there is none yet.
