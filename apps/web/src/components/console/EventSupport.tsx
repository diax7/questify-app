"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReasonDialog } from "#src/components/console/ActionDialog.tsx";
import styles from "#src/components/console/console.module.css";
import { useChange } from "#src/components/organizer/use-change.ts";
import { clockIn } from "#src/lib/clock.ts";
import type { SupportGrant } from "#src/lib/console-organizers.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Row, Rows, Section } from "#src/ui/Section.tsx";

type Kind = SupportGrant["kind"];
type Event = Readonly<{ id: string; name: string }>;

/** What somebody has who took one of the two ways in (T-712). */
const HAS = {
  view: "support.kindView",
  edit: "support.kindEdit",
} as const satisfies Record<Kind, MessageKey>;

/** Opens the event for 15 minutes, to look or to change, with a reason the Admin log keeps. */
function OpenDialog({
  language,
  kind,
  event,
  close,
  goTo,
}: Readonly<{
  language: Language;
  kind: Kind;
  event: Event;
  close: () => void;
  goTo: () => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const open = async (reason: string) => {
    const path = `/v1/admin/events/${event.id}/support`;
    if ((await send({ method: "POST", path, payload: { kind, reason } })) !== null) {
      close();
      goTo();
    }
  };
  return (
    <ReasonDialog
      language={language}
      title={t(`hq.support.${kind}.title`, { name: isolate(event.name) })}
      body={t(`hq.support.${kind}.body`)}
      label={t("support.reason")}
      action={t("console.open")}
      busy={busy}
      cancel={close}
      send={(reason) => void open(reason)}
    />
  );
}

/** Somebody who has access now, until when and of which kind; your own leads back to the event's dashboard. */
function Grant({
  language,
  grant,
  busy,
  end,
  goTo,
}: Readonly<{
  language: Language;
  grant: SupportGrant;
  busy: boolean;
  end: () => void;
  goTo: () => void;
}>) {
  const t = translatorFor(language);
  const time = clockIn(new Date(grant.expiresAt), SAUDI_ZONE);
  return (
    <Row
      main={
        <>
          {grant.mine
            ? t("support.mine", { time })
            : t("support.grant", { email: isolate(grant.adminEmail), time })}{" "}
          <Badge>{t(HAS[grant.kind])}</Badge>
        </>
      }
    >
      {grant.mine ? (
        <>
          <Button onClick={goTo}>{t("support.goTo")}</Button>
          <RowMenu
            language={language}
            title={t("support.title")}
            items={[{ label: t("support.end"), icon: "close", select: end }]}
          />
        </>
      ) : (
        <Button disabled={busy} onClick={end}>
          {t("support.end")}
        </Button>
      )}
    </Row>
  );
}

/**
 * Support access to one event (T-701, ADR-407; T-712, ADR-520): who has it now, and opening it for yourself for 15
 * minutes: to look, or less often to change something. Once open, the event's own dashboard opens.
 */
export function EventSupport({
  language,
  event,
  organizerId,
  grants,
  dashboardBase,
  done,
}: Readonly<{
  language: Language;
  event: Event;
  organizerId: string;
  grants: readonly SupportGrant[];
  /** The public host's origin once the console has its own host (T-810d, Q-692): a full page load there; else "". */
  dashboardBase: string;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const router = useRouter();
  const [asking, setAsking] = useState<Kind | null>(null);
  const { busy, send } = useChange(language, "");
  const goTo = () => {
    const path = `/${language}/organizers/${organizerId}/events/${event.id}`;
    if (dashboardBase === "") {
      router.push(path);
    } else {
      window.location.assign(`${dashboardBase}${path}`);
    }
  };
  const end = async (id: string) => {
    const path = `/v1/admin/support/${id}/close`;
    if ((await send({ method: "POST", path, payload: {} })) !== null) {
      done(t("support.ended"));
    }
  };
  return (
    <Section title={t("support.title")} look="sub" info={infoTip(t, "hq.support.info")}>
      {grants.length === 0 ? null : (
        <Rows>
          {grants.map((grant) => (
            <Grant
              key={grant.id}
              language={language}
              grant={grant}
              busy={busy}
              end={() => void end(grant.id)}
              goTo={goTo}
            />
          ))}
        </Rows>
      )}
      <div className={styles.ways}>
        <Button onClick={() => setAsking("view")}>{t("hq.support.view")}</Button>
        <Button size="sm" onClick={() => setAsking("edit")}>
          <Icon name="key" />
          {t("hq.support.edit")}
        </Button>
      </div>
      {asking === null ? null : (
        <OpenDialog
          language={language}
          kind={asking}
          event={event}
          close={() => setAsking(null)}
          goTo={goTo}
        />
      )}
    </Section>
  );
}
