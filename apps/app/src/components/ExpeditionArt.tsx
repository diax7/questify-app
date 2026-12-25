import { EXPEDITION, type Theme } from "@questify/shared";
import { Image, type ImageSourcePropType } from "react-native";
import { Art as Picture } from "#src/art/Art.tsx";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useThemedStyles } from "#src/theme/theme.tsx";

const artwork = {
  gate: require("#assets/journal/gate.webp"),
  oasis: require("#assets/journal/oasis.webp"),
  sky: require("#assets/journal/sky.webp"),
  enamel: require("#assets/journal/enamel.webp"),
  scopeSeal: require("#assets/journal/scopeSeal.webp"),
  boxSeal: require("#assets/journal/boxSeal.webp"),
  moonSeal: require("#assets/journal/moonSeal.webp"),
  palmSeal: require("#assets/journal/palmSeal.webp"),
  falconSeal: require("#assets/journal/falconSeal.webp"),
  brooch: require("#assets/journal/brooch.webp"),
  book: require("#assets/journal/book.webp"),
  map: require("#assets/journal/map.webp"),
  glass: require("#assets/journal/glass.webp"),
  happy: require("#assets/journal/happy.webp"),
  rose: require("#assets/journal/rose.png"),
  goldRank: require("#assets/expedition/goldRank.webp"),
  silverRank: require("#assets/expedition/silverRank.webp"),
  bronzeRank: require("#assets/expedition/bronzeRank.webp"),
  pin: require("#assets/expedition/pin.webp"),
  gem: require("#assets/expedition/gem.webp"),
  podium: require("#assets/expedition/podium.webp"),
  bell: require("#assets/expedition/bell.webp"),
  check: require("#assets/expedition/check.webp"),
  camera: require("#assets/expedition/camera.webp"),
  wave: require("#assets/journal/happy.webp"),
  cheer: require("#assets/journal/happy.webp"),
  glow: require("#assets/expedition/glow.webp"),
  souk: require("#assets/journal/souk.webp"),
  observatory: require("#assets/journal/sky.webp"),
  treasure: require("#assets/expedition/treasure.webp"),
  scout: require("#assets/journal/fox.webp"),
  falcon: require("#assets/expedition/falcon.webp"),
  coffee: require("#assets/journal/coffee.webp"),
  ticket: require("#assets/expedition/ticket.webp"),
  gift: require("#assets/expedition/gift.webp"),
  lantern: require("#assets/journal/lamp.webp"),
  compass: require("#assets/journal/compass.webp"),
  scroll: require("#assets/journal/book.webp"),
  chest: require("#assets/journal/chest.webp"),
  trophy: require("#assets/expedition/trophy.webp"),
  tent: require("#assets/journal/tent.webp"),
  pack: require("#assets/expedition/pack.webp"),
  coin: require("#assets/journal/coin.webp"),
} satisfies Record<string, ImageSourcePropType>;

export type Relic = keyof typeof artwork;

export function Art({
  name,
  size,
  dim = false,
  aspect = 1,
}: Readonly<{ name: Relic; size: number; dim?: boolean; aspect?: number }>) {
  return (
    <Image
      accessible={false}
      importantForAccessibility="no"
      resizeMode="contain"
      source={artwork[name]}
      style={{ width: size, height: size / aspect, opacity: dim ? 0.72 : 1 }}
    />
  );
}

/** Questify's mark, the lantern, with its name beside it: the same in both reading directions and as on the web. */
export function Wordmark() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Directed direction="ltr" style={styles.brand}>
      <Picture name="mark" size={28} />
      <AppText variant="title" style={{ letterSpacing: -0.7 }}>
        {EXPEDITION.name}
      </AppText>
    </Directed>
  );
}

export function Oasis({ height }: { height: number }) {
  return (
    <Image
      accessible={false}
      importantForAccessibility="no"
      source={require("#assets/journal/oasis.webp")}
      resizeMode="contain"
      style={{ width: "100%", height }}
    />
  );
}

export function QuestArt({ kind, size = 48 }: { kind: string; size?: number }) {
  return <Picture name={questArt(kind).icon} size={size} />;
}

const makeStyles = (theme: Theme) => ({
  brand: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: theme.spacing.xs,
  },
});
