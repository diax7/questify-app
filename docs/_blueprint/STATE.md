# Where Questify stands

> One page, under 80 lines. Replace what is out of date, never append. The story of the work is in the commits and in
> `../archive/state-log-2026.md`.

## Now (2026-12-24)

- **Work:** the finish program (ADR-844, [plan](../plans/2026-12-24-finish-program.md)) on branch `questify/expedition`. Nothing on it is
  pushed, merged, deployed or sent to a store until the owner says so.
- **Live:** staging only, synthetic data, built from `main` (`e43e61c2`): `https://questify.nafes.com`, `https://console.questify.nafes.com`.
- **Production:** does not exist. It will run on another server, not chosen yet (Q-789): [`../SERVER.md`](../SERVER.md), then
  [`../RELEASE.md`](../RELEASE.md).
- **Decided 2026-12-24:** the repository stays public; one iPhone and one Android phone are ready for tests.
- **Newest deployed migration:** 0203. The branch has newer ones (0204 and up); each builder has its own range of numbers.
- **Database:** PostgreSQL 17.12 for tests, previews and production (ADR-861).
- **Try it:** `node scripts/preview-expedition.mjs --build --journal`, then `http://localhost:3298/play`, event code `LANTERN`.

## Open

[Tasks](../TASKS.md) · [questions](../OPEN_QUESTIONS.md) · [small findings](../FOLLOWUPS.md)

## Waiting for the owner

| What | Holds up | Where |
| --- | --- | --- |
| Yes to push the branch, and a GitHub sign-in that may change workflows | The only copy off this server, and every check on GitHub | `../RELEASE.md` |
| Yes to `api.questify.nafes.com` as the API's address | Store builds: every phone carries it | Q-784 |
| Staging's new address; `questify.nafes.com` moves to production | Posters, both stores | ADR-838 |
| Yes to playing in the browser on production (`PLAYER_WEB_SESSION`) | Players without the app | ADR-818, ADR-822 |
| Which server, who runs it, a second place for the copies ("later") | Production, the first real player | Q-789, T-019 |
| Who is called, by phone and email, and an outside watcher | The first event | Q-584 |
| Yes to take pictures that do not belong to Questify out of the repository | They are public until then | QD-06 |
| Store accounts: the company's or a person's, which countries, the answer on advertising, company number, push keys ("later") | Store builds | T-806, `../store/README.md` section 1 |
| Legal name, address and contacts ("later") | Both stores | T-807 |
| What costs an organizer extra (only the big screen is locked today) | The first offer | `../BUSINESS_MODEL.md` |
