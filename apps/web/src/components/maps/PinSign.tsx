import type { Language } from "@questify/shared";
import styles from "#src/components/maps/maps.module.css";
import { SponsorMark } from "#src/components/sponsors/SponsorMark.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { Sign } from "#src/lib/map-signs.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** What a sign shows: a lantern for a quest, a picture of the service, the sponsor's logo, a stall or a flag. */
function Inside({ language, sign }: Readonly<{ language: Language; sign: Sign }>) {
  switch (sign.kind) {
    case "quest":
      return <ArtImage src={WEB_ART["lantern-unlit"]} width={20} height={20} draggable={false} />;
    case "art":
      return <ArtImage src={WEB_ART[sign.art]} width={26} height={26} draggable={false} />;
    case "sponsor":
      return (
        <SponsorMark
          name={sponsorName(sign.sponsor, language)}
          logo={sign.sponsor.logo}
          size="sign"
        />
      );
    case "icon":
      return <Icon name={sign.icon} />;
  }
}

/** The sign of a pin as the player's map has it: a quest is a pin that points to its place, anything else a round plate. */
export const PinSign = ({ language, sign }: Readonly<{ language: Language; sign: Sign }>) => (
  <span className={styles.sign} data-quest={sign.kind === "quest" ? "" : undefined}>
    <Inside language={language} sign={sign} />
  </span>
);
