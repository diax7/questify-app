import { EXPEDITION as c, type Equipment } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { avatarLook, type AvatarLook } from "#src/components/avatar-look.ts";
import { OnTone } from "#src/components/Tone.tsx";

/** Wide enough for the widest picture; what stands out of the round is cut by its edge. */
const BOX = 1.5;

/**
 * A player's character in a round, inside the frame it wears. One that this version does not know shows the first letter
 * of the username instead. Decorative: the row around it names the player.
 */
export function Avatar({
  name,
  username,
  size,
  equipment,
}: Readonly<{ name: string; username: string; size: number; equipment?: Equipment | undefined }>) {
  const look = avatarLook(name, username, size, equipment);
  const { frame, round } = look;
  return (
    <View aria-hidden style={[s.middle, { width: size, height: size }]}>
      <View
        style={[
          s.middle,
          s.round,
          { width: round, height: round, borderRadius: round / 2 },
          frame === null && s.edge,
        ]}
      >
        <Figure look={look} />
      </View>
      {frame === null ? null : <Art name={frame} size={size} style={s.frame} />}
    </View>
  );
}

function Figure({ look: { face, letter, round, tall, drop } }: Readonly<{ look: AvatarLook }>) {
  if (face !== null)
    return (
      <Art
        name={face}
        size={tall * BOX}
        aspect={BOX}
        style={{ transform: [{ translateY: drop }] }}
      />
    );
  const fontSize = Math.max(12, Math.round(round * 0.42));
  return (
    <OnTone tone="paper">
      <AppText variant="label" style={{ fontSize, lineHeight: Math.round(fontSize * 1.4) }}>
        {letter}
      </AppText>
    </OnTone>
  );
}

const s = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  round: { overflow: "hidden", backgroundColor: c.ivory },
  edge: { borderWidth: 1, borderColor: c.rule },
  frame: { position: "absolute", top: 0, start: 0 },
});
