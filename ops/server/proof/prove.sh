#!/bin/bash
# The proof of the `questify` command: an empty machine, a made-up outside world, people, a disaster, new versions, broken versions,
# and a second machine that takes over. README.md beside this file says what it shows and what came out last time.
#
#   export PROOF_FOLDER=/some/empty/folder        plays the machine: /etc/questify, /var/lib/questify and the rest are made in it
#   ops/server/proof/prove.sh all                 every part in its order; most of the time goes into building
#   ops/server/proof/prove.sh world releases      some parts
#   ops/server/proof/prove.sh away                takes the containers, networks, volumes and images away again, by name
#
# It proves what is committed. It needs Docker, Node 22, openssl, and 15 GB of disk. Everything it makes is called qx-ops-…, it uses the
# ports 8480, 8481 and 8443 of 127.0.0.1, and the containers have no way to the internet: every provider is pretended (world.mjs).
# PROOF_OUTSIDE=1 opens 8480 and 8443 on every address of this machine, past its firewall: the part `door` can then show that a visitor's
# own address reaches the API. Only on a machine nobody can reach from outside.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
REPOSITORY=$(cd "$HERE/../../.." && pwd)
export PROOF_FOLDER=${PROOF_FOLDER:?is not set: the empty folder that plays the machine}
W=$PROOF_FOLDER
CLONE=$W/opt/questify
LOGS=$W/proof
NODE=$(sed -n 's/^FROM \(node:[^ ]*\)$/\1/p' "$REPOSITORY/Dockerfile" | head -n 1)
BUILDKIT=$(sed -n 's/^BUILDKIT = "\(.*\)"$/\1/p' "$HERE/../kit/versions.py")
S3=versity/versitygw@sha256:6c597c8e9f7aa4ea25ebc1c414349949d1b385a08eac84705e1ec2a876bb8158
REGISTRY=registry:3@sha256:b16f50434f3fc0f545c4b340b166b0d80f229c027859729bff1407396d006586
# Where the visitors find it: the machine itself, or the second one.
AT=127.0.0.1 PORT=8443
mkdir -p "$LOGS" "$W/world"
[ -s "$LOGS/day" ] || date +%Y%m%d >"$LOGS/day"
FIRST=release-$(cat "$LOGS/day")-1 SECOND=release-$(cat "$LOGS/day")-2 DEAF=release-$(cat "$LOGS/day")-3 SICK=release-$(cat "$LOGS/day")-4
ONE_WAY=release-$(cat "$LOGS/day")-5

# shellcheck source=ops/server/proof/lib.sh
. "$HERE/lib.sh"

# ---- the parts ----------------------------------------------------------------------------------------------------------

sign() { # NAME subjectAltName
  openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=$1" -keyout "$1.key" -out "$1.csr"
  openssl x509 -req -in "$1.csr" -CA ca.crt -CAkey ca.key -CAcreateserial -days 30 -out "$1.crt" -extfile <(printf 'subjectAltName=%s' "$2")
}
PROVIDERS="oauth2.googleapis.com gmail.googleapis.com api.resend.com www.msegat.com api.pwnedpasswords.com hooks.example.test smtp.example.test"

world() {
  say "The outside world, pretended, on a network without a way out"
  cd "$W/world" || exit 1
  # shellcheck disable=SC2129 # what follows writes to the same file, with other words between
  {
    openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 30 -subj "/CN=Questify proof CA" -keyout ca.key -out ca.crt
    sign world "$(for name in $PROVIDERS s3.example.test; do printf 'DNS:%s,' "$name"; done | sed 's/,$//')"
    sign site DNS:play.example.test,DNS:console.example.test,DNS:api.example.test,DNS:monitoring.example.test
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out gmail.pem
    mkdir -p "$W/docker/buildx/instances"
    # The building gives way to whatever else runs on this machine: half of its processors, and no more memory than on a small server.
    printf '[worker.oci]\n  gc = true\n  maxUsedSpace = "5GB"\n' >"$W/buildkitd.toml"
    docker buildx inspect qx-ops ||
      docker buildx create --name qx-ops --driver docker-container --driver-opt "image=$BUILDKIT" \
        --driver-opt "cpu-shares=256,cpuset-cpus=0-$((($(nproc) - 1) / 2)),memory=5g,memory-swap=5g" --buildkitd-config "$W/buildkitd.toml"
    cp "${DOCKER_CONFIG:-$HOME/.docker}/buildx/instances/qx-ops" "$W/docker/buildx/instances/"
    chmod 0644 ./*.key
    cp "$HERE/world.mjs" world.mjs
    : >inbox.jsonl
    docker build --quiet --tag qx-ops-machine - <"$HERE/machine.Dockerfile"
    docker network create --internal --subnet 10.213.0.0/24 qx-ops-world
    docker volume create qx-ops-s3
  } >>"$LOGS/details.log" 2>&1
  # shellcheck disable=SC2046,SC2086 # one word for each alias
  docker run -d --name qx-ops-world --network qx-ops-world --ip 10.213.0.10 $(printf -- '--network-alias %s ' $PROVIDERS) --memory 128m \
    -v "$W/world:/world" "$NODE" node /world/world.mjs /world >>"$LOGS/details.log"
  docker run -d --name qx-ops-s3 --network qx-ops-world --ip 10.213.0.11 --network-alias s3.example.test --memory 256m \
    -e ROOT_ACCESS_KEY=proofkey -e ROOT_SECRET_KEY=proofsecretproofsecret -v qx-ops-s3:/data -v "$W/world:/certs:ro" "$S3" \
    --region sa-proof-1 --port :7070 --cert /certs/world.crt --key /certs/world.key posix /data >>"$LOGS/details.log"
  sleep 2
  expect "a bucket is there" docker exec qx-ops-s3 mkdir -p /data/questify-copies
  expect "the pretended providers run" docker exec qx-ops-world true
}

# Three versions that work and two that do not, in a clone of what is committed here.
releases() {
  say "Five versions, on commit $(git -C "$REPOSITORY" rev-parse --short HEAD)"
  local here=(git -C "$CLONE" -c user.name=proof -c user.email=proof@example.test)
  git clone -q --depth 1 "file://$REPOSITORY" "$CLONE"
  make() {
    "${here[@]}" add -A && "${here[@]}" commit -q --allow-empty -m "$2" && "${here[@]}" tag "$1" && ok "$1: $2"
  }
  make "$FIRST" "what is committed"
  cat >"$CLONE/apps/api/migrations/0999_proof.sql" <<'SQL'
-- Made up for the proof of the server kit: a table the version before does not know.
CREATE TABLE proof_note (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE proof_note ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON proof_note FROM PUBLIC;
SQL
  make "$SECOND" "the same, and a migration"
  start_with '["sleep", "infinity"]'
  make "$DEAF" "its API starts and never answers"
  # Visitors ask for the API by its own name, the gate by the container's: so it breaks ten seconds after the first visitor.
  start_with "$(jq -cn --arg hook "data:text/javascript,import http from 'node:http'; const { emit } = http.Server.prototype; let from = Infinity; http.Server.prototype.emit = function (name, request, response) { if (name === 'request') { if ((request.headers.host || '').startsWith('api.')) from = Math.min(from, Date.now() + 10000); if (Date.now() > from && request.url !== '/healthz') { response.statusCode = 500; return response.end('broken on purpose'); } } return emit.apply(this, arguments); };" \
    '["node", "--import", $hook, "server.cjs"]')"
  make "$SICK" "its API passes every question at the gate and answers with failures a little later"
  start_with '["node", "server.cjs"]'
  cat >"$CLONE/apps/api/migrations/1000_proof_one_way.sql" <<'SQL'
-- one-way: the table proof_note has another name
ALTER TABLE proof_note RENAME TO proof_remark;
SQL
  make "$ONE_WAY" "a migration no version before it could live with"
  same "but for that migration it is the second version" "apps/api/migrations/1000_proof_one_way.sql" \
    "$("${here[@]}" diff --name-only "$SECOND" "$ONE_WAY")"
}
# Another first command for the API's image.
start_with() {
  python3 -c 'import re, sys
path, command = sys.argv[1:]
text = open(path, encoding="utf-8").read()
open(path, "w", encoding="utf-8").write(re.sub(r"^CMD \[.*\]$", lambda _: f"CMD {command}", text, flags=re.M))' "$CLONE/Dockerfile" "$1"
}

# Fills in the settings file the kit made, the way a person with an editor does: NAME=value lines on standard input.
fill_in() {
  in_machine python3 -c 'import sys
path, given = sys.argv[1], dict(line.split("=", 1) for line in sys.stdin.read().split("\n") if line)
lines = open(path, encoding="utf-8").read().split("\n")
for number, line in enumerate(lines):
    name = line.partition("=")[0]
    if name in given:
        lines[number] = f"{name}={given.pop(name)}"
assert not given, f"the settings file does not ask for {sorted(given)}"
open(path, "w", encoding="utf-8").write("\n".join(lines))' "$W/etc/questify/settings.env"
}

typed_settings() {
  cat <<'LIST'
WEB_HOST=play.example.test
CONSOLE_HOST=console.example.test
API_HOST=api.example.test
MONITORING_HOST=monitoring.example.test
MAIL_FROM=questify@example.test
SECURITY_ALERT_EMAIL=security@example.test
MSEGAT_USERNAME=proof-user
MSEGAT_API_KEY=proof-key
MSEGAT_SENDER=Questify
BACKUP_S3_ENDPOINT=s3.example.test:7070
BACKUP_S3_REGION=sa-proof-1
BACKUP_S3_BUCKET=questify-copies
BACKUP_S3_KEY_ID=proofkey
BACKUP_S3_KEY_SECRET=proofsecretproofsecret
ALERT_SMTP_HOST=smtp.example.test:587
ALERT_SMTP_USER=alerts@example.test
ALERT_SMTP_PASSWORD=proof-mail-password
ALERT_MAIL_FROM=alerts@example.test
ALERT_MAIL_TO=duty@example.test
ALERT_WEBHOOK_URL=https://hooks.example.test/alerts
ALERT_WEBHOOK_TOKEN=proof-hook-token
HTTP_PORT=8480
HTTPS_PORT=8443
LIST
}

# The key files, and what only a proof needs: trust in the pretended certificate company, the pretended world as the way out, address
# ranges that are free here, and a door for this machine alone.
key_files() {
  in_machine sh -s "$W" "${PROOF_OUTSIDE:-}" <<'SH'
set -eu
cd "$1/etc/questify"
cp "$1/world/ca.crt" keys/backup-ca.crt
cp "$1/world/site.crt" "$1/world/site.key" keys/
python3 -c 'import json, sys
print(json.dumps({"type": "service_account", "project_id": "questify-proof", "client_email": "proof@questify-proof.iam.gserviceaccount.com",
                  "private_key": open(sys.argv[1]).read(), "token_uri": "https://oauth2.googleapis.com/token"}))' "$1/world/gmail.pem" >keys/gmail.json
chmod 0600 keys/*
trust="environment: { NODE_EXTRA_CA_CERTS: /proof/ca.crt, SSL_CERT_FILE: /proof/ca.crt }, volumes: ['$1/world/ca.crt:/proof/ca.crt:ro']"
door="edge: { ports: !override ['127.0.0.1:8480:8480/tcp', '127.0.0.1:8443:8443/tcp', '127.0.0.1:8443:8443/udp'] }"
[ -z "$2" ] || door=
cat >compose.override.yaml <<YAML
# Only in the proof (ops/server/proof/prove.sh).
services:
  $door
  api-a: { $trust }
  api-b: { $trust }
  tool: { $trust }
  monitoring: { $trust }
networks:
  outside: { name: qx-ops-world, external: true }
  public: { ipam: { config: [{ subnet: 10.213.1.0/24 }, { subnet: "fd00:513:1::/64" }] } }
  inside: { ipam: { config: [{ subnet: 10.213.2.0/24 }] } }
  data: { ipam: { config: [{ subnet: 10.213.3.0/24 }] } }
  watch: { ipam: { config: [{ subnet: 10.213.4.0/24 }] } }
YAML
SH
}

first_install() {
  say "An empty machine"
  same "nothing of Questify is on it" "" "$(docker ps -aq --filter label=com.docker.compose.project=qx-ops)$(docker volume ls -q --filter name=qx-ops_)"
  questify check && fail "a machine without settings passes the check"
  expect "the check made the settings file, and says what is missing" said "STOP  WEB_HOST"
  typed_settings | fill_in || fail "the settings could not be filled in"
  key_files || fail "the key files could not be put in place"
  questify check || fail "the check is not content with the settings"
  local value
  for value in $(typed_settings | cut -d= -f2 | grep -vE '^[0-9]+$|^Questify$'); do
    grep -qF -- "$value" "$LOGS/last.log" && fail "the check shows a value"
  done
  ok "the check shows no value"
  questify install "$FIRST" || fail "the installation"
  visits "$FIRST"
  same "every migration of the main database" "$(migrations "$FIRST" migrations)" "$(sql 'SELECT count(*) FROM schema_migration')"
  same "every migration of the photo database" "$(migrations "$FIRST" media-migrations)" \
    "$(sql 'SELECT count(*) FROM schema_migration' database questify_media)"
  questify install || fail "installing again"
  expect "installing again changes nothing" said "already run with these settings"
}
migrations() { git -C "$CLONE" ls-tree --name-only "$1" "apps/api/$2/" | grep -c '\.sql$'; }

# From outside: every name answers, and with this version.
visits() {
  same "the website" 200 "$(status_of play /en/sign-in)"
  same "the staff console" 200 "$(status_of console /en/sign-in)"
  same "the API and its database" 200 "$(status_of api /readyz)"
  same "the API is the version $1" "$(commit "$1")" "$(browse api /healthz | jq -r .release)"
}

people() {
  say "The first platform owner"
  questify first-admin owner@example.test || fail "making the account"
  act owner.mjs password
  questify first-admin owner@example.test || fail "asking for the role too early"
  expect "nobody gets the role before their first sign-in" said "nobody has signed in with it yet"
  act owner.mjs sign-in
  questify first-admin owner@example.test || fail "giving the role"
  act owner.mjs sign-in
  expect "the console opens for the owner" grep -q '{"role":"admin","console":200}' "$LOGS/record.log"
  same "nobody's address is in the kit's log" 0 "$(in_machine grep -c "owner@example.test" "$W/var/log/questify/questify.log")"
}

door() {
  say "The door"
  same "only the door has open ports" edge "$(docker ps --filter label=com.docker.compose.project=qx-ops \
    --format '{{.Label "com.docker.compose.service"}} {{.Ports}}' | grep -e '->' | cut -d' ' -f1)"
  # Here it is given its certificates; a real one asks for them and has to keep them.
  expect "it can keep certificates of its own" docker exec "$(container edge)" sh -c 'touch /data/caddy/proof && rm /data/caddy/proof'
  leads_to_https 8480
  same "HTTP/2" 2 "$(browse play /en/sign-in -o /dev/null -w '%{http_version}')"
  same "HTTP/3" 200 "$(over_http3)"
  untouched web play /en/sign-in
  untouched api api /v1/config
  expect "nobody is told what the door is" test -z "$(browse play /en/sign-in -D - -o /dev/null | grep -iE '^(server|via|x-powered-by):')"
  if [ -z "${PROOF_OUTSIDE:-}" ]; then
    say "  not tried: whether a visitor's own address reaches the API (PROOF_OUTSIDE)"
    return
  fi
  # Every visitor of the proof claims to come from 203.0.113.9 (visitor.mjs); the door must write down where they really come from.
  # Nobody signs in more than five times an hour; the support command lets the owner go on, as it would a person.
  questify staff clear-throttle owner@example.test || fail "letting the owner sign in again"
  local address
  for address in $(ip -j address show scope global | jq -r '.[] | select(.ifname | test("^(docker|br-|veth)") | not) | .addr_info[].local // empty' | grep -vE '^f[cde]'); do
    PROOF_ADDRESS=$address visitor owner.mjs sign-in >>"$LOGS/details.log" || fail "signing in from another address"
    expect "a visitor's own address reaches the API, not the one they claim ($(case $address in *:*) echo IPv6 ;; *) echo IPv4 ;; esac))" \
      test "$(sql 'SELECT host(ip::inet) FROM staff_session ORDER BY created_at DESC LIMIT 1')" = "$address"
  done
}
# Outside, https is always on 443: Caddy never names the port it was given for a machine where that one is taken.
leads_to_https() { # PORT
  same "http leads to https" "308 https://play.example.test/en" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' \
    --resolve "play.example.test:$1:$AT" "http://play.example.test:$1/en")"
}
# untouched PART NAME PATH: the security headers a visitor gets are those the container sent.
untouched() {
  local straight through
  straight=$(docker exec "$(container "$1-$(live_pair)")" wget -q -S -O /dev/null "http://127.0.0.1:3000$3" 2>&1 | headers)
  through=$(browse "$2" "$3" -D - -o /dev/null | headers)
  expect "the $1 sends security headers" test "$(wc -l <<<"$straight")" -ge 3
  same "they pass the door untouched" "$(md5sum <<<"$straight" | cut -c1-12)" "$(md5sum <<<"$through" | cut -c1-12)"
}
headers() {
  tr -d '\r' | sed -E 's/^ *//; s/nonce-[A-Za-z0-9+\/=_-]+/nonce/g' |
    grep -iE '^(content-security|strict-transport|x-content-type|x-frame|referrer|permissions|cross-origin)' | tr '[:upper:]' '[:lower:]' | sort
}
live_pair() { docker ps --filter label=com.docker.compose.project=qx-ops --format '{{.Label "com.docker.compose.service"}}' | sed -n 's/^api-//p'; }
# Caddy is a client for HTTP/3 too: one that speaks nothing else to our door.
over_http3() {
  docker run -d --rm --name qx-ops-h3 --network host -v "$W/world/ca.crt:/ca.crt:ro" "$(sed -n 's/^ *image: \(caddy:.*\)/\1/p' "$HERE/../compose.yaml")" \
    sh -c 'printf "{\nadmin off\n}\nhttp://127.0.0.1:8490 {\nreverse_proxy https://127.0.0.1:8443 {\nheader_up Host play.example.test:8443\ntransport http {\nversions 3\ntls_server_name play.example.test\ntls_trust_pool file /ca.crt\n}\n}\n}\n" >/tmp/c && caddy run --adapter caddyfile --config /tmp/c' \
    >>"$LOGS/details.log"
  patiently -w '%{http_code}' http://127.0.0.1:8490/en/sign-in
  docker rm -f qx-ops-h3 >>"$LOGS/details.log"
}

# An event with people in it, a copy, and more people after it. The next part comes back to the two moments that are noted here.
something_to_lose() {
  say "Something to lose"
  visitor event.mjs build 2>&1 | tail -n 1 | note || fail "building an event"
  act event.mjs players 1 20 photo
  waiting_invitations || fail "a campaign of invitations that waits"
  questify staff create helper@example.test || said "already exists" || fail "a second account"
  questify backup now || fail "the copy"
  expect "the second place holds the copies" test "$(in_the_store | wc -l)" -gt 10
  same "and every file in it is locked" "" "$(not_locked)"
  act event.mjs players 21 30
  act event.mjs erase 1
  say "The minute to come back to: $(this_moment minute)"
  act event.mjs players 31 40 photo
  act event.mjs erase 2
  questify staff erase helper@example.test --reason "The proof of the server kit" || fail "erasing one of the staff"
  say "A later one: $(this_moment later)"
  act event.mjs players 41 42
  keeper send >/dev/null
}

disaster() {
  say "The disaster: the database and its volume are gone"
  local minute later
  minute=$(cat "$LOGS/moment-minute") later=$(cat "$LOGS/moment-later")
  # shellcheck disable=SC2046
  docker rm -f $(container database) $(container keeper) >/dev/null
  docker volume rm qx-ops_database-1 >/dev/null
  same "the API says it is not ready" 503 "$(status_of api /readyz)"
  questify status && fail "status finds everything well"
  expect "status says what happened and what to do" said "gone with its data: questify restore latest"
  questify restore "$minute" || fail "bringing it back"
  came_back minute 1 1
  same "it kept no more than a gigabyte of changes while it replayed them" 1GB "$(sql "SHOW max_wal_size" restored)"
  questify restore --go-live && fail "it went live without a yes"
  expect "the question names the invitations that would go out" said "1 campaigns of invitations had not finished \\(3 messages\\)"
  questify restore --go-live --yes || fail "putting it live"
  copied_at_the_end
  visits "$FIRST"
  same "no invitation leaves for an hour" 3 "$(sql "SELECT count(*) FROM invitation_channel_hold WHERE hold_until > now() + interval '50 minutes'")"
  same "whoever came after the minute is not in it, and the erased ones are erased" 0 \
    "$(sql "SELECT count(*) FROM player WHERE status <> 'deleted' AND username ~ '^proof_player_(1|2|3[1-9]|4[0-2])$'")"
  questify staff clear-throttle owner@example.test || fail "letting the owner sign in again"
  act owner.mjs sign-in
  act event.mjs players 43 45 photo
  wait_for 1200 "the copies of the new line of history come back too" restore_test_passed

  say "What happened between that minute and the disaster is not lost either: $later"
  questify restore "$later" || fail "bringing back a moment that was given up"
  came_back later 0 0
  questify restore --drop || fail "throwing it away"
}
# The last thing --go-live does. The site is live by then, so a copy that fails is only a warning.
copied_at_the_end() { same "with a whole copy of its own" 0 "$(grep -c "WARNING: Copying the database" "$LOGS/last.log")"; }
# An organizer's invitations, approved for the day after tomorrow, to three players.
waiting_invitations() {
  sql "WITH campaign AS (
    INSERT INTO invitation_campaign (organizer_id, event_id, request_id, fingerprint, size, state, channels, cap, send_at, name_ar, name_en, planned)
    SELECT organizer_id, id, gen_random_uuid(), 'proof', 50, 'approved', '{sms}', 50, now() + interval '2 days', 'دعوة', 'Invitation', 3
    FROM event WHERE id = '$(jq -r .event.id "$W/world/people.json")' RETURNING id)
    INSERT INTO invitation_recipient (campaign_id, player_id, channel)
    SELECT campaign.id, player.id, 'sms' FROM campaign, player WHERE username IN ('proof_player_3', 'proof_player_4', 'proof_player_5')
    RETURNING id" | grep -c . | grep -qx 3
}
# A moment to come back to (kept in moment-NAME), and how many rows every table holds then. Nobody plays for two seconds before and after it.
this_moment() { # NAME
  keeper send >/dev/null && sleep 2
  TZ=Asia/Riyadh date '+%Y-%m-%d %H:%M:%S' | tee "$LOGS/moment-$1"
  keeper counts >"$LOGS/counts-$1.json"
  sleep 2 && keeper send >/dev/null
}
# Every file of the second place, after its first eight bytes.
in_the_store() {
  docker exec qx-ops-s3 sh -c 'cd /data/questify-copies && find questify -type f | while read -r file; do echo "$(head -c 8 "$file" | od -An -tx1 | tr -d " ") $file"; done'
}
# A locked file begins with the word Salted__. pgBackRest saves that word inside a copy's bundles and block files; those would begin with
# zstd's mark if nobody had locked them.
not_locked() {
  in_the_store | grep -vE '^53616c7465645f5f |(/bundle/[0-9]+|\.pgbi)$'
  in_the_store | grep '^28b52ffd'
}
rows() { jq '[.questify, .questify_media | .[]] | add' "$LOGS/counts-$1.json"; } # NAME: how many there were at that moment
rows_back() { sed -n 's/.*tables came back, with \([0-9,]*\) rows.*/\1/p' "$LOGS/last.log" | tr -d ,; }
came_back() { # NAME PLAYERS STAFF: how many were erased after that moment
  expect "every table fits what was counted just before and just after that moment" said "tables fit$"
  same "as many rows as there were" "$(rows "$1")" "$(rows_back)"
  expect "players erased after that moment are erased again: $2" said "Players: Erased again: $2"
  expect "and staff: $3" said "Staff: erased again: $3"
  keeper counts restored >"$LOGS/counts-restored.json"
  say "  tables whose rows the erasures changed: $(jq -rn --slurpfile a "$LOGS/counts-$1.json" --slurpfile b "$LOGS/counts-restored.json" \
    '[("questify", "questify_media") as $d | $a[0][$d] | keys[] as $t | select(.[$t] != $b[0][$d][$t]) | "\($t) \(.[$t])→\($b[0][$d][$t])"] | join(", ")')"
}
restore_test_passed() { docker logs "$(container keeper)" 2>&1 | grep -q "test PASSED"; }

way_back() {
  say "A database that turns out bad when it goes live"
  questify restore latest || fail "bringing it back"
  sql 'ALTER TABLE city RENAME TO out_of_place' restored
  questify restore --go-live --yes && fail "it went live"
  expect "the old one is live again by itself" said "The old one is live again"
  visits "$FIRST"
  questify restore --drop || fail "throwing it away"
}

# A server that takes ready-made images refuses what our workflow did not sign. This registry has no way out, and the program that
# checks signatures shares its network, so nobody outside is asked. Usually Sigstore tells it whom to trust; here it gets a made-up list.
unsigned() {
  say "An image nobody signed"
  local image=127.0.0.1:8481/proof/questify-api:$SECOND trust
  trust="--network container:qx-ops-registry --volume $W/world:/trust:ro --env SIGSTORE_ROOT_FILE=/trust/ca.crt"
  trust+=" --env SIGSTORE_REKOR_PUBLIC_KEY=/trust/list.pub --env SIGSTORE_CT_LOG_PUBLIC_KEY_FILE=/trust/list.pub"
  {
    openssl pkey -in "$W/world/site.key" -pubout -out "$W/world/list.pub"
    docker network create --opt com.docker.network.bridge.enable_ip_masquerade=false --subnet 10.213.5.0/24 qx-ops-registry
    docker run -d --name qx-ops-registry --network qx-ops-registry --dns 127.0.0.1 --memory 128m -p 127.0.0.1:8481:8481 \
      -e REGISTRY_HTTP_ADDR=0.0.0.0:8481 "$REGISTRY"
    patiently http://127.0.0.1:8481/v2/
    docker tag "$(docker inspect --format '{{.Image}}' "$(container "api-$(live_pair)")")" "$image"
    docker push "$image"
  } >>"$LOGS/details.log" 2>&1 || fail "a registry of our own"
  echo IMAGES=pull | fill_in
  QUESTIFY_REGISTRY=${image%/*} QUESTIFY_COSIGN_OPTIONS=$trust questify upgrade "$SECOND" && fail "it was accepted"
  expect "the kit says why" said "no signatures found"
  visits "$FIRST"
  echo IMAGES=build | fill_in
  docker rm -f -v qx-ops-registry >/dev/null
  docker network rm qx-ops-registry >/dev/null
  docker rmi "$image" >/dev/null
}

upgrade() {
  say "A new version while people play"
  under_load upgrade 201 upgrade "$SECOND" || fail "the upgrade"
  visits "$SECOND"
  nobody_turned_away upgrade
  same "the new version's table is there" 1 "$(sql "SELECT count(*) FROM pg_tables WHERE tablename = 'proof_note'")"
}

broken() {
  say "A version whose API never answers"
  under_load deaf 211 upgrade "$DEAF" && fail "it was accepted"
  expect "the kit says which version is live" said "The upgrade did not work; $SECOND is live"
  visits "$SECOND"
  nobody_turned_away deaf
  say "A version that breaks once people are on it"
  under_load sick 221 upgrade "$SICK" && fail "it was accepted"
  expect "it went live and went back by itself" said "Going back to pair"
  visits "$SECOND"
  say "  $(loop sick '"\(.failed) of \(.asked) visitors met it before the way back"')"
}

rollback() {
  say "Back to the version before, while people play"
  under_load rollback 231 rollback || fail "the rollback"
  visits "$FIRST"
  nobody_turned_away rollback
  act event.mjs players 46 50 photo
  same "the tables stay as the newer version left them" 1 "$(sql "SELECT count(*) FROM pg_tables WHERE tablename = 'proof_note'")"
  questify install || fail "installing after a rollback"
  visits "$FIRST"
  questify restore latest || fail "bringing back what was written after a rollback"
  # The API takes away what nobody handed in after half an hour: the pictures of the visitors under load.
  expect "every table fits, but for pictures nobody handed in" said \
    "tables fit(; fewer than then: questify\.media_object [0-9,]+ \(counted [0-9,]+\); questify_media\.media_blob [0-9,]+ \(counted [0-9,]+\))?$"
  questify restore --drop || fail "throwing it away"
}

# After a one-way migration the version before cannot come back without its data. The kit has to say so before, and to know the way after.
one_way() {
  say "A version whose tables the one before cannot work with"
  questify upgrade "$ONE_WAY" && fail "it was installed without a person's word"
  expect "the kit says why, and what it takes" said "1000_proof_one_way.sql: the table proof_note has another name"
  visits "$FIRST"
  questify upgrade "$ONE_WAY" --one-way || fail "the upgrade"
  visits "$ONE_WAY"
  act event.mjs players 51 55
  questify rollback && fail "the version before is live on tables it cannot work with"
  expect "the kit names the only way back" said "questify restore \"[0-9: -]+\" --version-before"
  local moment
  moment=$(sed -nE 's/.*questify restore "([0-9: -]+)" --version-before.*/\1/p' "$LOGS/last.log" | head -n 1)
  visits "$ONE_WAY"
  questify restore "$moment" --version-before || fail "bringing back the data of the version before"
  questify restore --go-live --yes || fail "putting both live"
  copied_at_the_end
  visits "$FIRST"
  same "the change of the tables is gone" "1 0" "$(sql "SELECT count(*) FILTER (WHERE tablename = 'proof_note') || ' ' ||
    count(*) FILTER (WHERE tablename = 'proof_remark') FROM pg_tables")"
  same "and so is what was done since" 0 "$(sql "SELECT count(*) FROM player WHERE username ~ '^proof_player_5[1-5]$'")"
  act event.mjs players 63 64
}

# A program that hangs does not end, so Docker alone would leave it as it is.
frozen() {
  say "A website that hangs"
  local web
  web=$(container "web-$(live_pair)")
  docker exec "$web" pkill -STOP -P 1
  page_opens && fail "it still answers"
  wait_for 900 "it is ended and started again by itself" page_opens
  same "by Docker, once" 1 "$(docker inspect --format '{{.RestartCount}}' "$web")"
}
page_opens() { [ "$(status_of play /en/sign-in)" = 200 ]; }

alerts() {
  say "An alert that reaches a person"
  questify test-alert || fail "the test alert"
  local name
  name=$(grep -oE 'QuestifyTestAlert[0-9a-f]+' "$LOGS/last.log" | head -n 1)
  same "one mail to the person on duty" duty@example.test "$(jq -r --arg name "$name" 'select(.kind == "alert mail" and (.subject | contains($name))) | .to' "$W/world/inbox.jsonl")"
  # A message of its own, also when another alert rings at the same time (this machine's disk is often almost full).
  same "one message to the webhook, with its token" "Bearer proof-hook-token" \
    "$(jq -r --arg name "firing $name" 'select(.kind == "webhook" and .subject == $name) | .to' "$W/world/inbox.jsonl")"
}

second_place_away() {
  say "The second place is gone while people play"
  local since moment made behind
  wait_for 1200 "$TRIED_OUT" tried_out
  since=$(date -u +%Y-%m-%dT%H:%M:%S)
  docker stop qx-ops-s3 >/dev/null
  act event.mjs players 56 58 photo
  wait_for 900 "the alert arrives by mail" mailed "QuestifyServerChangesNotKept" "$since"
  wait_for 900 "the keeper leaves the second place out" left_out
  wait_for 300 "it is more than five minutes behind" late
  questify status && fail "status finds everything well"
  expect "status names the place" said "BAD  second: every change up to"
  wait_for 900 "the local place goes on alone" holds 1 90
  behind=$(most_behind 150)
  expect "and is never more than two minutes behind: at most $behind seconds in the next 150" test "$behind" -le 120
  act event.mjs players 59 60 photo
  moment=$(this_moment away 2>/dev/null)
  sleep 70
  questify backup now && fail "a copy to a place that does not answer"
  expect "the kit says how to go on without it" said "write BACKUP_SECOND_PLACE=off into settings.env, run .questify install."
  made=$(noted copy.1)
  say "The advice is followed"
  echo BACKUP_SECOND_PLACE=off | fill_in
  questify install || fail "going on without the second place"
  questify backup now || fail "a copy to the local place alone"
  expect "the local place has a new copy" test "$(noted copy.1)" -gt "$made"
  say "And now the database is lost as well, while the settings ask for the second place again"
  echo BACKUP_SECOND_PLACE= | fill_in
  keeper send >/dev/null
  # shellcheck disable=SC2046
  docker rm -f $(container database) $(container keeper) >/dev/null
  docker volume rm "$(in_machine cat "$W/var/lib/questify/state.json" | jq -r .volume)" >/dev/null
  questify restore latest || fail "the local place alone brings it back"
  questify restore --go-live --yes && fail "it goes live although nothing can be sent to the second place"
  expect "the kit says how to go on, and it needs no install for that" said "write BACKUP_SECOND_PLACE=off into settings.env, then this again"
  echo BACKUP_SECOND_PLACE=off | fill_in
  questify restore --go-live --yes || fail "putting it live without the second place"
  copied_at_the_end
  visits "$FIRST"
  say "The second place is back"
  docker start qx-ops-s3 >/dev/null
  echo BACKUP_SECOND_PLACE= | fill_in
  since=$(date +%s)
  questify install || fail "with the second place again"
  wait_for 1200 "it gets a new copy by itself" copied_since "$since"
  wait_for 900 "and holds every change again" whole
  questify restore "$moment" --from second && fail "the second place claims to hold what it never got"
  expect "what happened meanwhile is not in it, and the kit says so" said "do not reach that moment"
  questify restore "$moment" || fail "the local place holds it"
  came_back away 0 0
  questify restore --drop || fail "throwing it away"
  questify restore latest --from second || fail "the newest is in the second place too"
  questify restore --drop || fail "throwing it away again"
}
# A store that goes away while the keeper reads its copies for the test would make that test fail, and rightly so.
TRIED_OUT="the copies of this line of history came back in a test, and nobody is testing now"
tried_out() {
  [ "$(noted test.line) $(noted test.ok)" = "$(sql 'SELECT timeline_id FROM pg_control_checkpoint()') 1" ] && [ -z "$(keeper busy)" ]
}
late() { ! holds 2 300; }
left_out() { docker exec "$(container keeper)" test -e /backups/kept/keeper/away.2; }
copied_since() { [ "$(noted copy.2)" -gt "$1" ]; }
whole() { [ "$(noted missed.1) $(noted missed.2)" = "0 0" ] && holds 2 120; }

# Nobody takes the changes and the disk must not fill up: beyond a limit they are given up, in every place. Then only a new copy helps.
given_up() {
  say "The second place is gone, nobody looks after the copies, and more changes wait than there is room for"
  local since moment
  wait_for 1200 "$TRIED_OUT" tried_out
  QUESTIFY_QUEUE_MB=32 questify install || fail "a small limit"
  since=$(date +%s)
  docker stop qx-ops-s3 "$(container keeper)" >/dev/null
  local turn
  for turn in 1 2 3 4 5 6; do sql "SELECT pg_logical_emit_message(true, 'proof', '$turn'), pg_switch_wal()" >/dev/null; done
  wait_for 900 "PostgreSQL gives changes up" changes_given_up
  docker start qx-ops-s3 >/dev/null
  questify install || fail "the limit as it was"
  wait_for 1500 "both places get a new copy by themselves" copied_both_since "$since"
  wait_for 900 "and hold every change again" whole
  act event.mjs players 61 62
  moment=$(this_moment again)
  questify restore "$moment" || fail "bringing back a moment after it"
  came_back again 0 0
  questify restore --drop || fail "throwing it away"
}
changes_given_up() { docker logs --since 15m "$(container database)" 2>&1 | grep -q "dropped WAL file"; }
copied_both_since() { [ "$(noted copy.1)" -gt "$1" ] && [ "$(noted copy.2)" -gt "$1" ]; }
mailed() { # ALERT SINCE: a mail that says it rings. One that says it is over names it too, in the subject as well.
  jq -e --arg name "$1" --arg since "$2" 'select(.kind == "alert mail" and .at > $since and (.text | test($name + " \\(\\w+\\): firing")))' \
    "$W/world/inbox.jsonl" >/dev/null
}

costs() {
  say "What a player costs the machine, in milliseconds of processor time (this machine's load: $(cut -d' ' -f1-3 /proc/loadavg))"
  act cost.mjs 100 149
}

# The machine is gone. A fresh Ubuntu 24.04 with a Docker of its own gets the locked file and the release, and takes the data from
# the second place. Only the images are carried over, instead of being built a second time.
second_machine() {
  say "The whole machine is lost, and a fresh Ubuntu 24.04 takes over"
  local moment
  moment=$(this_moment machine)
  act event.mjs players 71 72
  in_machine "$W/usr/local/bin/questify" recovery-kit "$W/kit.locked" >"$LOGS/kit.log" || fail "the recovery kit"
  keeper send >/dev/null
  keeper counts >"$LOGS/counts-first-machine.json"
  local images began
  images="$(in_machine cat "$W/var/lib/questify/state.json" | jq -r '.pairs[.live].api, .pairs[.live].web, .database_image, .monitoring_image')
$(sed -nE 's/^ *image: ((caddy|redis):.*)/\1/p' "$HERE/../compose.yaml")"
  # shellcheck disable=SC2046
  docker rm -f $(docker ps -aq --filter label=com.docker.compose.project=qx-ops) >/dev/null
  # shellcheck disable=SC2046
  docker volume rm $(docker volume ls -q | grep '^qx-ops_') >/dev/null

  docker run -d --name qx-ops-second --privileged --cgroupns private --memory 6g --network qx-ops-world --ip 10.213.0.12 --tmpfs /run \
    -v qx-ops-second:/var/lib/docker qx-ops-machine sh -c "$START_DOCKER" >/dev/null
  wait_for 900 "its Docker runs" second docker version
  carry "$images"
  docker cp -q "$CLONE" qx-ops-second:/opt/questify || fail "the release on the new machine"
  docker cp -q "$W/world/ca.crt" qx-ops-second:/root/ca.crt || fail "the pretended authority on the new machine"
  # The locked file belongs to root, here as on a real server.
  in_machine cat "$W/kit.locked" | second sh -c 'umask 077; cat >/root/kit.locked' || fail "the recovery kit on the new machine"
  second git -c safe.directory=/opt/questify -C /opt/questify checkout -q "$FIRST" || fail "the version of the first machine"

  sed -n 's/.*Passphrase: *//p' "$LOGS/kit.log" | on_second /opt/questify/ops/server/questify open-recovery-kit /root/kit.locked ||
    fail "opening the recovery kit"
  second_override | second sh -c 'cat >/etc/questify/compose.override.yaml; sed -Ei "s/^(HTTPS?_PORT)=.*/\1=/" /etc/questify/settings.env'
  # First to a moment before the loss, as on a day when the data was spoiled as well: the machine has to find out by itself who was erased and
  # which line of history was live then. Afterwards it is made to know nothing again.
  on_second /opt/questify/ops/server/questify restore "$moment" --from second || fail "bringing an earlier moment back from the second place"
  expect "every table fits what was counted then" said "tables fit$"
  same "as many rows as there were" "$(rows machine)" "$(rows_back)"
  on_second /opt/questify/ops/server/questify restore --drop || fail "throwing it away"
  second rm /var/lib/questify/backups/kept/counts.jsonl /var/lib/questify/backups/kept/erased.txt || fail "forgetting what it learnt"

  began=$(date +%s)
  on_second /opt/questify/ops/server/questify restore latest --from second || fail "bringing the data back from the second place"
  on_second /opt/questify/ops/server/questify restore --go-live --yes || fail "putting it live"
  copied_at_the_end
  # shellcheck disable=SC2034 # lib.sh reads them
  AT=10.213.0.12 PORT=443
  visits "$FIRST"
  say "  from the first word to a live site: $((($(date +%s) - began) / 60)) minutes"
  leads_to_https 80
  second docker exec questify-keeper-1 keeper counts >"$LOGS/counts-second-machine.json"
  same "every table holds the rows it held" "$(jq '[.questify, .questify_media | length] | add' "$LOGS/counts-first-machine.json") tables" \
    "$(compared first second)"
  on_second /usr/local/bin/questify staff clear-throttle owner@example.test || fail "letting the owner sign in again"
  act owner.mjs sign-in
  act event.mjs players 151 155 photo

  say "It is switched off and on again"
  docker restart -t 120 qx-ops-second >/dev/null
  wait_for 900 "everything starts again by itself" all_visits
  wait_for 600 "the dashboard and the alerts too" nothing_starting
  on_second /usr/local/bin/questify status
  same "nothing is wrong with it but this shared disk" "" "$(grep -E '^  BAD' "$LOGS/last.log" | grep -v ' disk ')"
}
# How many tables two machines have, and the name and the rows of each that differs.
compared() {
  jq -rn --slurpfile a "$LOGS/counts-$1-machine.json" --slurpfile b "$LOGS/counts-$2-machine.json" '
    [("questify", "questify_media") as $d | $a[0][$d] + $b[0][$d] | keys[] as $t | {t: $t, a: $a[0][$d][$t], b: $b[0][$d][$t]}]
    | "\(length) tables" + ([.[] | select(.a != .b) | ", \(.t) \(.a)→\(.b)"] | join(""))'
}
all_visits() { [ "$(status_of play /en/sign-in) $(status_of console /en/sign-in) $(status_of api /readyz)" = "200 200 200" ]; }
nothing_starting() { [ -z "$(second docker ps --quiet --filter health=starting </dev/null || echo unknown)" ]; }
# Nothing is built there, so it asks for the room of ready-made images.
second() { docker exec -i -e SSL_CERT_FILE=/root/ca.crt -e QUESTIFY_MEMORY_MB=6144 -e QUESTIFY_ROOM_GB=5 qx-ops-second "$@"; }
on_second() {
  say "\$ sudo $*     (on the second machine)"
  second "$@" 2>&1 | tee "$LOGS/last.log" | note
  return "${PIPESTATUS[0]}"
}
# What systemd does on a real machine: a place of its own for every container's limits, then Docker.
START_DOCKER='mkdir -p /sys/fs/cgroup/init && xargs -rn1 </sys/fs/cgroup/cgroup.procs >/sys/fs/cgroup/init/cgroup.procs
sed -e "s/ / +/g" -e "s/^/+/" </sys/fs/cgroup/cgroup.controllers >/sys/fs/cgroup/cgroup.subtree_control
exec dockerd'
# Images keep the very identity they are pinned by; those the kit made get the name they have on a real machine, and leave the lost one
# before they arrive: the disk need not have room for two sets. PROOF_SPARE is where the one on its way lies; /dev/shm, say.
carry() {
  local image tar=${PROOF_SPARE:-$W}/qx-ops-carried.tar
  while read -r image; do
    docker tag "$image" qx-ops-carried
    docker save -o "$tar" qx-ops-carried
    docker rmi qx-ops-carried >/dev/null
    [[ $image != qx-ops-* ]] || docker rmi "$image" >/dev/null
    second docker load -q <"$tar" >/dev/null
    second docker tag qx-ops-carried "$(sed -E 's/^qx-ops-/questify-/; s/@sha256:.*//' <<<"$image")" </dev/null
  done <<<"$1"
  rm -f "$tar"
  second docker rmi qx-ops-carried >/dev/null
  ok "$(wc -l <<<"$1") images are carried over"
}
second_override() {
  local hosts name service
  hosts=$(for name in $PROVIDERS; do printf '"%s:10.213.0.10", ' "$name"; done)
  echo "services:"
  for service in api-a api-b tool monitoring database keeper restored; do
    cat <<YAML
  $service:
    extra_hosts: [$hosts"s3.example.test:10.213.0.11"]
    environment: { NODE_EXTRA_CA_CERTS: /proof/ca.crt, SSL_CERT_FILE: /proof/ca.crt }
    volumes: ["/root/ca.crt:/proof/ca.crt:ro"]
YAML
  done
}

# Every alert of the whole run, for whoever reads the record: one that rings for nothing is a fault too.
rang() {
  local rang
  say "What rang in this run, and since when (a disk that fills up is this shared machine's own)"
  # Only what says "firing": that an alert is over names it as well.
  rang=$(jq -r 'select(.kind == "webhook") | .text | fromjson | .alerts[] | select(.status == "firing") |
    "\(.startsAt | sub("\\.[0-9]+"; "") | fromdate + 10800 | strftime("%d.%m. %H:%M:%S"))  \(.labels.alertname) \(.labels | .place // .disk // .questify_event // "")"' \
    "$W/world/inbox.jsonl" | sort -u)
  note <<<"$rang"
  same "no restore test failed" 0 "$(grep -c QuestifyServerRestoreTestFailed <<<"$rang")"
}

# Everything Docker holds of the proof, by its name; nothing else on this machine is looked at. The folder stays, for you to delete.
away() {
  local ids volumes images
  ids=$(docker ps -aq --filter label=com.docker.compose.project=qx-ops)
  volumes=$(docker volume ls -q | grep -E '^qx-ops(-s3|-second|_.*)$')
  images=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^qx-ops-(api|web|database|monitoring|machine):')
  {
    # shellcheck disable=SC2086 # one word for each
    docker rm -f -v qx-ops-second qx-ops-world qx-ops-s3 qx-ops-h3 qx-ops-registry $ids
    docker network rm qx-ops-world qx-ops-registry qx-ops_public qx-ops_inside qx-ops_data qx-ops_watch
    # shellcheck disable=SC2086
    docker volume rm $volumes
    # shellcheck disable=SC2086
    docker rmi $images
    docker buildx rm qx-ops
  } >>"$LOGS/details.log" 2>&1
  say "The containers, networks, volumes and images of the proof are gone. The folder is yours to delete; its files belong to root: $W"
}

PARTS="world releases first_install people door frozen something_to_lose disaster way_back unsigned upgrade broken rollback one_way alerts
second_place_away given_up costs second_machine rang"
PARTS=${PARTS//$'\n'/ }
# shellcheck disable=SC2086
[ "${1:-}" = all ] && set -- $PARTS
[ $# -gt 0 ] || set -- help
for part in "$@"; do
  case " $PARTS away " in
  *" $part "*) "$part" ;;
  *)
    echo "parts: all, or some of: $PARTS away"
    exit 64
    ;;
  esac
done
