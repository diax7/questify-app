"""Asking Questify the way a visitor does: over HTTPS, by name, through the door of this machine."""
import http.client
import json
import os
import socket
import ssl
import time

from kit import base
from kit.base import LOGS

ACCESS_LOG = f"{LOGS}/edge/access.log"


class NoCertificate(Exception):
    """The door has no certificate for that name (yet)."""


def ask(settings, name, path, timeout=10, trusted=False):
    """(status, body) of one GET. The certificate is only looked at when `trusted`: during a switch the question is whether the
    app answers, not whether the certificate is good."""
    host, port = settings.get(name), int(settings.get("HTTPS_PORT"))
    context = ssl.create_default_context()
    if not trusted:
        context.check_hostname, context.verify_mode = False, ssl.CERT_NONE
    plain = socket.create_connection(("127.0.0.1", port), timeout)
    try:
        secure = context.wrap_socket(plain, server_hostname=host)
    except ssl.SSLError as error:
        plain.close()
        raise NoCertificate(str(error)) from None
    connection = http.client.HTTPConnection(host, port, timeout=timeout)
    connection.sock = secure
    try:
        connection.request("GET", path, headers={"Host": host if port == 443 else f"{host}:{port}", "User-Agent": "questify-kit"})
        answer = connection.getresponse()
        return answer.status, answer.read(200_000)
    finally:
        connection.close()


def certificate(settings, name, timeout=10):
    """When the certificate of a name ends (seconds since 1970), or a sentence about what is wrong with it."""
    host, port = settings.get(name), int(settings.get("HTTPS_PORT"))
    try:
        with socket.create_connection(("127.0.0.1", port), timeout) as plain, \
                ssl.create_default_context().wrap_socket(plain, server_hostname=host) as secure:
            return ssl.cert_time_to_seconds(secure.getpeercert()["notAfter"])
    except ssl.SSLCertVerificationError as error:
        return error.verify_message or "it is not trusted"
    except ssl.SSLError:
        return "there is none yet"
    except OSError:
        return "the door does not answer"


# What a visitor needs, one question for each way in: (name, path, what it proves).
VISITS = (
    ("API_HOST", "/readyz", "the API and its database"),
    ("WEB_HOST", "/en/sign-in", "the website"),
    ("WEB_HOST", "/v1/config", "the website's way to the API"),
    ("CONSOLE_HOST", "/en/sign-in", "the staff console"),
)


def visit(settings, visits=VISITS, timeout=10):
    """Goes through the visits; returns [(what, sentence)] of those that failed."""
    failed = []
    for name, path, what in visits:
        try:
            status, _ = ask(settings, name, path, timeout)
            if status != 200:
                failed.append((what, f"answered {status}"))
        except NoCertificate:
            failed.append((what, "has no certificate"))
        except (OSError, http.client.HTTPException) as error:
            failed.append((what, f"did not answer ({type(error).__name__})"))
    return failed


class AccessLog:
    """Counts the answers the door gave since this was made: how many, and how many of them were failures of ours (5xx).
    The dashboard's own page does not count."""

    def __init__(self, settings):
        self.hosts = {settings.get(name) for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST")}
        self.file = None
        self.total = self.bad = 0
        self._open(at_end=True)

    def _open(self, at_end):
        try:
            self.file = open(ACCESS_LOG, encoding="utf-8", errors="replace")  # noqa: SIM115 (kept open to follow the file)
            if at_end:
                self.file.seek(0, os.SEEK_END)
        except FileNotFoundError:
            self.file = None

    def look(self):
        if self.file is None:
            self._open(at_end=False)
        while self.file:
            for line in self.file:
                self._count(line)
            # The door starts a new file when this one is full.
            if not os.path.exists(ACCESS_LOG) or os.stat(ACCESS_LOG).st_ino == os.fstat(self.file.fileno()).st_ino:
                break
            self.file.close()
            self._open(at_end=False)
        return self.total, self.bad

    def _count(self, line):
        try:
            entry = json.loads(line)
            status, host = entry["status"], entry["request"]["host"].partition(":")[0]
        except (ValueError, KeyError):
            return
        if host in self.hosts:
            self.total += 1
            self.bad += status >= 500


def wait_until_it_answers(settings, seconds):
    """After an opening: until every visit works. Returns what still fails when the time is over."""
    end = time.monotonic() + seconds
    while True:
        failed = visit(settings)
        if not failed or time.monotonic() > end:
            return failed
        base.log(f"not yet: {failed}")
        time.sleep(2)
