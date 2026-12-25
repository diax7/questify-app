import { Image, type StyleProp, type ImageStyle } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";
import { useAgain } from "#src/art/use-again.ts";
import { platform } from "#src/platform/current.ts";

/**
 * A picture from the registry, whole and never cropped. Always decorative: the words beside it, or the label of the
 * control around it, say what it stands for.
 */
export function Art({
  name,
  size,
  dim = false,
  ready = false,
  aspect = 1,
  style,
}: Readonly<{
  name: ArtName;
  /** The width of the box the picture fits into. */
  size: number;
  /** For something that exists but cannot be had now. */
  dim?: boolean;
  /** It was loaded before, for a moment that begins with it: a browser then draws it in the first frame, not the second. */
  ready?: boolean;
  /** Width over height of the box. */
  aspect?: number;
  style?: StyleProp<ImageStyle>;
}>) {
  const { key, ...again } = useAgain();
  return (
    <Image
      key={key}
      {...again}
      accessible={false}
      importantForAccessibility="no"
      // Android fades every picture in that came with an update of the app, each time it is drawn.
      fadeDuration={0}
      resizeMode="contain"
      source={ART[name]}
      {...(ready && platform === "web" ? { defaultSource: ART[name] } : {})}
      style={[{ width: size, height: size / aspect, opacity: dim ? 0.5 : 1 }, style]}
    />
  );
}
