import {
  INTERESTS_METRIC,
  formatNumber,
  type AchievementTier,
  type ItemKind,
  type Language,
  type QuestifyMetric,
} from "@questify/shared";
import type { ReactNode } from "react";
import type { Both } from "#src/components/console/InBoth.tsx";
import styles from "#src/components/console/player-view.module.css";
import { MEDAL_ART, badgeArt, characterArt, crestArt, frameArt } from "#src/lib/art-meaning.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { METRIC_ART } from "#src/lib/console-questify.ts";
import { directionOf, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { crestLook, faceLook } from "#src/lib/player-look.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Meter } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** What a player sees, in both languages side by side, the page's own first. */
export function InBothViews({
  language,
  label = translatorFor(language)("hq.asSeen"),
  wide = false,
  view,
}: Readonly<{
  language: Language;
  /** Where it is seen, when that is not the app. */
  label?: string;
  /** For something that needs the width: a name that is a sentence. */
  wide?: boolean;
  view: (language: Language) => ReactNode;
}>) {
  return (
    <div className={styles.views} role="group" aria-label={label} data-wide={wide ? "" : undefined}>
      {[language, otherLanguage(language)].map((code) => (
        <div key={code} className={styles.view} lang={code} dir={directionOf(code)}>
          {view(code)}
        </div>
      ))}
    </div>
  );
}

/** A name as it is typed; before that, the line it will stand on. */
export function Name({ children }: Readonly<{ children: string }>) {
  return children.trim() === "" ? (
    <span className={styles.blank} aria-hidden="true" />
  ) : (
    <span className={styles.name}>{children}</span>
  );
}

/** A Questify quest as the app shows it to a player who has not begun (`QuestifyQuestsScreen`). */
export function QuestCard({
  language,
  metric,
  title,
  target,
  xp,
}: Readonly<{
  language: Language;
  metric: QuestifyMetric;
  title: Both;
  /** Null while there is no number yet, and so is `xp`. */
  target: number | null;
  xp: number | null;
}>) {
  const t = translatorFor(language);
  const goal = () =>
    metric === INTERESTS_METRIC
      ? t("questifyQuests.chooseInterests")
      : target !== null &&
        t("questifyQuests.progress", { progress: "0", target: formatNumber(target, language) });
  return (
    <div className={styles.quest}>
      <div className={styles.questHead}>
        <img src={WEB_ART[METRIC_ART[metric]]} alt="" width={46} height={46} />
        <Name>{title[language]}</Name>
      </div>
      <Meter share={0} />
      <div className={styles.questEnd}>
        <span>{goal()}</span>
        {xp === null ? null : (
          <strong>{t("questifyQuests.xp", { xp: formatNumber(xp, language) })}</strong>
        )}
      </div>
    </div>
  );
}

/** Who wears an item in a picture of it. */
const WEARER = "avatar-fox";

/** A character in its round, inside the frame it wears (`Avatar` in the app), or nobody's: the outline of a person. */
function Face({
  character,
  frame,
  size,
}: Readonly<{ character: WebArtName | null; frame: WebArtName | null; size: number }>) {
  const { round, tall, drop } = faceLook(character ?? WEARER, size, frame !== null);
  return (
    <span className={styles.face} style={{ inlineSize: size, blockSize: size }}>
      <span
        className={styles.round}
        data-bare={frame === null ? "" : undefined}
        style={{ inlineSize: round, blockSize: round }}
      >
        {character === null ? (
          <Icon name="user" />
        ) : (
          <ArtImage
            src={WEB_ART[character]}
            style={{ blockSize: tall, transform: `translateY(${drop}px)` }}
          />
        )}
      </span>
      {frame === null ? null : (
        <ArtImage className={styles.frame} src={WEB_ART[frame]} width={size} height={size} />
      )}
    </span>
  );
}

/** What an item is and how it looks: a title has no picture of its own. */
export type Look = Readonly<{ kind: ItemKind; visualKey: string | null }>;

/** A title on its brass plate, held by two screws (`NamePlate` in the app). */
const NamePlate = ({ words }: Readonly<{ words: string }>) => (
  <span className={styles.plate}>
    <Name>{words}</Name>
  </span>
);

/**
 * An item on a player: a frame around a character, or the character itself. A title is its brass plate, made small.
 * Decorative: what stands beside it names the item.
 */
export function ItemPicture({
  kind,
  visualKey,
  size,
  words = "",
  plain = false,
}: Look &
  Readonly<{
    size: number;
    /** What stands on the plate of a title. */
    words?: string;
    /** A frame around the outline of a person: for frames that stand next to each other, so only they differ. */
    plain?: boolean;
  }>) {
  if (kind === "title") {
    return (
      <span className={styles.sign} style={{ inlineSize: size }} aria-hidden="true">
        <NamePlate words={words} />
      </span>
    );
  }
  const worn = visualKey ?? "";
  return (
    <span className={styles.picture} aria-hidden="true">
      {kind === "frame" ? (
        <Face character={plain ? null : WEARER} frame={frameArt(worn)} size={size} />
      ) : (
        <Face character={characterArt(worn) ?? WEARER} frame={null} size={size} />
      )}
    </span>
  );
}

/** An item as a player meets it: on the character with its name under it, or a title on its plate. */
export function ItemCard({
  language,
  name,
  ...look
}: Look & Readonly<{ language: Language; name: Both }>) {
  return (
    <div className={styles.show}>
      {look.kind === "title" ? (
        <NamePlate words={name[language]} />
      ) : (
        <>
          <ItemPicture {...look} size={96} />
          <Name>{name[language]}</Name>
        </>
      )}
    </div>
  );
}

/** An achievement's badge, with the medal of a tier on its corner once there is one (`AchievementBadge` in the app). */
export function BadgePicture({
  visualKey,
  tier,
  size,
}: Readonly<{ visualKey: string; tier?: AchievementTier; size: number }>) {
  const medal = size * 0.44;
  return (
    <span className={styles.badge} style={{ inlineSize: size, blockSize: size }} aria-hidden="true">
      <ArtImage src={WEB_ART[badgeArt(visualKey) ?? MEDAL_ART.gold]} width={size} height={size} />
      {tier === undefined ? null : (
        <ArtImage
          className={styles.medal}
          src={WEB_ART[MEDAL_ART[tier]]}
          width={medal}
          height={medal}
          style={{ insetBlockEnd: size * -0.03 }}
        />
      )}
    </span>
  );
}

/** The crest a player of this level carries, with the number on it (`LevelBadge` in the app). */
export function Crest({ level, size }: Readonly<{ level: number; size: number }>) {
  const { height, middle, digits } = crestLook(size);
  return (
    <span
      className={styles.crest}
      style={{ inlineSize: size, blockSize: height, fontSize: digits }}
      aria-hidden="true"
    >
      <ArtImage src={WEB_ART[crestArt(level)]} width={size} height={height} />
      <span style={{ insetBlockStart: middle }}>{level}</span>
    </span>
  );
}
