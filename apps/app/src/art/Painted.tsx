import { Image, type ImageStyle, type StyleProp } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";
import { useAgain } from "#src/art/use-again.ts";

/**
 * A picture that is part of a painted place, such as a stone, a light or the ground: it fills the box its style gives it.
 * It says nothing by itself, so a screen reader passes it by; a picture that means something is an `Art`.
 */
export function Painted({
  name,
  mode = "stretch",
  style,
}: Readonly<{
  name: ArtName;
  mode?: "stretch" | "contain" | "cover";
  style: StyleProp<ImageStyle>;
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
      resizeMode={mode}
      source={ART[name]}
      style={style}
    />
  );
}
