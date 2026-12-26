"use client";

import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readEvent } from "#src/lib/events.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

type Action = Readonly<{ key: string; label: string; icon: IconName; path: string }>;

/** What a team does most while people play. Each is there only when the event has it. */
export function QuickActions({ info }: Readonly<{ info: EventInfo }>) {
  const { language, gates } = info;
  const t = useTranslator(language);
  const changes = !useReadOnly();
  const { state } = useConsoleRead(eventApi(info), readEvent);
  if (state.kind === "loading") {
    return null;
  }
  const doubles = state.kind === "failed" || state.value.boosts !== false;
  const actions: readonly (Action | false)[] = [
    changes &&
      doubles && {
        key: "boosts",
        label: t("boosts.page.title"),
        icon: "bolt",
        path: "/boosts?new=1",
      },
    changes && {
      key: "awards",
      label: t("studio.menu.give"),
      icon: "award",
      path: "/awards?new=1",
    },
    gates.bigScreen && {
      key: "screen",
      label: t("bigScreen.title"),
      icon: "screen",
      path: "/big-screen",
    },
    gates.codes && { key: "codes", label: t("studio.menu.codes"), icon: "scan", path: "/codes" },
  ];
  return (
    <Toolbar>
      {actions
        .filter((action) => action !== false)
        .map(({ key, label, icon, path }) => (
          <ButtonLink key={key} href={`${eventPages(info)}${path}`}>
            <Icon name={icon} />
            {label}
          </ButtonLink>
        ))}
    </Toolbar>
  );
}
