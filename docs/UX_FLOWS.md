# UX flows

> Who uses which screens, and the rules they share. The screens themselves are described in the pages below; how they look and move is in
> [`LANTERN_TRAIL.md`](design/LANTERN_TRAIL.md).

| Part | Page | Covers |
|---|---|---|
| Player app | [`PLAYER.md`](ux/PLAYER.md) | From a poster to the first points, the screens of an event, quests by type, rewards, Questify home |
| Operator mode | [`OPERATOR_MODE.md`](ux/OPERATOR_MODE.md) | Becoming an operator, the scanner, the prize desk, the inbox, tools |
| Dashboard and console | [`DASHBOARD_AND_CONSOLE.md`](ux/DASHBOARD_AND_CONSOLE.md) | The organizer's and Questify's pages, and which actions ask first |
| Guided setup | [`ONBOARDING_WIZARD.md`](ux/ONBOARDING_WIZARD.md) | The ten steps that lead through a new event |

## Rules for every screen

- One main action. No sentences that explain the interface (ADR-370).
- Loading, empty, failed, locked, ended and not allowed are designed states with a way on (ADR-844).
- The app is online-only (ADR-029). An error says why and offers a way to try again. Nothing is shown as done before the server confirmed it.
- What takes something away is red, says what it takes, and asks once (ADR-063, ADR-853).
- Arabic and English have equal weight; Arabic mirrors. Digits are 0 to 9 (ADR-018).
- The event's own words are written {currency}, {player}, {operator}, {quest} and {category} (ADR-058). Everything else follows [`ARABIC_GLOSSARY.md`](design/ARABIC_GLOSSARY.md).
