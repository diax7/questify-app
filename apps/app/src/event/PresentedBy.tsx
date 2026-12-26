import {
  SPONSOR_MEDALS,
  type MemberSponsor,
  type PresentedBySponsor,
  type SponsorTier,
  type Theme,
} from "@questify/shared";
import { View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useEventIdOrNull } from "#src/event/EventContext.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useTheme, useThemedStyles } from "#src/theme/theme.tsx";

/** The ring around a sponsor's mark: the rim of its tier's medal, as the dashboard draws it; a partner's is plain. */
const ringOf = (tier: SponsorTier, theme: Theme) => ({
  borderColor: SPONSOR_MEDALS[tier]?.rim ?? theme.colors.border,
});

/** How large a mark is: beside words, on a plate of its own, or as the sign over the sponsor's own page. */
type Size = "logo" | "plate" | "sign";

const LETTER = { logo: "label", plate: "title", sign: "display" } as const;

/** The logo (T-507b), or the first letter of the name while there is none or it cannot be drawn. */
function Logo({ sponsor, size }: Readonly<{ sponsor: PresentedBySponsor; size: Size }>) {
  const { language } = useI18n();
  const { theme } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const current = useEventIdOrNull();
  const name = textIn(sponsor.name, language);
  return (
    <OrganizerImage
      eventId={sponsor.eventId ?? current}
      imageId={sponsor.logo}
      label={name}
      size={size === "sign" ? undefined : "small"}
      style={size === "logo" ? styles.logo : styles.whole}
      resizeMode="contain"
      // The mark is light on every ground, so its letter is always ink.
      fallback={
        <AppText
          variant={LETTER[size]}
          style={[{ color: theme.colors.text }, size === "sign" && styles.letter]}
        >
          {Array.from(name)[0]?.toLocaleUpperCase() ?? ""}
        </AppText>
      }
    />
  );
}

/**
 * A sponsor's mark: its logo in a ring of its tier's colour. A `plate` is larger, without a ring, and as wide as its place,
 * for a logo that has words in it. It is decoration: the name beside it carries the meaning.
 */
export function SponsorMark({
  sponsor,
  plate = false,
}: Readonly<{ sponsor: PresentedBySponsor; plate?: boolean }>) {
  const styles = useThemedStyles(makeStyles);
  const { theme } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, plate ? styles.plate : ringOf(sponsor.tier, theme)]}
    >
      <Logo sponsor={sponsor} size={plate ? "plate" : "logo"} />
    </View>
  );
}

/** The sign over a sponsor's own page: its logo as large as it gets, framed in the colour of its tier. */
export function SponsorSign({ sponsor }: Readonly<{ sponsor: MemberSponsor }>) {
  const styles = useThemedStyles(makeStyles);
  const { theme } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sign, ringOf(sponsor.tier, theme)]}
    >
      <Logo sponsor={sponsor} size="sign" />
    </View>
  );
}

/**
 * "Presented by {sponsor}" with the sponsor's mark, on a quest, a category, a reward or a souvenir that has one
 * (FR-1303). `small` says it in two short lines, for a narrow place such as a stop on the trail; `unsaid` where the button
 * it stands on has it in its own name.
 */
export function PresentedBy({
  sponsor,
  small = false,
  unsaid,
}: Readonly<{ sponsor: PresentedBySponsor | undefined; small?: boolean; unsaid?: boolean }>) {
  const { t, language } = useI18n();
  const styles = useThemedStyles(makeStyles);
  if (sponsor === undefined) return null;
  const name = textIn(sponsor.name, language);
  if (!small)
    return (
      <View style={styles.row}>
        <SponsorMark sponsor={sponsor} />
        <AppText muted>{t("sponsors.presentedBy", { name })}</AppText>
      </View>
    );
  return (
    <View aria-hidden={unsaid} style={[styles.row, styles.close]}>
      <SponsorMark sponsor={sponsor} />
      <AppText muted numberOfLines={2} style={styles.small}>
        {t("sponsors.presentedBy", { name: `\n${name}` })}
      </AppText>
    </View>
  );
}

/**
 * A sponsor's banner over the category it presents (T-507b, FR-1303), 3:1; nothing while it has none or the picture
 * cannot be drawn. The "presented by" line under it names the sponsor.
 */
export function SponsorBanner({ sponsor }: Readonly<{ sponsor: MemberSponsor | undefined }>) {
  const { language } = useI18n();
  const eventId = useEventIdOrNull();
  const styles = useThemedStyles(makeStyles);
  if (sponsor?.banner === undefined || sponsor.banner === null) return null;
  return (
    <OrganizerImage
      eventId={eventId}
      imageId={sponsor.banner}
      label={textIn(sponsor.name, language)}
      style={styles.banner}
    />
  );
}

const makeStyles = (theme: Theme) => ({
  banner: { width: "100%" as const, aspectRatio: 3, borderRadius: theme.radius.md },
  row: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.spacing.sm },
  close: { gap: 7 },
  small: { flexShrink: 1, fontSize: 12, lineHeight: 17 },
  logo: { width: 22, height: 22, borderRadius: 11 },
  whole: { width: "100%" as const, height: "100%" as const },
  mark: {
    alignItems: "center" as const,
    justifyContent: "center" as const,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    backgroundColor: theme.colors.surface,
  },
  sign: {
    alignItems: "center" as const,
    justifyContent: "center" as const,
    width: "100%" as const,
    height: 132,
    padding: 14,
    borderRadius: 14,
    borderWidth: 4,
    backgroundColor: theme.colors.surface,
  },
  letter: { fontSize: 64, lineHeight: 84 },
  plate: {
    width: "100%" as const,
    maxWidth: 104,
    height: 56,
    padding: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
});
