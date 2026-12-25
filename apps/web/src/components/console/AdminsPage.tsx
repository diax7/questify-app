"use client";

import {
  formatNumber,
  type AdminAccount,
  type AdminSession,
  type Language,
} from "@questify/shared";
import { useMemo, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { ReasonDialog } from "#src/components/console/ActionDialog.tsx";
import { EndSessionsDialog, type SignedIn } from "#src/components/console/EndSessions.tsx";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import {
  ADMINS_API,
  adminSessionsPath,
  endSessionPath,
  readAdminAccounts,
  readAdminSessions,
} from "#src/lib/console-platform.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { clockOf } from "#src/lib/saudi-time.ts";
import { deviceIn } from "#src/lib/staff-sessions.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Signs an admin out on one device, with a reason. The API refuses the session that asks. */
function EndDialog({
  language,
  email,
  session,
  close,
  done,
}: Readonly<{
  language: Language;
  email: string;
  session: AdminSession;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const end = async (reason: string) => {
    const path = endSessionPath(session.id);
    if ((await send({ method: "POST", path, payload: { reason } })) !== null) {
      done(t("console.admins.ended"));
    }
  };
  return (
    <ReasonDialog
      language={language}
      title={t("hq.session.title")}
      body={t("hq.session.body", {
        email: isolate(email),
        device: isolate(deviceIn(session.userAgent, language)),
      })}
      action={t("console.admins.end")}
      danger
      busy={busy}
      cancel={close}
      send={(reason) => void end(reason)}
    />
  );
}

/** Where one admin is signed in, newest use first, read when their drawer opens. */
function Sessions({
  language,
  account,
  changed,
}: Readonly<{ language: Language; account: AdminAccount; changed: () => void }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const read = useConsoleRead(adminSessionsPath(account.id), readAdminSessions);
  const [ending, setEnding] = useState<AdminSession | null>(null);
  const { state } = read;
  useRowsFocus(
    useMemo(() => (state.kind === "ready" ? state.value.map(({ id }) => id) : []), [state]),
  );
  return (
    <>
      <Answer language={language} read={read}>
        {(sessions) =>
          sessions.length === 0 ? (
            <StateView art="guide-sleep" title={t("console.admins.noSessions")} />
          ) : (
            <List
              label={t("console.admins.sessions", {
                count: formatNumber(sessions.length, language),
              })}
            >
              {sessions.map((session) => (
                <ListRow
                  key={session.id}
                  language={language}
                  title={deviceIn(session.userAgent, language)}
                  state={
                    session.current ? (
                      <Badge tone="info">{t("console.admins.current")}</Badge>
                    ) : undefined
                  }
                  facts={[
                    t("console.admins.lastSeen", { time: clockOf(session.lastSeenAt, language) }),
                    t("console.admins.started", { time: clockOf(session.createdAt, language) }),
                    session.ip === null ? null : (
                      <bdi key="ip" dir="ltr">
                        {session.ip}
                      </bdi>
                    ),
                  ]}
                  action={
                    session.current ? undefined : (
                      <Button id={actionId(session.id)} onClick={() => setEnding(session)}>
                        {t("console.admins.end")}
                      </Button>
                    )
                  }
                />
              ))}
            </List>
          )
        }
      </Answer>
      {ending === null ? null : (
        <EndDialog
          language={language}
          email={account.email}
          session={ending}
          close={() => setEnding(null)}
          done={(says) => {
            setEnding(null);
            say(says);
            void read.reload();
            changed();
          }}
        />
      )}
    </>
  );
}

function Admins({
  language,
  admins,
  ownId,
  reload,
}: Readonly<{
  language: Language;
  admins: readonly AdminAccount[];
  ownId: string;
  reload: () => void;
}>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { editing, editHref, close } = useDrawerAddress();
  const [ending, setEnding] = useState<SignedIn | null>(null);
  /** How often all sessions of somebody were ended here: an open drawer reads its list anew then. */
  const [ended, setEnded] = useState(0);
  const open = admins.find(({ id }) => id === editing);
  /** Nobody ends their own sessions here: the API refuses it, and the page would go with them. */
  const menuOf = ({ id, email, sessions }: AdminAccount): MenuItems => [
    id !== ownId &&
      sessions > 0 && {
        label: t("console.staffSessions.open"),
        icon: "signOut",
        danger: true,
        select: () => setEnding({ staffUserId: id, email }),
      },
  ];
  const stateOf = ({ status }: AdminAccount) =>
    status === "active" ? undefined : (
      <Badge tone="danger">{t(`console.admins.status.${status}`)}</Badge>
    );
  return (
    <>
      <List>
        {admins.map((account) => (
          <ListRow
            key={account.id}
            language={language}
            icon="shield"
            title={account.email}
            href={editHref(account.id)}
            state={stateOf(account)}
            facts={[
              t("console.admins.sessions", { count: formatNumber(account.sessions, language) }),
              account.lastSeenAt === null
                ? null
                : t("console.admins.lastSeen", { time: clockOf(account.lastSeenAt, language) }),
            ]}
            menu={menuOf(account)}
          />
        ))}
      </List>
      {open === undefined ? null : (
        <Drawer
          language={language}
          title={<bdi dir="ltr">{open.email}</bdi>}
          state={stateOf(open)}
          menu={menuOf(open)}
          about={open.id}
          close={close}
        >
          <Sessions key={ended} language={language} account={open} changed={reload} />
        </Drawer>
      )}
      {ending === null ? null : (
        <EndSessionsDialog
          language={language}
          who={ending}
          close={() => setEnding(null)}
          done={(says) => {
            setEnding(null);
            setEnded(ended + 1);
            say(says);
            reload();
          }}
        />
      )}
    </>
  );
}

/**
 * Who works in this console (T-709, FR-1785): every platform admin, where they are signed in, and a way to sign them out
 * with a reason. Admin rights are given and taken only from the command line (ADR-405).
 */
export function AdminsPage({
  language,
  ownId,
}: Readonly<{
  language: Language;
  /** The admin who looks at the page. */
  ownId: string;
}>) {
  const t = translatorFor(language);
  const read = useConsoleRead(ADMINS_API, readAdminAccounts);
  return (
    <Stack>
      <PageHeader title={t("console.admins.title")} info={infoTip(t, "console.admins.intro")} />
      <Answer language={language} read={read}>
        {(admins) => (
          <Admins
            language={language}
            admins={admins}
            ownId={ownId}
            reload={() => void read.reload()}
          />
        )}
      </Answer>
    </Stack>
  );
}
