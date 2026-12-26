import type { Language } from "@questify/shared";
import styles from "#src/components/public/landing.module.css";
import link from "#src/components/public/code-form.module.css";
import { webConfig } from "#src/lib/config.ts";
import { coverArt } from "#src/lib/covers.ts";
import { textIn } from "#src/lib/invitation-landing.ts";
import { whenOf } from "#src/lib/invitation-when.ts";
import { translatorFor } from "#src/lib/language.ts";
import {
  emblemOf,
  fetchPublicEvents,
  forEveryone,
  ownPictureOf,
  type PublicEvent,
} from "#src/lib/public-events.ts";
import { SITE_PICTURES, smallArt } from "#src/lib/site-pictures.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { Section } from "#src/ui/Section.tsx";

const MOST = 6;
const ONE_MINUTE = 60_000;

const openEvents = forEveryone(
  () => fetchPublicEvents({ apiOrigin: webConfig().apiOrigin }, MOST),
  ONE_MINUTE,
);

/** Where the open events stand on the first page. */
export const OPEN_EVENTS = "open-events";

function EventTile({
  event,
  now,
  language,
}: Readonly<{ event: PublicEvent; now: Date; language: Language }>) {
  const emblem = emblemOf(event);
  return (
    <li>
      <AppLink className={styles.event} href={`/${language}/e/${event.joinCode}`}>
        <span className={styles.eventCover}>
          <ArtImage
            className={styles.eventPicture}
            {...(ownPictureOf(event) ?? { src: SITE_PICTURES[coverArt(event)] })}
            sizes="(max-width: 45rem) 80vw, 20rem"
            width={640}
            height={360}
            loading="lazy"
            decoding="async"
          />
          {event.statusNow === "live" ? (
            <span className={styles.live}>
              <ArtImage src={smallArt("lantern-lit")} width={14} height={24} loading="lazy" />
              {translatorFor(language)("home.live")}
            </span>
          ) : null}
          {emblem === null ? null : (
            <span className={styles.emblem}>
              <ArtImage src={emblem} width={36} height={36} loading="lazy" />
            </span>
          )}
        </span>
        <strong dir="auto">{textIn(event.name, language)}</strong>
        <span>{whenOf(event, now, language).days}</span>
      </AppLink>
    </li>
  );
}

/** The events that list themselves, the soonest first. Nothing at all while there are none or they cannot be read. */
export async function OpenEvents({ language, now }: Readonly<{ language: Language; now: Date }>) {
  const events = (await openEvents()) ?? [];
  if (events.length === 0) return null;
  // On the page itself, not in a box of its own (`surface.module.css`): the cards are the boxes.
  return (
    <div className={styles.open} data-card="">
      <Section look="section" title={translatorFor(language)("visit.open")}>
        <ul className={styles.events}>
          {events.map((event) => (
            <EventTile key={event.id} event={event} now={now} language={language} />
          ))}
        </ul>
      </Section>
    </div>
  );
}

/** Under the field for a code: the way on for a guest who has none. Nothing while no event is open. */
export async function OpenEventsLink({
  language,
  from,
}: Readonly<{
  language: Language;
  /** On the first page itself the events are further down; any other page leads there. */
  from: "first" | "other";
}>) {
  const events = (await openEvents()) ?? [];
  if (events.length === 0) return null;
  const first = from === "first";
  return (
    <AppLink
      className={link.browse}
      href={first ? `#${OPEN_EVENTS}` : `/${language}#${OPEN_EVENTS}`}
    >
      {translatorFor(language)("visit.open")}
      <Icon name={first ? "arrowDown" : "next"} mirror={!first} />
    </AppLink>
  );
}
