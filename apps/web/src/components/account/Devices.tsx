"use client";

import type { Language } from "@questify/shared";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import type { Change } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useFreshChange } from "#src/components/organizer/use-fresh-change.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { clockOf } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import {
  deviceIcon,
  deviceIn,
  readStaffSessions,
  type StaffSession,
} from "#src/lib/staff-sessions.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const API = "/v1/staff";
const NONE: readonly StaffSession[] = [];

/**
 * Signs the account out elsewhere: it asks first, and the code from an email comes in between unless this sign-in is
 * fresh (T-810c). The database checks that, not only this page. After a refusal the list is read again: that device may
 * have signed out by itself.
 */
function useSignOut(language: Language, refresh: () => Promise<unknown>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { ask, dialog: question } = useConfirmation(language);
  const { make, dialog: code } = useFreshChange(language, API);
  const end = async (change: Change, says: string) => {
    if (!(await make(change, () => say(says)))) {
      await refresh();
    }
  };
  const one = ({ id, userAgent, createdAt }: StaffSession) =>
    ask({
      title: t("myDevices.confirmOne", { device: isolate(deviceIn(userAgent, language)) }),
      body: t("myDevices.confirmOneBody"),
      facts: <Muted>{t("office.signedIn", { date: clockOf(createdAt, language) })}</Muted>,
      confirmLabel: t("myDevices.signOut"),
      tone: "danger",
      run: () => end({ method: "DELETE", path: `/sessions/${id}` }, t("myDevices.doneOne")),
    });
  const others = () =>
    ask({
      title: t("myDevices.confirmOthers"),
      body: t("office.needNewCode"),
      confirmLabel: t("myDevices.signOut"),
      tone: "danger",
      run: () =>
        end(
          { method: "POST", path: "/sessions/end-others", payload: {} },
          t("myDevices.doneOthers"),
        ),
    });
  return { one, others, question, code };
}

/** One browser signed in to the account: this one says so, every other one can be signed out. */
function DeviceRow({
  language,
  session,
  signOut,
}: Readonly<{ language: Language; session: StaffSession; signOut: () => void }>) {
  const t = translatorFor(language);
  const row = {
    language,
    icon: deviceIcon(session.userAgent),
    title: deviceIn(session.userAgent, language),
  };
  return session.current ? (
    <ListRow {...row} state={<Badge tone="info">{t("myDevices.thisDevice")}</Badge>} />
  ) : (
    <ListRow
      {...row}
      facts={[
        <Ago
          key="used"
          iso={session.lastSeenAt}
          language={language}
          says={(date) => t("myDevices.usedOn", { date })}
        />,
      ]}
      action={<Button onClick={signOut}>{t("myDevices.signOut")}</Button>}
    />
  );
}

/** The browsers signed in to the account (T-810c): this one first, and the way out of every other one. */
export function Devices({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const read = useEventRead(`${API}/sessions`, readStaffSessions, API);
  const sessions = read.state.kind === "ready" ? read.state.value : NONE;
  const { one, others, question, code } = useSignOut(language, read.refresh);
  return (
    <PagePart
      title={t("myDevices.title")}
      aside={
        sessions.some(({ current }) => !current) ? (
          <Button onClick={others}>{t("myDevices.signOutOthers")}</Button>
        ) : undefined
      }
    >
      <Awaited language={language} read={read}>
        <List label={t("myDevices.title")}>
          {sessions.map((session) => (
            <DeviceRow
              key={session.id}
              language={language}
              session={session}
              signOut={() => one(session)}
            />
          ))}
        </List>
      </Awaited>
      {question}
      {code}
    </PagePart>
  );
}
