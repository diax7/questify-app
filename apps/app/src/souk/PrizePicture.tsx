import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { sizeFor } from "#src/event/organizer-images.ts";
import { drawingOf, type Pictured } from "#src/souk/pictured.ts";

/**
 * The organizer's photo of a prize (C-03), or the drawing we have for such a thing, on the dark cloth it stands on. Its name
 * always stands beside it, so a screen reader leaves the picture out.
 */
export function PrizePicture({
  eventId,
  prize,
  width,
  height,
}: Readonly<{ eventId: string; prize: Pictured; width: number; height: number }>) {
  const { image } = prize;
  return (
    <View aria-hidden style={[s.cloth, { width, height }]}>
      {image === undefined ? null : (
        <OrganizerImage
          eventId={eventId}
          imageId={image}
          label=""
          size={sizeFor(Math.max(width, height))}
          style={{ width, height }}
          fallback={<Art name={drawingOf(prize)} size={Math.min(width, height) * 0.84} />}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  cloth: {
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.coffee,
  },
});
