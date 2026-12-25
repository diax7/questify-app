"use client";

import { formatNumber, type SouvenirRule } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import { SouvenirDrawer } from "#src/components/souvenirs/SouvenirDrawer.tsx";
import { SouvenirRow } from "#src/components/souvenirs/SouvenirRow.tsx";
import {
  useSouvenirActions,
  useSouvenirMenu,
  useSouvenirs,
  type Place,
  type Souvenirs,
} from "#src/components/souvenirs/use-souvenirs.tsx";
import { SponsorBadgesScope } from "#src/components/SponsorBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** The page's name, the one thing to press, and what the server could not send by itself, when there is any. */
function Head({
  language,
  souvenirs: { changes, waiting },
  busy,
  add,
  send,
}: Readonly<{
  language: Place["language"];
  souvenirs: Souvenirs;
  busy: boolean;
  add: () => void;
  send: () => void;
}>) {
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("souvenir.title")}
      beside={
        changes && waiting > 0 ? (
          <Button changes disabled={busy} aria-busy={busy} onClick={send}>
            {t("office.sendWaiting", { count: formatNumber(waiting, language) })}
          </Button>
        ) : undefined
      }
      primary={
        changes ? (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("studio.empty.souvenirs.action")}
          </Button>
        ) : undefined
      }
    />
  );
}

const isDraft = ({ status }: SouvenirRule): boolean => status === "draft";

/** Which form the address opens: a new one, or a draft; whatever cannot be changed any more has none. */
function useOpenDrawer({ list, rules, changes }: Souvenirs) {
  const drawers = useDrawerAddress();
  const { editing, adding, close } = drawers;
  const { say } = useToast();
  const opened = useOpened(changes ? rules.filter(isDraft) : [], editing);
  const open = changes && (adding || opened !== null);
  const answered = useAnswered(open, close);
  const asked = adding || editing !== null;
  useDropDeadLink(list !== undefined && asked && !open, close);
  const done = (says: string) => (open ? answered({ says, settled: true }) : say(says));
  return { drawers, opened, open, done };
}

/** One row for each souvenir; a draft opens its form, and nothing of an archived event can be changed. */
function Rows({
  language,
  souvenirs: { rules, changes, stages },
  editHref,
  activate,
  menuOf,
}: Readonly<{
  language: Place["language"];
  souvenirs: Souvenirs;
  editHref: (id: string) => string;
  activate: (rule: SouvenirRule) => void;
  menuOf: (rule: SouvenirRule) => MenuItems;
}>) {
  const t = useTranslator(language);
  return (
    <List label={t("souvenir.title")}>
      {rules.map((rule) => {
        const draft = changes && isDraft(rule);
        return (
          <SouvenirRow
            key={rule.id}
            language={language}
            rule={rule}
            stages={stages}
            href={draft ? editHref(rule.id) : undefined}
            activate={draft ? () => activate(rule) : undefined}
            menu={changes ? menuOf(rule) : []}
          />
        );
      })}
    </List>
  );
}

/** The souvenirs an event gives its players to keep (FR-723, FR-1622): frames, titles and a character. */
function SouvenirShelf(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const souvenirs = useSouvenirs(place);
  const { api, read, trail, rules, changes, stages } = souvenirs;
  const { drawers, opened, open, done } = useOpenDrawer(souvenirs);
  const { editHref, add, close } = drawers;
  const actions = useSouvenirActions(language, souvenirs, done);
  const menuOf = useSouvenirMenu(language, actions, `${eventPages(place)}/prizes`);
  return (
    <Stack>
      <Head
        language={language}
        souvenirs={souvenirs}
        busy={actions.busy}
        add={add}
        send={() => void actions.sendWaiting()}
      />
      <Awaited language={language} read={read}>
        {rules.length === 0 ? (
          <StateView
            art="guide-gift"
            title={t("studio.empty.souvenirs")}
            action={
              <FirstAction onClick={changes ? add : undefined}>
                {t("studio.empty.souvenirs.action")}
              </FirstAction>
            }
          />
        ) : (
          <Rows
            language={language}
            souvenirs={souvenirs}
            editHref={editHref}
            activate={actions.activate}
            menuOf={menuOf}
          />
        )}
      </Awaited>
      {open ? (
        <SouvenirDrawer
          key={opened?.id ?? "new"}
          language={language}
          api={api}
          rule={opened}
          stages={stages}
          needs={trail}
          menu={opened === null ? [] : menuOf(opened)}
          close={close}
          done={done}
        />
      ) : null}
      {actions.dialog}
      {actions.removal}
    </Stack>
  );
}

/** The page of the event's souvenirs, each with the sponsor it is given by. */
export function SouvenirsPage(place: Place) {
  return (
    <SponsorBadgesScope organizerId={place.organizerId} eventId={place.eventId}>
      <SouvenirShelf {...place} />
    </SponsorBadgesScope>
  );
}
