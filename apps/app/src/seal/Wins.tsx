import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import type { SealRow } from "#src/seal/seal-words.ts";

const Place = ({ place }: Readonly<{ place: string }>) => (
  <View style={s.disc}>
    <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.place}>
      {place}
    </AppText>
  </View>
);

/** As wide as the pictures of the other rows, so their words begin at one line. */
const Crest = ({ level }: Readonly<{ level: number }>) => (
  <View style={s.crest}>
    <LevelBadge level={level} size={40} />
  </View>
);

function leadOf(lead: SealRow["lead"]) {
  if ("art" in lead) return lead;
  return { lead: "level" in lead ? <Crest {...lead} /> : <Place {...lead} /> };
}

/** Until when a prize waits is a fact nobody may miss, so it takes the lines it needs, however narrow the phone. */
const Note = ({ text }: Readonly<{ text: string }>) => (
  <AppText muted style={s.note}>
    {text}
  </AppText>
);

/** What a win changed, with the coin of the purse it went into. */
const End = ({ text, coin, said }: NonNullable<SealRow["end"]>) => (
  <View accessible accessibilityLabel={said ?? text} style={s.end}>
    <AppText variant="label" style={s.amount}>
      {text}
    </AppText>
    {coin === undefined ? null : <Art name={coin} size={16} />}
  </View>
);

/** Every other win of the quest, one row after another once it is their turn. */
export function WinRows({ rows, when }: Readonly<{ rows: readonly SealRow[]; when: boolean }>) {
  if (rows.length === 0) return null;
  return (
    <Enter when={when}>
      <Rows>
        {rows.map(({ key, lead, title, note, end }, at) => (
          <Enter key={key} when={when} index={at}>
            <Row
              {...leadOf(lead)}
              title={title}
              facts={note === undefined ? null : <Note text={note} />}
              end={end === undefined ? null : <End {...end} />}
            />
          </Enter>
        ))}
      </Rows>
    </Enter>
  );
}

const s = StyleSheet.create({
  disc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: c.gold,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E8BC7038",
  },
  crest: { width: 44, alignItems: "center" },
  note: { fontSize: 14, lineHeight: 21 },
  place: { fontSize: 17, lineHeight: 25, color: c.brassInk },
  end: { flexDirection: "row", alignItems: "center", gap: 5 },
  amount: { fontSize: 16, lineHeight: 24, color: c.brassInk },
});
