# Guided setup

> Ten questions that lead an organizer through a new event (T-605, FR-1751 to FR-1757, FR-1846, ADR-390). Requirements: [`SRS.md`](../SRS.md).

## 1. What it is for

An organizer who starts from an empty dashboard does not know what is possible. The guided setup shows every option once, in order, with the real forms. It is not in the
event's menu (ADR-853): it opens from the menu of the event's first page, and "Explain this" in a page's menu opens the step that belongs to it.

## 2. Rules

1. **Every step can be skipped, and the whole setup too.** What is skipped keeps its default.
2. **A step holds the forms and switches the event's pages have.** A choice is saved by the same operation as there and can be changed there. The setup itself stores only its progress.
3. **It resumes** at the step where it was left, on any device (FR-1754). Finished or skipped, it can be run again; what was decided stays marked.
4. **A step opened by "Explain this" stands alone** (FR-1756). "Done" leads back to the page, and the progress is not touched.
5. **What is not saved asks before it is dropped.**
6. **An add-on that is not included** says so and can be asked for. It has no switch.
7. **The words are texts in the console** (FR-1757), so they change without a release.
8. **It is not an AI.** An assistant that builds an event is a later idea (ADR-060).

## 3. The steps

| # | Step | What it holds |
| --- | --- | --- |
| 1 | Basics and access | A template for an empty draft, and the event's details |
| 2 | Join rules | Who may join, the ways to join, the questions on the join form |
| 3 | Quests | The switches for the kinds of quests, flash quests, double points, community goals and ratings; the way to the quests |
| 4 | Rewards | The shop's switch; the ways to rewards and prizes |
| 5 | Sponsors | The way to the sponsors |
| 6 | Operators and screens | The big screen, the help desk's switch, the way to the operators |
| 7 | Home and look | A style, the switches for ranking, agenda and maps, the ways to layout and preview |
| 8 | Messages | Which notifications start on, the way to announcements |
| 9 | Add-ons and activation | Asking Questify to open the event, and for add-ons |
| 10 | Rehearse and review | Before the start: what is still missing and the code to try the event with. Always: what became of each step |
