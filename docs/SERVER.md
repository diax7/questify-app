# The production server

One machine in Saudi Arabia runs all of Questify, and one command, `questify`, looks after it: it installs, updates, goes back, copies the data and
brings it back. Every line may be typed again, and when something is missing it stops with a sentence that says what.

This page is for whoever buys the server, sets it up and looks after it. **You need not know servers or read code:** every line to type stands here.

- **Something is wrong right now:** the next chapter.
- **The first time:** "Talking to the server", "What to buy", "What to have ready", then the ten steps of "Setting it up".
- **A new version, or back to the one before:** [`RELEASE.md`](RELEASE.md).
- **For a developer:** the chapters from "Updates" on, and how all this was tried out, with times and numbers:
  [`ops/server/proof`](../ops/server/proof/README.md). The game's own alerts and support work are in [`RUNBOOK.md`](RUNBOOK.md).

Which server it will be, and who runs it, is still open (Q-789).

## Help, the site is down

1. Sign in to the server ("Talking to the server"). You cannot? Look at the machine on your provider's page before you do anything else:
   - **It runs.** Then it probably only does not know you here: port 22 is open for the addresses you named. Add the one you have right now to
     the firewall there (a web search for "what is my IP" shows it), and sign in. Still no way in? Restart it there.
   - **It is off.** Start it. Everything else starts by itself.
   - **It is gone for good.** "The recovery kit".
2. Type `sudo questify status`. Lines with **BAD** say what is wrong, and most of them what to type.
3. Type `sudo questify install`. It starts whatever is missing or stuck, and leaves alone what works. When it has ended, look at the site again.
4. Did it begin right after a new version? `sudo questify rollback`: the version before is back in a minute or two, and nothing is lost.
5. Still down? Call a developer and send everything that `sudo questify status` shows. It holds no passwords and nothing about players.

You cannot break anything with `status`, `check`, `install`, `backup now` and `restore <time>`, at any hour. More: "When something breaks".

## Talking to the server

A server has no screen of its own. You type to it from your computer, in the program **Terminal** (Mac) or **PowerShell** (Windows).

1. **Your key,** once on every computer you use: `ssh-keygen -t ed25519`. It asks where to keep the key (press Enter) and for a passphrase (choose
   one: whoever has the key gets in). `cat ~/.ssh/id_ed25519.pub` shows its public half, one line. That line goes to your provider when you
   order the machine; the other half never leaves your computer. If the provider makes the key and gives you a file instead, put `-i <that file>`
   behind every `ssh` and `scp` of this page (on a Mac once before that: `chmod 600 <that file>`).
2. **Go there:** `ssh ubuntu@203.0.113.10`, with the user name and the address your provider gave you. When the line ends with `$`, the server waits
   for you. `exit` leaves.
3. **Copy a line from this page, paste it, press Enter.** One line at a time; it is done when the `$` is back. Put your own words where an example
   stands (`you@example.sa`).
4. **`sudo`** in front means "as the administrator". It may ask for your password; nothing shows while you type it.
5. **Change a file:** `sudo nano <file>`. The arrow keys move, Ctrl+O and Enter save, Ctrl+X leaves.
6. **Send a file there,** from your own computer: `scp <file> ubuntu@203.0.113.10:` (the colon belongs to it). **Fetch one:**
   `scp ubuntu@203.0.113.10:<file> .` (so does the dot).
7. **The connection broke off?** The work goes on without you. Sign in and type the same line again. "Another questify command is still working"
   means: wait a few minutes.
8. **Let a second person have a key too,** or a lost computer locks everybody out: their public line goes under yours, with
   `nano ~/.ssh/authorized_keys` on the server.

## What to buy

**One machine** in Saudi Arabia with Ubuntu 24.04, processors of its own (not "shared" or "burstable"), a fast (NVMe or SSD) disk that the
provider encrypts, and one public address.

| Players at one event | Processors | Memory | Disk |
| --- | --- | --- | --- |
| 500 | 4 | 8 GB | 100 GB |
| 2,000 | 8 | 16 GB | 200 GB |
| 10,000 | 32 | 64 GB | 1 TB, and first about five copies of the API ("One copy, not two") |

These are reckoned ("How the sizes were reckoned"), not proven: the load test on the server itself decides (RELEASE.md, gate 6). You may begin
small. A virtual machine can grow later: change its size on the provider's page, start it, type `sudo questify install`.

**A second place for the copies**: a bucket of any S3-compatible store in Saudi Arabia, at another company or at least in another building, about
as big as the server's disk. Switch on versioning, keep replaced and deleted files for 14 days, and give the server a key that may not delete
old versions: then even somebody who takes over the server cannot destroy the copies.

**A mail account for alerts**, not at Google: the game's own mail goes through Google, and the alert has to arrive when that is down. Better
still, also a webhook (any `https://` address that takes a POST) that makes a phone ring.

## What to have ready

| What | Who has it | Its lines in the settings file |
| --- | --- | --- |
| Four names, see below | Whoever looks after `nafes.com` | `WEB_HOST`, `CONSOLE_HOST`, `API_HOST`, `MONITORING_HOST` |
| The mailbox that sends codes and links, and its Google key (a file) | Google Workspace, the same way as on staging | `MAIL_FROM`, `GMAIL_ACT_AS`; the file as `gmail.json` |
| The SMS account, its key and its sender name | Msegat | `MSEGAT_USERNAME`, `MSEGAT_API_KEY`, `MSEGAT_SENDER` |
| A mailbox that hears of every new sign-in of the staff | You | `SECURITY_ALERT_EMAIL` |
| The second place, its address, name and key | The company with the bucket | The five that begin with `BACKUP_S3_` |
| The mail account for alerts, and who is told | Its provider, and you | The five that begin with `ALERT_SMTP_` or `ALERT_MAIL_`, or `ALERT_WEBHOOK_URL` |
| For the phone apps; can wait, but not longer than the first store build | Apple Developer, Google Play Console, Firebase | `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256`, `APNS_…`, `fcm.json` and what else stands under "Phones" |

## Names

All lead to the server's address: ask whoever looks after `nafes.com` for four `A` records with it (and `AAAA` if the server has IPv6). The
certificates for `https` come by themselves once they do. When the server gets IPv6 later: first `sudo questify install`, then the `AAAA` records.

| Setting | Proposed name | For |
| --- | --- | --- |
| `WEB_HOST` | `questify.nafes.com` | Event pages, the organizers' dashboard, playing in the browser. Printed on every poster (ADR-838) |
| `CONSOLE_HOST` | `console.questify.nafes.com` | The staff console |
| `API_HOST` | `api.questify.nafes.com` | The phone apps. Built into every app in the stores, so it can never change (Q-784) |
| `MONITORING_HOST` | `monitoring.questify.nafes.com` | The dashboard with the numbers and alerts |

## Setting it up

Under an hour, most of it waiting.

### 1. The machine

Order it with **Ubuntu 24.04** and with your key ("Talking to the server", 1), not with a password. On the provider's page, in its firewall, open
exactly this (Docker goes around the server's own firewall):

| Port | For whom |
| --- | --- |
| 80 tcp, 443 tcp, 443 udp | Everybody |
| 22 tcp | Your own addresses only: it is your way in. From anywhere else, add that address here first |

Then sign in. Ubuntu installs its security updates by itself between 6 and 7 in the morning; with the right time zone, that is a quiet hour here:

    sudo timedatectl set-timezone Asia/Riyadh

### 2. Docker

    sudo apt-get update && sudo apt-get upgrade -y
    sudo apt-get install -y docker.io docker-compose-v2 docker-buildx git

It is done when `sudo docker version` shows a part that begins with `Server:`.

### 3. Questify

    sudo git clone https://github.com/diax7/questify-app /opt/questify
    sudo git -C /opt/questify tag --list 'release-*' | sort -V | tail -n 1

The second line shows the newest release, with its day in the name. Type it at the end of this one:

    sudo git -C /opt/questify checkout release-20270105-1

Is it from before 26 December 2026? Then have a developer make a new one first ([`RELEASE.md`](RELEASE.md), "Release, in this order"). An older
one has no `questify` command, or cannot be brought back on another machine.

### 4. The settings

    sudo /opt/questify/ops/server/questify check

The first time, this makes the settings file and lists what is missing. Then, as often as you like:

1. `sudo nano /etc/questify/settings.env`. Every line says what it is for. Fill in what you have and leave the rest empty.
2. A key file goes into a folder of its own, under the name `check` asks for. Send it to the server, then for example
   `sudo mv <file> /etc/questify/keys/gmail.json`.
3. The same `check` again. **STOP** has to be mended, **WARN** should be, **off** is a feature you do without for now.

It is done when the last line says **Ready.** `check` never shows a value. Passwords between the parts are made by the server itself.

### 5. Installing

    sudo /opt/questify/ops/server/questify install

15 to 40 minutes, most of it building the programs from the release. It is done when it says **Questify is installed**. When it says **STOPPED**,
mend what it names and type the same again: what is built stays. (A wrong key for the bucket shows only here.)

Now open `https://<WEB_HOST>/en/sign-in` on your phone: the page is there, with a lock beside its address. From now on the command is simply
`sudo questify`.

### 6. The first owner

    sudo questify first-admin you@example.sa

1. A mail arrives. Open its link, choose a password, sign in.
2. Type the same line again. It says **platform admin granted**, and where the staff console is.

(Two steps, so that a typing mistake never makes a stranger the owner.)

### 7. Who is told when something breaks

    sudo questify test-alert

It is done when the message is **in the mailbox and on the phone**, not when the command says so.

### 8. The recovery kit

    sudo questify recovery-kit questify.kit
    sudo chown $USER questify.kit

Write down the passphrase it shows: it is shown once. Fetch the file to your own computer, delete it on the server (`rm questify.kit`), and keep
the two in different places. Without them nobody can open the copies of the data when the machine is gone.

### 9. Somebody who looks from outside

A server that is down cannot tell anybody. So let a service watch it that opens a page every minute and calls you when it fails twice. Two
addresses, both must answer 200:

- `https://<API_HOST>/readyz` (the API and its database)
- `https://<WEB_HOST>/en/sign-in` (the website)

### 10. A rehearsal

Before the first real player, once through everything you may need one day. Write the minutes into `RELEASE.md`, gate 5.

    sudo questify backup now
    sudo questify restore latest
    sudo questify restore --go-live
    sudo questify status

The third asks first; type `yes`. It is done when `status` ends with **Everything is well.** With the next release, one `upgrade` and one
`rollback` as well.

## Every day

Nothing. Once a week a mail says that the copies were tried out and came back whole: **a week without it is an alarm.** Once a month, and before
every event, `sudo questify status`.

| To | Type |
| --- | --- |
| See whether all is well | `sudo questify status` |
| Put changed settings to work | `sudo questify install` (players notice nothing), then a new recovery kit |
| Install a new version, go back | `sudo questify upgrade release-…`, `sudo questify rollback` ([`RELEASE.md`](RELEASE.md)) |
| Copy everything now | `sudo questify backup now` |
| See the data as it was | `sudo questify restore "2027-01-15 14:05"` (Riyadh time), then `--go-live` or `--drop` |
| Help one of the staff | `sudo questify staff …`: wherever `RUNBOOK.md` says `node staff.cjs …` |
| Ask the database | `sudo docker exec -it questify-database-1 psql -U postgres questify` |
| Read what the API wrote | `sudo docker logs --since 1h questify-api-a-1` (or `-b-1`: `status` says which pair is live) |

What the command did is written down in `/var/log/questify/questify.log`. Never type `docker … prune` or `docker compose down` on this machine:
use the words above.

## Copies of the data

| | |
| --- | --- |
| What | Everything players and staff did, photos included. Not the live ranking (it is worked out again) and not the numbers of the dashboard |
| Every minute | The newest changes go to both places: on this machine, and the bucket |
| Every day at 4 | A copy of the whole database in both places (`BACKUP_HOUR`), kept for 30 days |
| Every week | Both places' copies are brought back into a scratch folder, every table's rows are counted, and the result is mailed |
| Locked | With two passphrases made on this machine; the store sees only locked files |
| Lost at most | **About a minute** of play, three at the worst (5 allowed, ADR-082) |
| Back within | **About 5 minutes** for a small database (an hour allowed), plus about 1 minute for each 2 GB |

`restore` never touches the live database. It brings the data back beside it, compares the rows of every table, brings the tables up to the live
version, and erases again whoever was erased since. The players notice nothing until `--go-live`, which closes the site for one to three
minutes ("busy, try again"). The database it replaces stays on the disk until you remove it; `status` says how.

Any minute of the last 30 days can be brought back, with two exceptions:

- **While the second place does not answer**, the local one goes on alone, and those minutes can only come from there. When it answers again, it gets
  a new whole copy by itself.
- **Right after `--go-live`** a new whole copy is made. Until it is done (`status`, "newest whole copy"), what happened since cannot be brought back.

**Erased people** are gone from the last copy after about 46 days: 30 days, a day or two until a newer whole copy is old enough, and the 14 days the
bucket keeps deleted files (52 with `BACKUP_FULL_DAYS=7`). A replaced database that stays on the disk holds them too, until you remove it.

**Messages** that phones got after the restored moment may come once more. An **invitation** campaign that had not finished at that moment goes on an
hour after `--go-live`: cancel in the staff console what was sent before, or people get it twice.

## Alerts

Alerts go to `ALERT_MAIL_TO` and to the webhook. `page` means now, and comes again every 4 hours; `warning` once a day; `info` once. The weekly
"restore test passed" also shows that alert mail still arrives: **a week without it is an alarm too.** The dashboard is at
`https://<MONITORING_HOST>/grafana/`, user `admin`; its password is `GF_SECURITY_ADMIN_PASSWORD` in `/etc/questify/secrets.env`. Alerts about the
game itself (slow scans, failing SMS) are in `RUNBOOK.md`, "Telemetry and alerts".

## When something breaks

Always first: `sudo questify status`. For most of what it names the same two answers help: `sudo questify install` starts whatever is missing or
stuck, and `sudo questify rollback` takes back a version that turned out bad.

| What happened | Do |
| --- | --- |
| The database is gone or broken | `sudo questify restore latest`, read the comparison, `sudo questify restore --go-live` |
| Somebody deleted or spoiled data | `sudo questify restore "<a minute before>"`. It lists what the staff did since, to be done again by hand |
| The whole machine is gone | "The recovery kit" |
| The site says "busy" | One pair is starting again, or a restore goes live. Longer than three minutes: `status` |
| The website or the API hangs | Nothing. It is ended and started again by itself, within about two minutes |
| A certificate is missing | The name does not lead here, or port 80 is closed: `sudo questify check`. When both are right, `sudo questify install`: the door asks for it again at once. Why it got none: `sudo docker logs --since 1h questify-edge-1` |

The alerts about the server itself:

### QuestifyServerChangesNotKept

A place has had no new changes for four minutes (`list`: the list of erased people was not written). The players are fine.
`sudo docker logs --tail 20 questify-keeper-1` says why.

- `local`: **these minutes would be lost with the database.** Mostly the disk: `status`.
- `second`: only the loss of the whole machine would cost them; the local place goes on alone. Is the store down, the key expired, the bucket
  full? When it answers again, it gets a new whole copy by itself. If it stays away, no new version can be installed: write
  `BACKUP_SECOND_PLACE=off` into the settings and run `sudo questify install`, until there is another one.

### QuestifyServerCopyTooOld

The last whole copy is more than 26 hours old. `sudo questify backup now` makes one and shows the reason if it cannot.

### QuestifyServerKeeperSilent

Nobody looks after the copies. `sudo questify install` starts the keeper again; `sudo docker logs --tail 50 questify-keeper-1` says why it
stopped.

### QuestifyServerRestoreTestFailed

A copy did not come back whole, the second place went away in the middle of the test, or there was no room to try. The players are fine, but do
not install a new version until this is clear.
`sudo docker logs questify-keeper-1 | grep test` names the place and the tables. Then `sudo questify backup now` and
`sudo docker exec questify-keeper-1 keeper test`. If it fails again, call a developer.

### QuestifyServerRestoreTestOverdue

No test has passed for eight days: the same two commands.

### QuestifyServerRestoreTestPassed

Good news, once a week. Nothing to do.

### QuestifyServerDiskFilling

Less than a fifth of the disk is free. Remove an old database that `status` still lists. Set `BACKUP_FULL_DAYS=7`, or a lower
`BACKUP_LOCAL_DAYS` (the second place keeps its 30 days), and run `sudo questify install`; the space comes back with the next daily copy. Or buy a
bigger disk. What needs room of its own is not begun without it: a new version 15 GB (5 GB with `IMAGES=pull`), `restore` a little more than twice
the size of the database (once, when the old one is lost), the daily copy on this machine and the weekly test as much as the database. Everything
else works, the copy in the second place too.

### QuestifyServerDiskAlmostFull

Less than a tenth is free, and a full disk stops the database. The same, today.

## The recovery kit

One locked file with everything in `/etc/questify`: settings, passwords, keys. **Make a new one after every change of the settings**, and when an
upgrade says that a password is new.

When the machine is gone:

1. **Is the old one still there? Switch it off,** on your provider's page. Two machines must never write to the same second place.
2. Take a new one and lead the four names to its address right away: it takes a while until everybody sees that. Then do steps 1 to 3 of "Setting
   it up", with the version that ran on the old one, or a newer one.
3. Send `questify.kit` there and open it. It asks for the passphrase, and says which version that was:

       sudo /opt/questify/ops/server/questify open-recovery-kit questify.kit
       sudo /opt/questify/ops/server/questify check

4. Bring the data back, read the comparison, and put it live:

       sudo /opt/questify/ops/server/questify restore latest --from second
       sudo /opt/questify/ops/server/questify restore --go-live

5. It is done when `sudo questify status` ends with **Everything is well.** Until the names lead here it warns about certificates; they come by
   themselves afterwards.

**A rehearsal, while the old machine goes on:** leave out step 1 and the names, and type only the first line of step 4. Read the comparison, then
delete the new machine: it holds every key. **Never type `--go-live` there.** Two live copies would send people their messages twice.

## Updates

**The system.** Ubuntu's security updates come by themselves. One of Docker itself starts everything again, which takes about a minute. When
`status` says that a restart waits, choose a quiet hour: `sudo reboot`. Everything comes back by itself.

**The programs Questify stands on** are pinned in the release to one exact version each, so nothing changes by itself. Once a month, and at once
when one of them closes a security hole, a developer raises them in a branch: the new version and its digest in the file below, then the
tests, a release, and `questify upgrade`. Take the newest version of the same line, at least a week old unless it closes a hole.

| Program | Today | Written in | The players notice |
| --- | --- | --- | --- |
| PostgreSQL | 17.12 | `ops/server/database/Dockerfile` (twice); also `compose.yaml` and the workflows, so the tests run on it | 5 seconds of "busy" |
| pgBackRest | 2.60 | `ops/server/database/Dockerfile` | 5 seconds of "busy" |
| Caddy | 2.11.9 | `ops/server/compose.yaml`; also `ops/monitoring/stack/Dockerfile` | 6 seconds without an answer |
| Redis | 8.12.2 | `ops/server/compose.yaml` | Nothing; the ranking is worked out again |
| Node | 22.24.0 | `Dockerfile` and `Dockerfile.web` (twice each) | Nothing |
| Prometheus, Alertmanager, Grafana | 3.17.0, 0.35.1, 13.3.4 | `ops/monitoring/stack/Dockerfile`; then `node ops/monitoring/validate.mjs` | Nothing |
| BuildKit, Cosign | 0.35.2, 3.1.7 | `ops/server/kit/versions.py` | Nothing |

- **After an update of the database, a whole copy at once**: small copies on top of one that an older PostgreSQL made are not to be trusted
  (ADR-861). The keeper sees the new version and does it by itself, in both places; wait for it before anything else (`status`, "newest whole
  copy"), or type `sudo questify backup now`.
- A new major version (PostgreSQL 18, Redis 9) is a project with a rehearsal, not an update.
- What Alpine Linux adds to the images (pgBackRest and small tools) is not pinned to one exact version: it is the newest of its line on the day an
  image is built. So two builds of one release do the same, but are not the same byte for byte.

## How the sizes were reckoned

We reckoned the busiest minute of an event, in which **everybody** finishes a quest and opens two pages, while half of them have the
event open.

- One player costs about 0.3 seconds of processor time in that minute: 0.05 for the API, 0.23 for the database, 0.02 for the door. So 500
  players need about 2.5 processors, 2,000 need 10 and 10,000 need 50. We measured on a machine that was busy with other work, where
  everything costs about twice as much; the table takes half.
- **The database is the limit, then the API.** One copy of the API uses one processor at most, which is enough for about 2,000 players in such
  a minute.
- **Finished quests alone:** one copy took 90 a second here, on the busy machine. The load tests of November had 240 from three copies, each only
  a third busy, on a quiet one (`TASKS.md`, T-804). So one copy stands between 5,000 and 14,000 in a minute. The 20,000 that one event may bring one
  day (NFR-003) take two to four copies, and 8 processors for the database alone.
- Memory goes to the database first: the kit gives it a little over half. It needs its players, scores and pages there, not its photos.
- Disk is mostly copies: `size of the database × (30 ÷ BACKUP_FULL_DAYS + 2) + 40 GB`. A photo takes about 0.7 MB. When the database passes
  10 GB, set `BACKUP_FULL_DAYS=7`. The 40 GB hold the system, the programs (4 GB for the first version, usually 0.3 GB for the next one; the
  server keeps two) and at most 12 GB for building them.

## Building or pulling, and what the server must reach

The server builds its programs from the release. It can take ready-made ones instead: `IMAGES=pull` in the settings. `.github/workflows/images.yml`
builds and signs them for every release tag that is pushed (for Intel and AMD processors), and the server refuses whatever that did not sign. Once,
after the first such release, make the four packages public (GitHub, the repository's packages, "Change visibility").

Without GitHub, a file does the same: `git bundle create questify.bundle HEAD --tags` on a developer's machine, sent to the server and cloned from
there in step 3. A newer release is a new file in the same place.

Outwards everything may stay open. If it may not, the server needs port 443 to:

- **always:** `www.msegat.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, `api.resend.com`, `api.pwnedpasswords.com`,
  `fcm.googleapis.com`, `playintegrity.googleapis.com`, `api.push.apple.com`, `acme-v02.api.letsencrypt.org` (certificates), the second place,
  and the mail server for alerts on its own port;
- **while a version is installed:** GitHub, Docker Hub, npm and Alpine Linux; with `IMAGES=pull` also `ghcr.io` and `sigstore.dev`.

## One copy, not two

One API and one web app serve everybody. A second pair only runs while a version or a setting changes. Most of the API is ready for two copies: the
background work may run twice without harm, and nothing is pushed over a standing connection. **One thing is not:** the API remembers the answers to
repeated requests in its own memory (`MemoryIdempotencyStore`, Q-762). A phone on a bad connection sends a scan twice; if the second try reached
the other copy, it would be told "already done" instead of getting its points shown again.

So before an event of more than about 2,000 players: move that memory into Redis or the database, with its `forget(scope)`, and keep reward
codes out of it (they are never stored in the open). Then give both pairs visitors in `ops/server/edge/live.caddy`. The database has
connections for two pairs; for more, raise `connections` in `ops/server/kit/machine.py`.

A few limits are counted in each copy's own memory too, so two copies let twice as much through: exports (`export-gate.ts`), pictures for one
address (`picture-limits.ts`) and cheers (`flood.ts`). That makes them looser, not wrong. A changed setting reaches the other copy up to 15
seconds later.

If the live pair ends by itself, Docker starts it again within seconds, and the door holds the visitors for up to eight.

## Another kind of server

If production should run on a platform that brings its own database and its own front door, the kit does not fit, but the images do:

- **API** (`Dockerfile`, port 3000, 1 copy) and **web** (`Dockerfile.web`, port 3000). The web reaches the API over the inside network under a
  one-word name: `API_ORIGIN=http://api:3000`.
- **PostgreSQL 17** with two databases (the game, the photos), owned by a role with `BYPASSRLS`; `DATABASE_POOL_SIZE` and 7 more
  connections for each API copy. **Redis 8** with `maxmemory-policy noeviction`.
- `node migrate.cjs --roles` and `node migrate.cjs --media --roles` once, then both without `--roles` at every version, and both with `--verify`.
- `TRUST_PROXY_HOPS` is the number of proxies that add to `X-Forwarded-For`. Too low, and a whole venue counts as one caller; too high, and
  anybody can pretend to be somebody else.
- The settings are the same list, `ops/server/settings.json`; `pnpm infra settings production` checks a hosting file against it.
- Copies, the weekly test and the server's alerts are then the platform's work, and have to be proven there.
