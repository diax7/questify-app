# Release

One page: what must be true before a release, the order, and what to do for each kind of failure. How the production server works
is in [`SERVER.md`](SERVER.md); everything else is in [`RUNBOOK.md`](RUNBOOK.md).

## Environments

| | Staging | Production |
| --- | --- | --- |
| For | Rehearsal, made-up data only | Real players |
| Runs on | CranL, `ops/cranl/staging.json` | Our own server in Saudi Arabia, not chosen yet (Q-789), set up with the kit in `ops/server` |
| Address | today still `questify.nafes.com`, `console.questify.nafes.com` (below); from production's first day `staging.questify.nafes.com`, `console.staging.questify.nafes.com` | `questify.nafes.com`, `console.questify.nafes.com`, `api.questify.nafes.com` |
| Settings are checked by | `pnpm infra settings staging` | `sudo questify check` |
| App build | `preview`, `demo-ios`, channel `demo` | `production`, channel `production` |
| Who may deploy | The coordinator | The coordinator, after the owner says yes to that release |

`questify.nafes.com` is printed on every poster and named in both stores (ADR-838). It moves from staging to production once, before the
first poster.

## The owner's test on staging (since 25 December 2026)

The owner tests on staging as organizer, admin and player while the work goes on (`docs/INBOX.md`, 25 December). Until that ends:

- **Nobody restarts it, changes its database or its data without the owner's word.** Prepare the next version, say in plain words what is new
  and that open forms lose what was typed, wait for the yes, then deploy. On the first day a change of the database signed the owner out.
- **Two databases stand on one server.** `questify_test1` is the live one: the example world (`scripts/demo/staging-world.mjs`; players with
  `.test` addresses, code LANTERN) and what the owner made. `questify_db` is the state of before 25 December, brought to 0259 and kept beside
  it. `connect` of `deploy-staging.py` points at `questify_db`: a migration of the live one needs the same address with `/questify_test1`.
- **`main` on GitHub is an upload, not the branch.** The token here may not change files under `.github/workflows`, so each upload is one
  commit on top of `main` with the branch's tree and the workflows `main` has. The branch's own workflow files wait for that permission.
- **The key of CranL** on this machine reaches the three Questify apps and two databases and nothing else; a command in the API's container is at
  most 4,000 characters long.
- The Android app of that day is the build `3b8a2796` (profile `preview`, version 1.0.1). Screens and words reach it by `eas update --channel
  demo`, from a commit in which `app.json` still says 1.0.1; since the afternoon of that day it opens links itself (`ANDROID_CERT_SHA256` of the web app).
- **Versions so far:** `release-20261225-1` (12:02, migrations to 0259), `release-20261225-2` (15:59, 0260; the app's screens at 16:02). A migration a version
  on staging holds is frozen, comments included. The tags stand on the branch's commits, on this machine only.

## A version

- A version is a git tag, `release-YYYYMMDD-N`, on one commit. It never moves: the server refuses a tag that stands on another commit
  than before. `/healthz` shows the commit that is running.
- The server builds the images itself from the tag (`IMAGES=build`), or pulls the ones GitHub built (`IMAGES=pull`):
  `.github/workflows/images.yml` runs on such a tag only, signs what it makes, and the server refuses an image without that signature.
- The first release for our own server has to be made after 25 December 2026, 14:53 (`473ab87d`). With an older one nobody could bring Questify
  back on another machine.

## Gate: all true, each with a date and a name

| # | True | Who | Proof |
| --- | --- | --- | --- |
| 1 | `CI` and `Full checks` are green on this commit | Coordinator | the two run links |
| 2 | `questify status` says everything is well, and its weekly restore test passed | Coordinator | the page it printed |
| 3 | The copies also go to a second place, away from the server (T-019) | Owner, then coordinator | place and date |
| 4 | An alert fired on purpose reached a person's phone (`questify test-alert`), and the outside watcher too | Owner | time sent, time seen |
| 5 | Going back was rehearsed on the production server: `questify rollback`, and a restore put live | Coordinator | minutes each took |
| 6 | Load test at the launch size (T-804), on that server | Coordinator | report |
| 7 | Penetration test closed or accepted in writing (T-809) | Owner | letter |
| 8 | Legal texts have no `{{PLACEHOLDERS}}` left (T-807) | Owner | page links |
| 9 | Push checklist passes on one iPhone and one Android phone (`RUNBOOK.md`, "Push go-live checklist") | Coordinator, owner's phones | build numbers |
| 10 | The store build talks to the production API (`EXPO_PUBLIC_API_URL` in `apps/app/eas.json`, Q-784) | Coordinator | the build's own `/healthz` |

Rows 2 to 6 need the server, so they are done once it stands, and rows 1 and 2 again for every release.

## Release, in this order

1. `pnpm format:check && pnpm lint && pnpm lint:limits && pnpm typecheck`, then the secret scan over `origin/main..HEAD`. Push. Wait for
   green.
2. **Staging.** With a new migration: `scripts/cranl/deploy-staging-gated.sh <newest migration>`; without one, the steps in `RUNBOOK.md`,
   "Database and deploy". Play one round.
3. **The tag.** `git tag release-YYYYMMDD-N <commit> && git push origin release-YYYYMMDD-N`. As long as `main` is an upload (above),
   `<commit>` is that upload, `origin/main`: the branch's own commits are not on GitHub, and our server can only take what is there. With
   `IMAGES=pull` on the server, wait until the workflow `Images` is green (about 15 minutes); that works once the workflow is on GitHub too.
4. **Production.** On the server, at a quiet hour and never during an event (once there are many players, a migration may close a table for
   minutes: 0213 took three with 100,000): `sudo questify upgrade release-YYYYMMDD-N`. It does the rest by itself and says each step:
   - builds or pulls the images, and stops here when the version before could not work with the new tables (see "Going back");
   - copies the database, and prints the command that would bring back the data of this very moment;
   - runs the migrations, starts the new version beside the old one, and asks it six questions before any visitor is sent there;
   - sends the visitors over, watches for 100 seconds, and **goes back by itself** when pages fail or the program ends;
   - lets the old version finish what it has in hand, then stops it.
5. `sudo questify status`. Open `/en/sign-in`, `/ar/sign-in` and `/play`. Watch the dashboard for 30 minutes.
6. **The app.** JavaScript only goes by update (`RUNBOOK.md`, "Over-the-air updates"); native changes need a build and a new `version`. When
   an older app cannot read what the new API answers, raise `MIN_APP_VERSION`, but only when both stores offer the new app and the new website is
   live: older ones are then asked to update. It stands at 1.0.1, because the build 1.0.0 cannot read three of today's answers.

Players notice nothing, with one exception: a release that brings a new PostgreSQL or a new Caddy interrupts the site for some
seconds (5 and 6 when we tried it).

## Going back

Tables are never changed back. So the first question is whether the version before can live with the new ones:

- **Most migrations add something**, and an older version does not mind. Then going back takes a minute or two and loses nothing.
- **One that takes something away, renames it or makes a rule stricter is one-way**: an older version cannot work with it. It says so itself,
  with a line that starts with `-- one-way: ` and the reason. Whoever writes the migration writes that line, and the review checks it against
  every older version, because production may skip some. `questify upgrade` refuses such a version until a person adds `--one-way`.
- **When only a few rare calls of the team would fail** until the new version is back, it gets no such line, because then going back is still the
  better way. Its deploy steps in `RUNBOOK.md` name those calls (0242 is one: inviting an owner, removing a member, accepting an invite).
- **Was `MIN_APP_VERSION` raised since that version?** Lower it again first, or its website turns away everybody who plays in the browser.
- After a one-way migration `questify rollback` refuses, and prints the only way that is left: the old version together with its own data, both
  as they were just before the change. **Whatever was done since is lost.**

      sudo questify restore "2027-01-15 04:12:09" --version-before
      sudo questify restore --go-live

Every copy of the data knows which versions can work with it. So a restore after a rollback goes as usual, and one that cannot go stops and
says what to do instead. On staging the one-way migrations are 0155, 0164, 0167 and 0199, from before the mark existed.

| What broke | On production | On staging | Time |
| --- | --- | --- | --- |
| The upgrade itself | Nothing: it went back and says why. Mend it, make a new tag | | |
| The API or the website, some time later | `sudo questify rollback` | `deploy-staging.py rollback-api` or `rollback-web` | a minute or two |
| The same, after a one-way migration | Mend it and release again. Only when that cannot wait: the two commands `questify rollback` prints, which lose everything since | the same | a build, or about 5 minutes |
| Data is wrong or gone | `sudo questify restore "2027-01-15 14:05"`, look at the comparison it prints, then `--go-live` | `RUNBOOK.md`, "Database and deploy" | about 5 minutes, more with many photos |
| The database's disk is gone | `sudo questify restore latest`, then `--go-live` | | the same |
| The whole server is gone | A new one, with the recovery kit: `SERVER.md`, "The recovery kit" | | under an hour |
| App, JavaScript | `eas update:republish --group <previous group id>` (`RUNBOOK.md`) | the same | next start of the app |
| App, native | Pause the phased release (App Store) or halt the rollout (Google Play), then ship a new build | | hours |

After a restore, whoever was erased since that moment is erased again by the command itself, before anybody can see the old data.

After any of these: one line in `RUNBOOK.md` under the alert that fired, and the time from alert to healthy.
