import { publicPicturePath, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { EventBanner } from "#src/components/public/EventBanner.tsx";
import { EventFacts } from "#src/components/public/EventFacts.tsx";
import { PointsShop, RankPrizes } from "#src/components/public/EventPrizes.tsx";
import {
  CopyCode,
  InvitationCode,
  InvitationTools,
  OpenStore,
} from "#src/components/public/InvitationTools.tsx";
import { JoinPlace } from "#src/components/public/JoinPlace.tsx";
import { QuestStrip } from "#src/components/public/QuestStrip.tsx";
import styles from "#src/components/public/invitation.module.css";
import { WEB_ART } from "#src/lib/art-names.ts";
import { publicBanner } from "#src/lib/banners.ts";
import { webConfig } from "#src/lib/config.ts";
import { coverArt } from "#src/lib/covers.ts";
import {
  browserJoinPath,
  playStoreLink,
  seenByOrganizer,
  type CardEvent,
  type CardResult,
} from "#src/lib/event-card.ts";
import { eventLink } from "#src/lib/event-link.ts";
import { textIn } from "#src/lib/invitation-landing.ts";
import { translatorFor } from "#src/lib/language.ts";
import { nameIn } from "#src/lib/podium.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { spanText } from "#src/lib/spans.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Guide } from "#src/ui/Guide.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Section } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";

type Found = Extract<CardResult, { kind: "found" }>;
type Props = Readonly<{ found: Found; now: Date; language: Language }>;

/** Where the event stands, said on its picture: its lantern is lit, or the words say when it will be, or that it is over. */
function Status({ found: { event }, now, language }: Props) {
  const t = translatorFor(language);
  const left = Date.parse(event.startsAt) - now.getTime();
  const ended = event.statusNow === "ended";
  const live = !ended && (event.statusNow === "live" || left <= 0);
  const soon = () => t("studio.startsIn", { time: spanText(left, language) });
  return (
    <p className={styles.status}>
      <ArtImage src={smallArt(live ? "lantern-lit" : "lantern-unlit")} width={16} height={28} />
      {ended ? t("events.status.ended") : live ? t("home.live") : soon()}
    </p>
  );
}

/** The ways into this event from here: the browser where the event allows it, and the stores. */
function waysIn(event: CardEvent, language: Language) {
  const { playerWebSession, playStoreUrl, appStoreUrl } = webConfig();
  const join = browserJoinPath(event, language, playerWebSession);
  return {
    join,
    playStoreUrl,
    appStoreUrl,
    byCode: join === null && playStoreUrl === undefined && appStoreUrl === undefined,
  };
}

/** The way in: the browser where the event allows it, else the stores, else the code to type into the app. */
function MainAction({ event, language }: Readonly<{ event: CardEvent; language: Language }>) {
  const t = translatorFor(language);
  const { join, playStoreUrl, appStoreUrl, byCode } = waysIn(event, language);
  if (join !== null) {
    return (
      <ButtonLink variant="primary" href={join}>
        {t("visit.joinEvent")}
      </ButtonLink>
    );
  }
  if (byCode) return <CopyCode language={language} code={event.joinCode} />;
  return (
    <>
      {playStoreUrl === undefined ? null : (
        <ButtonLink variant="primary" href={playStoreLink(playStoreUrl, event.joinCode)}>
          {t("eventPage.play")}
        </ButtonLink>
      )}
      {appStoreUrl === undefined ? null : (
        <OpenStore
          language={language}
          link={eventLink(event.joinCode, language)}
          appStoreUrl={appStoreUrl}
        />
      )}
    </>
  );
}

/** Nothing opens the event here yet: no browser, no store. The page says when, and the code already works in the app. */
function Soon({ language }: Readonly<{ language: Language }>) {
  const { appStoreUrl, playStoreUrl, playerWebSession } = webConfig();
  return playerWebSession || appStoreUrl !== undefined || playStoreUrl !== undefined ? null : (
    <Muted>{translatorFor(language)("eventPage.soon")}</Muted>
  );
}

/** What a guest acts on: when, where, what there is to do, the one button, and what to keep or pass on. */
function Pass({ found: { event, invitation }, now, language }: Props) {
  return (
    <div className={styles.pass}>
      <EventFacts event={event} now={now} language={language} />
      <QuestStrip quests={invitation.quests} language={language} />
      <JoinPlace>
        <MainAction event={event} language={language} />
      </JoinPlace>
      <Soon language={language} />
      {waysIn(event, language).byCode ? (
        <InvitationCode language={language} code={event.joinCode} />
      ) : null}
      <InvitationTools
        language={language}
        code={event.joinCode}
        link={eventLink(event.joinCode, language)}
        entry={{
          id: event.id,
          name: textIn(event.name, language),
          venue: textIn(event.venue, language),
          startsAt: event.startsAt,
          endsAt: event.endsAt,
        }}
      />
    </div>
  );
}

function Sponsors({ found: { event, invitation }, language }: Props) {
  if (invitation.sponsors.length === 0) return null;
  return (
    <Section look="section" title={translatorFor(language)("visit.sponsors")}>
      <ul className={styles.sponsors}>
        {invitation.sponsors.map(({ id, name, logo }) => (
          <li key={id}>
            {logo ? (
              <img
                src={publicPicturePath(event.joinCode, `sponsor-${id}`)}
                alt={nameIn(name, language)}
                width={156}
                height={52}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span dir="auto">{nameIn(name, language)}</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Shown before joining on purpose, and never folded: what the organizer will know of a player. */
function Receives({ found: { card }, language }: Props) {
  return (
    <Section look="section" title={card.title[language]} titleId="receives-title">
      <ul className={styles.receives}>
        {seenByOrganizer(card, language).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Section>
  );
}

function RulesLink({ found: { event, invitation }, language }: Props) {
  return invitation.hasRules ? (
    <p className={styles.rules}>
      <TextLink href={`/${language}/e/${event.joinCode}/rules`}>
        {translatorFor(language)("rules.title")}
      </TextLink>
    </p>
  ) : null;
}

/** Who invites, and to what: the organizer's emblem on the edge of the picture, their name beside it, then the event's. */
function Head({ found: { event, invitation }, language }: Props) {
  const organizer = invitation.organizer?.name;
  return (
    <div className={styles.head}>
      <div className={styles.host}>
        {invitation.branding.logo ? (
          <span className={styles.logo}>
            <ArtImage
              src={publicPicturePath(event.joinCode, "logo")}
              width={52}
              height={52}
              fetchPriority="high"
            />
          </span>
        ) : null}
        {organizer === undefined ? null : (
          <span dir="auto">{translatorFor(language)("visit.by", { name: organizer })}</span>
        )}
      </div>
      <PageHeader title={<span dir="auto">{textIn(event.name, language)}</span>} />
    </div>
  );
}

/** An event that is on or will be: the way in, what it gives, who pays for it and what the organizer will see. */
const Open = (props: Props) => {
  const { found, language } = props;
  const { event, invitation } = found;
  return (
    <>
      <Pass {...props} />
      <RankPrizes prizes={invitation.prizes} language={language} />
      <PointsShop code={event.joinCode} invitation={invitation} language={language} />
      <div className={styles.papers}>
        <Sponsors {...props} />
        <div className={styles.paper}>
          <Receives {...props} />
          <RulesLink {...props} />
        </div>
      </div>
    </>
  );
};

/** An event that is over keeps when and where it was and its rules; the way on leads to the ones that are open. */
const Over = (props: Props) => (
  <>
    <div className={styles.paper}>
      <EventFacts event={props.found.event} now={props.now} language={props.language} />
      <RulesLink {...props} />
    </div>
    <div className={styles.onward}>
      <Guide pose="lantern" side={176} />
      <ButtonLink variant="primary" href={`/${props.language}`}>
        {translatorFor(props.language)("visit.more")}
      </ButtonLink>
    </div>
  </>
);

/** The event's picture, which opens like a gate, and the sheet that lies over it. */
function Sheet({
  found: { event, invitation },
  over,
  status,
  children,
}: Readonly<{ found: Found; over: boolean; status: ReactNode; children: ReactNode }>) {
  return (
    <div className={styles.event}>
      <EventBanner
        eventId={event.id}
        picture={invitation.branding.banner === null ? null : publicBanner(event.joinCode)}
        cover={WEB_ART[coverArt(event)]}
      >
        {status}
      </EventBanner>
      {/* One box: the sections on it are drawn as plain parts of it (`surface.module.css`). */}
      <div className={styles.sheet} data-card="" data-over={over}>
        {children}
      </div>
    </div>
  );
}

/**
 * An event's invitation (console-public (d)): its picture, and over it the event's name, when and where, what there is to
 * do, one way in, and what a guest can win. A part that nobody filled in is left out.
 */
export function EventPageBody(props: Props) {
  const over = props.found.event.statusNow === "ended";
  return (
    <Sheet found={props.found} over={over} status={<Status {...props} />}>
      <Head {...props} />
      {over ? <Over {...props} /> : <Open {...props} />}
    </Sheet>
  );
}
