"use client";

import type { InvitationOpen, Language } from "@questify/shared";
import { useState } from "react";
import { EventBanner } from "#src/components/public/EventBanner.tsx";
import { EventFacts } from "#src/components/public/EventFacts.tsx";
import { DeadInvitation, LinkWaits } from "#src/components/public/LinkStates.tsx";
import styles from "#src/components/public/invitation.module.css";
import { WEB_ART } from "#src/lib/art-names.ts";
import { publicBanner } from "#src/lib/banners.ts";
import { coverArt } from "#src/lib/covers.ts";
import {
  joinPath,
  landingOf,
  textIn,
  tokenFromHash,
  type Landing,
} from "#src/lib/invitation-landing.ts";
import { translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, useReadLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** The event the invitation is for: its picture, name, place and times, and the way into Questify. */
function InvitationCard({
  language,
  event,
}: Readonly<{ language: Language; event: InvitationOpen["event"] }>) {
  const t = translatorFor(language);
  return (
    <div className={`${styles.event} ${styles.small}`}>
      <EventBanner
        eventId={event.id}
        picture={publicBanner(event.joinCode)}
        cover={WEB_ART[coverArt(event)]}
      />
      <div className={styles.sheet} data-card="" data-alone="true">
        <div className={styles.head}>
          <p className={styles.lead}>{t("invCampaignPage.lead")}</p>
          <PageHeader
            title={
              <span dir="auto" data-testid="invitation-event">
                {textIn(event.name, language)}
              </span>
            }
          />
        </div>
        <EventFacts event={event} now={new Date()} language={language} />
        <ButtonLink
          className={styles.open}
          variant="primary"
          href={joinPath(language, event.joinCode)}
        >
          {t("invCampaignPage.open")}
          <Icon name="next" mirror />
        </ButtonLink>
      </div>
    </div>
  );
}

/**
 * Where an invitation SMS lands (T-409b, ADR-332 (2)). The token is in the link's fragment, so no server log or
 * `Referer` has it: it is read once, removed from the address, and sent to count the open; the answer is the public event
 * card only. A reload finds no token and says the link is incomplete (it is held in memory, never kept).
 */
export function InvitationLanding({ language }: Readonly<{ language: Language }>) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Reading language={language} />
  ) : (
    <InvitationLink key={link.id} language={language} link={link} />
  );
}

const Reading = ({ language }: Readonly<{ language: Language }>) => (
  <Skeleton label={translatorFor(language)("common.loading")} shape="form" />
);

/** An invitation that is over leads to the events that are open; behind an incomplete link the code still works. */
function NoInvitation({ language, over }: Readonly<{ language: Language; over: boolean }>) {
  const t = translatorFor(language);
  return (
    <DeadInvitation
      language={language}
      tab={t("invCampaignPage.title")}
      title={t(over ? "visit.invitationOver" : "visit.invitationLink")}
      action={
        <ButtonLink variant="primary" href={`/${language}`}>
          {t(over ? "visit.more" : "visit.enterCode")}
        </ButtonLink>
      }
    />
  );
}

/** What the link's answer means, and the way to ask again when there was none. */
function useLanding(link: FragmentLink) {
  const [state, setState] = useState<Landing>({ kind: "reading" });
  const [busy, setBusy] = useState(false);
  const open = async () => {
    const { token } = link;
    if (token === undefined) {
      setState({ kind: "missing" });
      return;
    }
    setBusy(true);
    const result = await postJson("/v1/public/invitation-open", { token });
    if (!link.isCurrent()) return;
    setBusy(false);
    setState(landingOf(result));
  };
  useReadLink(link, () => void open());
  return { state, busy, again: () => void open() };
}

function InvitationLink({ language, link }: Readonly<{ language: Language; link: FragmentLink }>) {
  const t = translatorFor(language);
  const { state, busy, again } = useLanding(link);
  useFocusNew(state.kind);
  switch (state.kind) {
    case "reading":
      return <Reading language={language} />;
    case "found":
      return <InvitationCard language={language} event={state.event} />;
    case "throttled":
      return (
        <LinkWaits
          language={language}
          why={t("invCampaignPage.throttled")}
          wait={state.wait}
          busy={busy}
          again={again}
        />
      );
    case "unavailable":
      return <Failed size="page" language={language} retry={again} busy={busy} />;
    case "missing":
    case "ended":
      return <NoInvitation language={language} over={state.kind === "ended"} />;
  }
}
