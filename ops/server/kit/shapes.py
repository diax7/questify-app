"""What a setting's value must look like. Each check answers None when the value is fine, else the rest of the sentence
"<NAME> ...". No answer ever repeats the value. The API and the web app check the same again when they start; the tests hold
both to the same verdict (ops/server/settings.test.ts)."""
import base64
import binascii
import json
import re

HOST = r"([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]"
EMAIL = r"[^\s@<>\"]+@[^\s@<>\"]+\.[A-Za-z]{2,}"
GOOGLE_TOKENS = "https://oauth2.googleapis.com/token"
# The numbers inside a key file that say which kind of key it is (EC on the P-256 curve; RSA).
EC_KEY, P256, RSA_KEY = (bytes.fromhex(text) for text in
                         ("06072a8648ce3d0201", "06082a8648ce3d030107", "06092a864886f70d010101"))


def pattern(expression, sentence):
    compiled = re.compile(expression)
    return lambda value: None if compiled.fullmatch(value) else sentence


def number(low, high):
    def check(value):
        fits = re.fullmatch(r"[0-9]{1,9}", value) and low <= int(value) <= high
        return None if fits else f"must be a whole number from {low} to {high}"
    return check


def one_of(*words):
    return lambda value: None if value in words else f"must be {' or '.join(words)}"


def _pem(text, kind):
    """The bytes inside `-----BEGIN <kind>-----`, or None."""
    found = re.search(rf"-----BEGIN ({kind})-----\s*(.+?)\s*-----END \1-----", text, re.S)
    if not found:
        return None
    try:
        return base64.b64decode(re.sub(r"\s", "", found[2]), validate=True)
    except (binascii.Error, ValueError):
        return None


def apple_key(text):
    inside = _pem(text, "PRIVATE KEY|EC PRIVATE KEY") or b""
    return None if P256 in inside else "must be the .p8 key file from the Apple Developer account"


def private_key(text):
    return None if _pem(text, "[A-Z ]*PRIVATE KEY") else "must be a private key without a password, in PEM form"


def certificate(text):
    return None if _pem(text, "CERTIFICATE") else "must be a certificate in PEM form"


def _is_rsa(text):
    inside = _pem(text, "PRIVATE KEY")
    return RSA_KEY in inside if inside else _pem(text, "RSA PRIVATE KEY") is not None


def google_key(text, fields=("client_email", "private_key", "token_uri")):
    try:
        key = json.loads(text)
    except ValueError:
        return "is not a key file: take the whole JSON file as Google gives it"
    if not isinstance(key, dict) or key.get("type") != "service_account":
        return "is not a service account's key file"
    missing = [field for field in fields if not isinstance(key.get(field), str) or not key[field]]
    if missing:
        return f"lacks {', '.join(missing)}: download the key file again"
    if key["token_uri"] != GOOGLE_TOKENS:
        return f"must have the token_uri {GOOGLE_TOKENS}"
    return None if _is_rsa(key["private_key"]) else "holds no usable private key: download the key file again"


def firebase_key(text):
    wrong = google_key(text, ("project_id", "client_email", "private_key", "token_uri"))
    if wrong:
        return wrong
    fits = re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", json.loads(text)["project_id"])
    return None if fits else "has a project_id that is not a Google Cloud project"


CHECKS = {
    "host": pattern(rf"(?=.{{4,253}}\Z){HOST}", "must be a name like play.example.sa, in small letters, without https://"),
    "email": pattern(EMAIL, "must be one email address"),
    "text": pattern(r"[^\x00-\x1f\x7f]{1,1000}", "must be one line of text"),
    "word": pattern(r"[^\s\x00-\x1f\x7f]{1,1000}", "must be one word, without spaces"),
    "version": pattern(r"[0-9]+(\.[0-9]+){1,2}", "must be a version like 1.2.3"),
    "on-off": one_of("on", "off"),
    "build-pull": one_of("build", "pull"),
    "path-host": one_of("path", "host"),
    "apple-id": pattern(r"[A-Z0-9]{10}", "must be the 10 capital letters and digits from the Apple Developer account"),
    "bundle-id": pattern(r"[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+", "must be the app's bundle id, like app.questify.mobile"),
    "package": pattern(r"[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+",
                       "must be the app's Android package, like app.questify.mobile"),
    "fingerprints": pattern(r"(?i)[0-9a-f]{2}(:[0-9a-f]{2}){31}(\s*,\s*[0-9a-f]{2}(:[0-9a-f]{2}){31})*",
                            "must be a SHA-256 fingerprint as Play Console shows it: 32 pairs with colons"),
    "app-store": pattern(r"https://apps\.apple\.com/\S+", "must be an https link on apps.apple.com"),
    "play-store": pattern(r"https://play\.google\.com/\S+", "must be an https link on play.google.com"),
    "https": pattern(r"https://[A-Za-z0-9.-]+(:[0-9]+)?(/\S*)?", "must be an https address"),
    "https-folder": pattern(r"https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*/", "must be an https address ending in /"),
    "host-port": pattern(rf"{HOST}(:[0-9]{{2,5}})?", "must be a name like objectstore.example.sa, without https://"),
    "host-port-needed": pattern(r"[A-Za-z0-9.-]+:[0-9]{2,5}", "must be a name and a port, like smtp.example.sa:587"),
    "smtp-user": pattern(r"[A-Za-z0-9._@+-]{1,128}", "must be the mail server's user name"),
    "bucket": pattern(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", "must be a bucket name"),
    "hour": number(0, 23),
    "days": number(1, 14),
    "days-kept": number(2, 30),
    "port": number(1, 65535),
    "pool": number(1, 200),
    "key-number": number(1, 255),
    "secret": pattern(r"\S{32,}", "must be at least 32 characters without spaces"),
    "bcrypt": pattern(r"\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}", "must be a bcrypt hash"),
    "google-key": google_key,
    "firebase-key": firebase_key,
    "apple-key": apple_key,
    "private-key": private_key,
    "certificate": certificate,
}
