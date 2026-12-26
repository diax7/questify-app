"use client";

import {
  formatNumber,
  type ErasedPlayer,
  type Language,
  type MessageKey,
  type PlayerRecord,
  type RevealedContacts,
} from "@questify/shared";
import { useState, type ComponentType } from "react";
import { OnePage } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import {
  BanDialog,
  GiveBackDialog,
  LiftDialog,
  RenameDialog,
  ResetDialog,
  RevealDialog,
  TiersDialog,
  type ActionProps,
} from "#src/components/console/PlayerActions.tsx";
import { DataRequests, PlayerEvents } from "#src/components/console/PlayerHistory.tsx";
import { EraseDialog, ExportDialog } from "#src/components/console/PlayerLegal.tsx";
import { PlayerPoints } from "#src/components/console/PlayerPoints.tsx";
import { PlayerProfile } from "#src/components/console/PlayerProfile.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { playerPath, readRecord } from "#src/lib/console-players.ts";
import { translatorFor } from "#src/lib/language.ts";
import { dayOf } from "#src/lib/saudi-time.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** What an admin can do with the account, each in a dialog of its own. */
type Act =
  | "reveal"
  | "rename"
  | "reset"
  | "giveBack"
  | "export"
  | "ban"
  | "lift"
  | "revoke"
  | "restore"
  | "erase";

/** Everything that can be done with the account; what takes something away stands last, in red. */
function menuOf(
  { player, achievements }: PlayerRecord,
  open: (act: Act) => void,
  t: ReturnType<typeof translatorFor>,
): MenuItems {
  const banned = player.status === "banned";
  return [
    { label: t("console.player.rename"), icon: "edit", select: () => open("rename") },
    { label: t("console.player.reset"), icon: "signOut", select: () => open("reset") },
    !banned && {
      label: t("hq.player.giveBack"),
      icon: "mail",
      select: () => open("giveBack"),
    },
    achievements.some((tier) => tier.revoked) && {
      label: t("console.player.tiers.restore"),
      icon: "award",
      select: () => open("restore"),
    },
    {
      label: t("console.player.legal.export"),
      icon: "arrowDown",
      select: () => open("export"),
    },
    banned &&
      achievements.some((tier) => !tier.revoked) && {
        label: t("console.player.tiers.revoke"),
        icon: "award",
        danger: true,
        select: () => open("revoke"),
      },
    !banned && {
      label: t("console.player.ban"),
      icon: "blocked",
      danger: true,
      select: () => open("ban"),
    },
    {
      label: t("console.player.legal.erase"),
      icon: "trash",
      danger: true,
      select: () => open("erase"),
    },
  ];
}

/** The dialog of each action. */
const DIALOGS: Readonly<
  Record<
    Act,
    ComponentType<
      ActionProps & Readonly<{ reveal: (contacts: RevealedContacts) => void; reload: () => void }>
    >
  >
> = {
  reveal: RevealDialog,
  rename: RenameDialog,
  reset: ResetDialog,
  giveBack: GiveBackDialog,
  export: ExportDialog,
  ban: BanDialog,
  lift: LiftDialog,
  revoke: (props) => <TiersDialog {...props} action="revoke" />,
  restore: (props) => <TiersDialog {...props} action="restore" />,
  erase: EraseDialog,
};

const TABS = ["profile", "events", "points"] as const;
const TAB_NAMES = {
  profile: "console.player.profile",
  events: "console.player.events",
  points: "hq.player.points",
} as const satisfies Record<(typeof TABS)[number], MessageKey>;

type Back = Readonly<{ href: string; label: string }>;

/** Who it is at a glance: their picture and name, their level, and how they are reached, masked. */
function Head({
  language,
  record,
  back,
  open,
}: Readonly<{
  language: Language;
  record: PlayerRecord;
  back: Back;
  open: (act: Act) => void;
}>) {
  const t = translatorFor(language);
  const { player, contacts } = record;
  const banned = player.status === "banned";
  const name = `@${player.username}`;
  return (
    <PageHeader
      title={
        <>
          <span className={styles.face}>
            <Avatar
              name={player.avatar}
              frame={player.frame}
              username={player.username}
              size={56}
            />
          </span>
          <bdi dir="auto">{name}</bdi>
        </>
      }
      tab={name}
      back={back}
      state={banned ? <Badge tone="danger">{t("console.players.status.banned")}</Badge> : null}
      meta={
        <Facts
          facts={[
            t("level.number", { level: formatNumber(player.level, language) }),
            <bdi key="xp">{t("explore.xp", { xp: formatNumber(player.xp, language) })}</bdi>,
            ...[contacts.phone, contacts.email].map((contact) =>
              contact === null ? null : (
                <bdi key={contact} dir="ltr">
                  {contact}
                </bdi>
              ),
            ),
          ]}
        />
      }
      primary={
        banned ? (
          <Button variant="primary" onClick={() => open("lift")}>
            {t("console.player.lift")}
          </Button>
        ) : undefined
      }
      menu={<RowMenu language={language} title={name} items={menuOf(record, open, t)} />}
    />
  );
}

/** The account of somebody who is still there: who they are, then their profile, their events or their points. */
function Account({
  language,
  record,
  back,
  reload,
}: Readonly<{ language: Language; record: PlayerRecord; back: Back; reload: () => void }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const [tab, show] = useTab(TABS);
  const [act, setAct] = useState<Act | null>(null);
  const [shown, setShown] = useState<RevealedContacts | null>(null);
  const Asked = act === null ? null : DIALOGS[act];
  return (
    <>
      <Head language={language} record={record} back={back} open={setAct} />
      <Tabs
        label={`@${record.player.username}`}
        items={TABS.map((key) => ({
          key,
          label: t(TAB_NAMES[key]),
          current: key === tab,
          select: () => show(key),
        }))}
      />
      {tab === "profile" ? (
        <PlayerProfile
          language={language}
          record={record}
          shown={shown}
          reveal={() => setAct("reveal")}
        />
      ) : null}
      {tab === "events" ? <PlayerEvents language={language} record={record} /> : null}
      {tab === "points" ? (
        <PlayerPoints language={language} playerId={record.player.id} events={record.events} />
      ) : null}
      {Asked === null ? null : (
        <Asked
          language={language}
          record={record}
          close={() => setAct(null)}
          done={(says) => {
            setAct(null);
            say(says);
            reload();
          }}
          reveal={(contacts) => {
            setAct(null);
            setShown(contacts);
            reload();
          }}
          reload={reload}
        />
      )}
    </>
  );
}

/** A deleted account: that it is gone, and the requests about its data. Nothing can be done with it (FR-1776). */
function Erased({
  language,
  record: { player, legalRequests },
  back,
}: Readonly<{ language: Language; record: ErasedPlayer; back: Back }>) {
  const t = translatorFor(language);
  return (
    <>
      <PageHeader
        title={t("console.player.erasedTitle")}
        back={back}
        meta={
          <Facts
            facts={[
              t("console.players.joined", { date: dayOf(player.createdAt, language) }),
              player.deletedAt === null
                ? null
                : t("hq.player.erasedOn", { date: dayOf(player.deletedAt, language) }),
            ]}
          />
        }
      />
      <StateView art="gate-closed" title={t("console.player.legal.noRestore")} />
      <DataRequests language={language} entries={legalRequests} />
    </>
  );
}

/**
 * One player in the console (T-704, FR-1774, FR-1775, FR-1702): who they are, what they did in their events, what was
 * done about them, and the actions of the Questify team, each with its reason. The API writes down every look.
 */
export function PlayerPage({
  language,
  playerId,
}: Readonly<{ language: Language; playerId: string }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(playerPath(playerId), readRecord);
  const back = { href: `/${language}/console/players`, label: t("console.player.back") };
  return (
    <OnePage language={language} read={read} title={t("console.players.title")} back={back}>
      {(record) =>
        "contacts" in record ? (
          <Account
            language={language}
            record={record}
            back={back}
            reload={() => void read.reload()}
          />
        ) : (
          <Erased language={language} record={record} back={back} />
        )
      }
    </OnePage>
  );
}
