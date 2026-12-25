#!/bin/sh
# Writes the files Prometheus and the Alertmanager read at start from this app's environment (docs/RUNBOOK.md, "Monitoring
# stack on CranL"), and stops the app when the environment Grafana needs is incomplete. Neither Prometheus nor the
# Alertmanager expands environment variables in its configuration, so the values are checked here for their shape (a
# value outside the shape stops the container with the variable's name, never its value) and then written: passwords to
# their own files, everything else into the @NAME@ places of the templates. Grafana reads its own GF_* settings and
# METRICS_PASSWORD (for its data source) from the environment; they are checked here so it never starts with its default
# signing key, an empty admin password or a root address that points nowhere.
#
# Alert email is optional (Q-581), and so is one webhook. With neither, the Alertmanager gets a configuration that sends
# nothing (alerts are still evaluated and show on the Grafana dashboard). With ALERT_SMTP_HOST set, all five ALERT_* mail
# settings are required and checked. With ALERT_WEBHOOK_URL set, every message is also posted there as JSON (the
# Alertmanager's own format), with ALERT_WEBHOOK_TOKEN as a bearer token when that is set too. MONITORING_ENVIRONMENT names the
# environment in the messages; RUNBOOK_BASE_URL (optional) is the address their "What to do" link starts with; unset or empty
# it is the repository on GitHub.
set -eu
# shellcheck disable=SC3040 # BusyBox ash (this image) supports pipefail.
set -o pipefail

TEMPLATES=/etc/questify
OUT=/tmp
NEWLINE=$(printf '\nx')
NEWLINE=${NEWLINE%x}
DEFAULT_RUNBOOK_BASE_URL=https://github.com/diax7/questify-app/blob/main/

fail() {
  echo "render-config: $1" >&2
  exit 1
}

# one_line NAME PATTERN SHAPE: the variable is set, is one line, and matches the extended regular expression.
one_line() {
  eval "value=\${$1:-}"
  [ -n "$value" ] || fail "$1 is not set; it must be $3"
  case $value in
  *"$NEWLINE"*) fail "$1 has more than one line; it must be $3" ;;
  esac
  printf '%s' "$value" | grep -Eq "$2" || fail "$1 is not in the expected shape; it must be $3"
}

# check: the same, for the settings docs/RUNBOOK.md lists.
check() {
  one_line "$@"
}

# Another ALERT_* setting left over without the host is a half-finished email setup, not a choice: it stops the app.
refuse_half_email() {
  for name in ALERT_SMTP_USER ALERT_SMTP_PASSWORD ALERT_MAIL_FROM ALERT_MAIL_TO; do
    eval "value=\${$name:-}"
    [ -z "$value" ] || fail "ALERT_SMTP_HOST is not set but $name is; set all five ALERT_* settings to turn alert email on, or remove them all"
  done
  echo "render-config: alert email off: no ALERT_SMTP_HOST"
}

check_email() {
  check ALERT_SMTP_PASSWORD '^[^[:cntrl:]]+$' "the SMTP password, on one line"
  check ALERT_SMTP_HOST '^[A-Za-z0-9.-]+:[0-9]{2,5}$' "host:port, like smtp.example.com:587"
  check ALERT_SMTP_USER '^[A-Za-z0-9._@+-]{1,128}$' "the SMTP user name"
  check ALERT_MAIL_FROM '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' "an email address"
  check ALERT_MAIL_TO '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' "an email address"
  printf '%s' "$ALERT_SMTP_PASSWORD" >"$OUT/smtp-password"
}

# The address goes to a file and never into a message: a webhook's address is often its password.
check_webhook() {
  one_line ALERT_WEBHOOK_URL '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^[:space:]]*)?$' "an https address"
  printf '%s' "$ALERT_WEBHOOK_URL" >"$OUT/webhook-url"
  if [ -n "${ALERT_WEBHOOK_TOKEN:-}" ]; then
    one_line ALERT_WEBHOOK_TOKEN '^[^[:space:]]+$' "the webhook's bearer token, without spaces"
    printf '%s' "$ALERT_WEBHOOK_TOKEN" >"$OUT/webhook-token"
  fi
}

# leave_out NAME: drops the parts of the Alertmanager's file between `# NAME:` and `# :NAME`.
leave_out() {
  sed "/^ *# $1:\$/,/^ *# :$1\$/d"
}

render_alertmanager() {
  mail="cat"
  webhook="cat"
  token="cat"
  [ -n "${ALERT_SMTP_HOST:-}" ] || mail="leave_out mail"
  [ -n "${ALERT_WEBHOOK_URL:-}" ] || webhook="leave_out webhook"
  [ -n "${ALERT_WEBHOOK_TOKEN:-}" ] || token="leave_out token"
  check MONITORING_ENVIRONMENT '^[a-z][a-z0-9-]{1,23}$' "a short lower-case name, like staging"
  RUNBOOK_BASE_URL=${RUNBOOK_BASE_URL:-$DEFAULT_RUNBOOK_BASE_URL}
  check RUNBOOK_BASE_URL '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*/$' "an https address ending in /, like $DEFAULT_RUNBOOK_BASE_URL"
  sed \
    -e "s|@ALERT_SMTP_HOST@|${ALERT_SMTP_HOST:-}|g" \
    -e "s|@ALERT_SMTP_USER@|${ALERT_SMTP_USER:-}|g" \
    -e "s|@ALERT_MAIL_FROM@|${ALERT_MAIL_FROM:-}|g" \
    -e "s|@ALERT_MAIL_TO@|${ALERT_MAIL_TO:-}|g" \
    "$TEMPLATES/alertmanager.yml.in" | $mail | $webhook | $token >"$OUT/alertmanager.yml"
  sed -e "s|@MONITORING_ENVIRONMENT@|$MONITORING_ENVIRONMENT|g" \
    -e "s|@RUNBOOK_BASE_URL@|$RUNBOOK_BASE_URL|g" \
    "$TEMPLATES/questify.email.tmpl.in" >"$OUT/questify.email.tmpl"
}

[ -d /data ] && [ -w /data ] ||
  fail "/data is not a directory this container's user ($(id -un), uid $(id -u)) can write; mount the volume on /data and make that user its owner (docs/RUNBOOK.md, \"Monitoring stack on CranL\")"
# The password is written unquoted into Grafana's data source file, so it may hold only characters that mean nothing in YAML.
check METRICS_PASSWORD '^[A-Za-z0-9._~-]{24,}$' "at least 24 characters from A-Z, a-z, 0-9 and . _ ~ -"
# shellcheck disable=SC2016 # the pattern is a regular expression; its dollar signs are literal.
check METRICS_PASSWORD_HASH '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$' "the bcrypt hash of METRICS_PASSWORD"
check GF_SECURITY_ADMIN_PASSWORD '^[^[:space:]]{24,}$' "at least 24 characters, no spaces"
check GF_SECURITY_SECRET_KEY '^[^[:space:]]{32,}$' "at least 32 characters, no spaces"
check GF_SERVER_ROOT_URL '^https://[A-Za-z0-9.-]+(:[0-9]+)?/grafana/$' "the public https address of this app followed by /grafana/"

umask 077
if [ -n "${ALERT_SMTP_HOST:-}" ]; then
  check_email
else
  refuse_half_email
fi
if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
  check_webhook
elif [ -n "${ALERT_WEBHOOK_TOKEN:-}" ]; then
  fail "ALERT_WEBHOOK_TOKEN is set but ALERT_WEBHOOK_URL is not; set both, or remove the token"
fi
if [ -n "${ALERT_SMTP_HOST:-}${ALERT_WEBHOOK_URL:-}" ]; then
  render_alertmanager
else
  cp "$TEMPLATES/alertmanager.nomail.yml" "$OUT/alertmanager.yml"
  echo "render-config: nobody is told about alerts; they show on the Grafana dashboard only"
fi
printf '%s' "$METRICS_PASSWORD" >"$OUT/metrics-password"
printf "basic_auth_users:\n  questify-metrics: '%s'\n" "$METRICS_PASSWORD_HASH" >"$OUT/web.yml"
