"""status: which alerts the page shows."""
import json
import unittest
from unittest import mock

from kit import people, status


def alert(name, severity="page"):
    return {"labels": {"alertname": name, "severity": severity}, "annotations": {"summary": f"about {name}"}}


class Alerts(unittest.TestCase):
    def shown(self, *alerts):
        """The names the page shows for these alerts, and whether it still calls everything well."""
        said, page = [], status.Page()
        with (mock.patch.object(status.docker, "inside", lambda *_, **__: json.dumps(alerts)),
              mock.patch.object(status.base, "say", said.append)):
            status._alerts(mock.Mock(on={"monitoring"}), page)
        return [name for name in (one["labels"]["alertname"] for one in alerts) if name in "".join(said)], page.well

    def test_shows_what_rings_and_a_restore_test_that_did_not_pass_too(self):
        for name in ("QuestifyServerRestoreTestOverdue", "QuestifyServerRestoreTestFailed", "QuestifyServerDiskFilling"):
            with self.subTest(name):
                self.assertEqual(([name], False), self.shown(alert(name, "warning")))

    def test_leaves_out_good_news_and_the_trial_alert(self):
        self.assertEqual(([], True), self.shown(alert("QuestifyServerRestoreTestPassed", "info"), alert(f"{people.TEST_ALERT}a1b2")))
