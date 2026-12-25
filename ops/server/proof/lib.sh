# shellcheck shell=bash
# What the parts of the proof (prove.sh) are told with: its record, the machine, the people, and a command under load.

# ---- how it speaks ----------------------------------------------------------------------------------------------------

say() { printf '%s  %s\n' "$(TZ=Asia/Riyadh date +%H:%M:%S)" "$*" | tee -a "$LOGS/record.log"; }
note() { sed 's/^/            /' | tee -a "$LOGS/record.log"; }
ok() { say "  ok  $*"; }
fail() {
  say "  FAILED  $*"
  exit 1
}
# expect SENTENCE COMMAND…: the command must succeed.
expect() {
  local sentence=$1
  shift
  if "$@" >>"$LOGS/details.log" 2>&1; then ok "$sentence"; else fail "$sentence"; fi
}
# same SENTENCE WANTED FOUND
same() { if [ "$2" = "$3" ]; then ok "$1 ($3)"; else fail "$1: expected $2, found $3"; fi; }

# ---- the machine, and the people ----------------------------------------------------------------------------------------

in_machine() {
  docker run --rm -i --network host -v /var/run/docker.sock:/var/run/docker.sock -v "$W:$W" -w "$W" -e SSL_CERT_FILE="$W/world/ca.crt" \
    -e DOCKER_CONFIG="$W/docker" -e QUESTIFY_ROOT="$W" -e QUESTIFY_PROJECT=qx-ops -e QUESTIFY_BUILDER=qx-ops -e QUESTIFY_MEMORY_MB=4096 \
    -e QUESTIFY_ROOM_GB=12 -e QUESTIFY_WATCH_SECONDS="${QUESTIFY_WATCH_SECONDS:-60}" -e QUESTIFY_REGISTRY -e QUESTIFY_COSIGN_OPTIONS -e QUESTIFY_QUEUE_MB \
    qx-ops-machine "$@"
}
# The real command, as root, on a plain Ubuntu 24.04. Its words go to the screen, to the record and to a file of their own.
questify() {
  local program=$W/usr/local/bin/questify began code
  [ -x "$program" ] || program=$CLONE/ops/server/questify
  say "\$ questify $*"
  began=$(date +%s)
  in_machine "$program" "$@" 2>&1 | tee "$LOGS/last.log" | note
  code=${PIPESTATUS[0]}
  say "  exit $code after $(($(date +%s) - began)) seconds"
  return "$code"
}
said() { grep -qE -- "$1" "$LOGS/last.log"; }
visitor() {
  (cd "$REPOSITORY" && PROOF_ADDRESS=${PROOF_ADDRESS:-$AT} PROOF_PORT=$PORT NODE_EXTRA_CA_CERTS=$W/world/ca.crt node "$HERE/$1" "${@:2}")
}
# act FILE WORDS…: something the visitors do, that must work. What they say goes into the record.
act() { visitor "$@" 2>&1 | note || fail "the visitors: $*"; }
browse() { # NAME PATH and more words for curl
  curl -s --cacert "$W/world/ca.crt" --resolve "$1.example.test:$PORT:$AT" "https://$1.example.test:$PORT$2" "${@:3}"
}
container() { docker ps --quiet --filter label=com.docker.compose.project=qx-ops --filter "label=com.docker.compose.service=$1"; }
sql() { docker exec "$(container "${2:-database}")" psql -X -q -A -t -U postgres -d "${3:-questify}" -c "$1"; }
keeper() { docker exec "$(container "${2:-keeper}")" keeper "$1"; }
status_of() { browse "$1" "$2" -o /dev/null -w '%{http_code}' --max-time 30; }
# Asks a program that was just started, for a minute if it has to be: a busy machine takes its time.
patiently() { curl -s -o /dev/null --retry 60 --retry-delay 1 --retry-max-time 60 --retry-all-errors "$@"; }
# What the keeper wrote down: noted NAME, 0 when there is no such note.
noted() { docker exec "$(container keeper)" cat "/backups/kept/keeper/$1" 2>/dev/null || echo 0; }
# holds PLACE SECONDS: the place holds every change up to so many seconds ago.
holds() { [ $(($(date +%s) - $(noted "changes.$1"))) -le "$2" ]; }
# How old the newest change file of the local place was at most, while the given SECONDS went by: what would have been lost with the
# database at the worst moment. A file holds every change up to the second it leaves, and arrives right after it.
most_behind() { # SECONDS
  local end=$(($(date +%s) + $1)) age most=0
  while [ "$(date +%s)" -lt "$end" ]; do
    age=$(($(date +%s) - $(docker exec "$(container keeper)" sh -c \
      'find /backups/store/archive -type f -name "0*-*" -exec stat -c %Y {} + | sort -n | tail -n 1')))
    [ "$age" -le "$most" ] || most=$age
    sleep 3
  done
  echo "$most"
}
commit() { git -C "$CLONE" rev-parse "$1^{commit}"; }

# under_load NAME PLAYER WORDS…: one command of the kit while visitors keep asking, ten questions a second, and four players (this number
# and the next three) write and send slow pictures. The building before it is not counted.
under_load() {
  local name=$1 player=$2 code visitors
  shift 2
  : >"$LOGS/last.log"
  (
    until grep -qE "Copying the database|back to release" "$LOGS/last.log"; do sleep 1; done
    exec env NODE_EXTRA_CA_CERTS="$W/world/ca.crt" node "$HERE/loop.mjs" 3600 10 "$player" >"$LOGS/loop-$name.json"
  ) &
  visitors=$!
  questify "$@"
  code=$?
  sleep 5
  kill "$visitors" && wait "$visitors"
  say "  visitors: $(cat "$LOGS/loop-$name.json")"
  expect "every picture the API said it has is there" test "$(loop "$name" .pictures)" -le "$(sql "SELECT count(*) FROM media_object
    WHERE state = 'stored' AND uploaded_by_player IN (SELECT id FROM player WHERE username IN ('proof_player_$player',
      'proof_player_$((player + 1))', 'proof_player_$((player + 2))', 'proof_player_$((player + 3))'))")"
  return "$code"
}
nobody_turned_away() { # NAME
  same "nobody was turned away" 0 "$(loop "$1" .failed)"
  expect "the API asked fewer than one in a hundred to try again ($(loop "$1" .busy))" \
    test "$(($(loop "$1" .busy) * 100))" -le "$(loop "$1" .asked)"
  expect "fewer than one in a hundred had to ask again on a new connection ($(loop "$1" .again))" \
    test "$(($(loop "$1" .again) * 100))" -le "$(loop "$1" .asked)"
  expect "slow pictures were on their way during the switch" test "$(loop "$1" .pictures)" -ge 5
}
loop() { jq -r "$2" "$LOGS/loop-$1.json"; }

# The seconds are only for what never comes; how long it took is in the record.
wait_for() { # SECONDS SENTENCE COMMAND…
  local began limit=$1 sentence=$2
  began=$(date +%s)
  shift 2
  until "$@"; do
    [ $(($(date +%s) - began)) -lt "$limit" ] || fail "$sentence (not within $limit seconds)"
    sleep 5
  done
  ok "$sentence (after $(($(date +%s) - began)) seconds)"
}
