import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { Image } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { DeskItem } from "#src/operator/desk.ts";

const drawingOf = ({ rank, kind, name }: DeskItem): ArtName =>
  rank === null
    ? rewardArt({ kind, name: { ar: name.ar ?? "", en: name.en ?? "" } })
    : IDEA_ART.rankPrize;

/** The picture staff look for on the table behind them: the prize's own photo, or the drawing of such a thing. */
export function DeskPicture({ item, size }: Readonly<{ item: DeskItem; size: number }>) {
  const [missing, setMissing] = useState(false);
  if (item.photo === null || missing) return <Art name={drawingOf(item)} size={size} />;
  return (
    <Image
      source={{ uri: item.photo.url }}
      aria-hidden
      resizeMode="cover"
      style={{ width: size, height: size, borderRadius: size / 5, backgroundColor: c.sand }}
      onError={() => setMissing(true)}
    />
  );
}
