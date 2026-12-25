import type { Language } from "@questify/shared";
import styles from "#src/components/public/invitation.module.css";
import { textIn } from "#src/lib/invitation-landing.ts";
import { whenOf } from "#src/lib/invitation-when.ts";
import { translatorFor } from "#src/lib/language.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";

type Text = Readonly<{ ar: string | null; en: string | null }>;

function Fact({ art, first, second }: Readonly<{ art: string; first: string; second: string }>) {
  return (
    <li>
      <ArtImage src={art} width={44} height={44} />
      <span>
        <strong dir="auto">{first}</strong>
        {second === "" ? null : <span>{second}</span>}
      </span>
    </li>
  );
}

/**
 * When and where. An invitation can go out before the times are set: then only the place stands here. An event without a
 * place says how it takes place instead.
 */
export function EventFacts({
  event,
  now,
  language,
}: Readonly<{
  event: Readonly<{
    kind: string;
    venue: Text;
    timezone: string;
    startsAt: string | null;
    endsAt: string | null;
  }>;
  now: Date;
  language: Language;
}>) {
  const t = translatorFor(language);
  const { startsAt, endsAt, timezone } = event;
  const when =
    startsAt === null
      ? null
      : whenOf({ startsAt, endsAt: endsAt ?? startsAt, timezone }, now, language);
  const venue = textIn(event.venue, language);
  const online = event.kind === "virtual";
  const kind = t(online ? "events.kind.virtual" : "events.kind.physical");
  return (
    <ul className={styles.facts}>
      {when === null ? null : (
        <Fact art={smallArt("calendar")} first={when.days} second={when.hours} />
      )}
      <Fact
        art={smallArt(online ? "phone" : "tab-map")}
        first={venue === "" ? kind : venue}
        second={venue === "" ? "" : kind}
      />
    </ul>
  );
}
