# Lantern Trail design guide

**The idea: an event is a trail of lanterns, and every quest you finish lights one.** What a player sees, hears and feels serves that idea. Organizers build the
trail; the Questify team keeps the lanterns lit. This guide is the design source of truth (ADR-843, ADR-844).

## Rules for every screen

1. **One picture, one meaning.** Every concept has its own picture in the art registry (`apps/app/src/art/registry.ts`), used wherever the concept appears and nowhere else.
   Screens never load an image file directly.
2. **One moment, one action.** Each screen has one thing that comes alive and one obvious next step. The rest is calm paper.
3. **No dead ends.** Loading, empty, error, offline, locked, ended and not-allowed are designed states: a picture, a short title, one action. No sentences that explain
   the interface (ADR-370).
4. **Motion tells the truth.** Numbers, ranks and rewards move only after the server confirms them. Reduced motion shows the same result at once.
5. **One skeleton.** One header, one page padding, one list row, one sheet, one empty state, one celebration, everywhere.
6. **Arabic mirrors English** in height, alignment and weight. Only maps, codes, logos and media controls keep their direction.

## Signs that never change their meaning

| Sign | It says | Never |
| --- | --- | --- |
| Hourglass, with "Until 00:57" («حتى 00:57») | from when or until when something can be done | how long it takes |
| Clock, with "5 min" («5 دقائق») | how long it takes | until when |
| Check mark on a quest, a prize or a scan | the server has counted it | sent, allowed, waiting |
| Triangle, in amber | look again: this was not counted, or not now | done |
| Letter with a feather | an answer in words | a photo; that has the pinned print (`photo`) |
| "×2" | double points | "2×", in no language |
| Lit lantern | yours, finished, or live | decoration |

## Signature moments

| Moment | What happens |
| --- | --- |
| Arrival | The invitation opens like a gate; the welcome points land in the wallet |
| The trail (Quests) | A winding path of lantern stops. Finished stops glow and carry their seal, the next one breathes with the fennec beside it, locked ones are dim. Categories are stages. A plain list is one tap away |
| The seal (quest done) | Stamp, light, points fly to the wallet, the rank change, the next stop |
| The climb (Ranking) | The podium rises, rows settle, your own row is always in sight |
| The souk (Rewards) | A stall for each kind of prize under its own painted cloth, how close you are, reserve, a pass that slides out like a ticket |
| The map | Pins drop in, the chosen one lifts. A reference without routes (FR-825) |
| The story (after the event) | A short swipeable recap made to be shared |

The fennec guide appears at arrivals, empty states, errors and celebrations, never on a screen where someone is working. It breathes, blinks and waves
(`Guide` in the app and in `apps/web/src/ui`). Its face is kind, also when something went wrong. A pose that is drawn again needs new closed eyes (`lids-<pose>`, placed by `packages/shared/src/design/guide.ts`).

## For each role

A guest should see a destination, its value and one way to play. A returning player can scan in one tap or return to an earned seal. A staff member should be able to identify a person and the current operation immediately. Keep dense content on plain surfaces. Keep the illustrated world for moments of choice and recognition.

## Shared roles

| Purpose | Design decision | Where to change it |
| --- | --- | --- |
| Identity | Eight-point star, dark ink, warm paper, pale raised surface, palm-green action, brass for value | `packages/shared/src/design/expedition.ts` |
| Organizer accent | Use the validated primary action and paired foreground for Scan and primary controls | `packages/shared/src/design/adventure.ts`, app theme provider and web preview |
| Type | Fraunces for short headings, DM Sans for text, Noto Arabic shaping for both roles | `apps/app/src/theme` and the web language layout |
| Touch | A primary action has a 48-point minimum. Keep the space around small details inside the target. Fit insets around the raised scanner. | `Controls`, `Dock`, `ScanButton`, `Sheet` |
| Motion | Small press displacement, short arrival, 540 ms seal turn. The final state works immediately. A reduced-motion turn changes face directly. | `Highlights`, `motion`, `TrailSeal` |
| Feedback | Display the exact result. Sound is optional and starts muted (it is on by default only for an operator at work). Preserve the typed code and its idempotency key across a network retry. | `QuestSheet`, `QuestOutcome`, `platform/sound` |
| Long content | Allow wraps and vertical scrolling. Keep form actions visible around the keyboard. Use two columns on wide event Home. | `Screen`, `Arrival`, `Adventure`, `Sheet` |
| Language | Use simple direct Arabic, Western digits and a stable direction for codes. Mirror event labels and actions. Leave physical maps and drawings intact. | shared message catalog, `TermsScope` and event layout |
| Operations | Prioritize the queue, scope, status, labels and confirmation. Give every icon a name or adjacent text and preserve keyboard focus. | `apps/web/src/ui`, shared styles and page components |

## Sounds

Our own, made in code (`scripts/app-sounds.mjs`): an oud-like string, a small brass bell, a frame drum, wood. Each says one thing, and only what the server has confirmed gets one of the bright ones.

| Cue | It says | Where |
| --- | --- | --- |
| `tap` | touched | buttons, tabs |
| `turn` | something turned or was switched on | the back of a seal, a page of the story, a switch |
| `win` | this is yours | a seal, a stamp or a medal lands (`Stamp` plays it itself) |
| `coins` | your points arrived | the coins drop into the purse |
| `light` | the way is lit | a lantern on the trail catches light, the town lights up |
| `level` | bigger than one quest | a level, a stage, a set completed, everybody's goal, first place |
| `pass` | yes (for an operator) | a green result at a station or a door |
| `warn` | not yet, or look again | a wrong code, an amber result, a wait |
| `error` | no | a red result |

One moment has at most two sounds, never on top of each other: `win` on the seal, then `coins` or `light` or `level`. A sound never carries a meaning alone; the screen says it too.

## Building the next screen

1. Decide the role and capability before presenting the action. Enforce the permission in the API. Use a server response for every score, reservation, deadline and receipt.
2. Use the existing screen shell, action and modal components. Show which event is active. Account for empty data, slow requests, failure, retry, cancelled edits and history after a reload.
3. Add both language strings together. Use event terms for configurable labels. Check 320 and 390 wide, a tablet and desktop, long names, zoom, keyboard and reduced motion. Check the same path in a signed build before release.
4. For a new quest, extend the shared registry and its server validation, entry renderer, journal art and tests. Put the feature switch in the shared player projection. Verify a direct link after disabling it. The organizer preview must use the same projection.
5. For a new role, start with server scope and denial tests. Then give that role its own menu and landing route within the shell. For a removable module, test the disabled event, owned data and older saved layouts before removing keys. Keep a safe destination on links from older clients.

## Brand boundary

A private Meridian trial changed the name, mark and palette through the shared identity file. Check the sign-in page, event dashboard, inner quest management and player. Native launcher files, store metadata, legal wording, domain names, built illustration set and fixed paper highlights still need explicit review. Branding grants no additional organizational access. It cannot provide tenant isolation.
