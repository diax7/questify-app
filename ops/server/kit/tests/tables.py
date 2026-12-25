"""Databases without PostgreSQL: which migrations each has had, and what is written down about them. Behind the kit's real code, so that
a version can be followed through an upgrade, a failure, the way back and a restore."""
import json
import re
from unittest import mock

from kit import database

SETTINGS = mock.Mock(get=lambda name, default="": "x")


class Tables:
    def __init__(self, **images):
        """`images`: what the API image of each version holds, as {migration: why a version without it cannot work with it}."""
        self.images = images
        self.had = {"database": set(), "restored": set()}
        self.brought = {"database": {}, "restored": {}}
        # Invitations that had not left: (campaigns, messages), or None where the tables are older than invitations are.
        self.invitations, self.held = None, []

    def patches(self):
        return (
            mock.patch.multiple(database, all_migrations=lambda image: list(self.images[image].items()), sql=self._sql,
                                applied=lambda service, name: self.had[service] if name == "questify" else set()),
            mock.patch.object(database.docker, "tool", self._tool),
        )

    def copy(self):
        """The live database is brought back as it is now."""
        self.had["restored"], self.brought["restored"] = set(self.had["database"]), dict(self.brought["database"])

    def _sql(self, text, service="database", _name="postgres", _what=None):
        if "FROM questify_brought" in text:
            return json.dumps([[name, *facts] for name, facts in self.brought[service].items()])
        if "to_regclass('invitation_channel_hold')" in text:
            return "invitation_channel_hold" if self.invitations else ""
        if "FROM invitation_campaign" in text:
            return "|".join(map(str, self.invitations))
        if "INTO invitation_channel_hold" in text:
            self.held.append(service)
            return ""
        listed = re.search(r"INSERT INTO questify_brought .*jsonb_array_elements\('(.*)'\) AS one", text, re.S)
        for name, *facts in json.loads(listed[1].replace("''", "'")):
            self.brought[service][name] = facts
        return ""

    def _tool(self, *command, image, environment, **_):
        if "--verify" in command:
            return '{"ok": true}'
        self.had["restored" if environment else "database"] |= set(self.images[image])
        return "{}"
