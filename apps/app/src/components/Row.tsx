import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import {
  Children,
  Fragment,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { LARGE_WORDS, useWordScale } from "#src/components/TextRoom.tsx";
import { OnTone, useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

export type LineIcon = ComponentProps<typeof Ionicons>["name"];

type Lead = Readonly<{
  /** A picture for a thing of the game; a line icon for a tool or a setting. Never both. */
  art?: ArtName | undefined;
  icon?: LineIcon | undefined;
  lead?: ReactNode;
}>;

export type RowProps = Lead &
  Readonly<{
    title: string;
    /** A rule a person needs before they choose, behind an info button beside the title (ADR-370): for a setting. */
    info?: string | undefined;
    /** The second line: a fact, never an explanation (ADR-370). */
    note?: string | undefined;
    /** Small facts with a picture each, on a line of their own under the words, such as where a quest is. */
    facts?: ReactNode;
    /** What stands at the end: an amount, a badge, a switch. */
    end?: ReactNode;
    /** The one of several that is chosen now: a check stands at its end. */
    selected?: boolean;
    /** A tap chooses it and leads nowhere: so no arrow stands at its end. */
    chooses?: boolean;
    onPress?: (() => void) | undefined;
    danger?: boolean;
    /** All of the row in one name, its title included: what stands beside the title is then not said a second time. */
    label?: string | undefined;
    /** For values that stay left to right in Arabic, such as a user name. */
    ltr?: boolean;
    /** 56 high instead of 64, for a list of names that is to fit on one screen. */
    low?: boolean;
    /** Its words are never cut: for what an organizer wrote that can be read nowhere else, such as an address. */
    whole?: boolean;
  }>;

function Leading({ art, icon, lead, danger }: Lead & Readonly<{ danger: boolean }>) {
  if (art !== undefined) return <Art name={art} size={44} />;
  if (icon === undefined) return <>{lead}</>;
  return (
    <View style={[s.well, danger && s.alarm]}>
      <Ionicons name={icon} size={21} color={danger ? c.error : c.pine} aria-hidden />
    </View>
  );
}

/** What stands under the title. `said`: the row's own name has it already, so here it is only seen. */
function Under({
  note,
  facts,
  said,
  lines,
}: Pick<RowProps, "note" | "facts"> & Readonly<{ said: boolean; lines: number }>) {
  return (
    <>
      {note === undefined || note === "" ? null : (
        <AppText muted aria-hidden={said} style={s.note} numberOfLines={lines}>
          {note}
        </AppText>
      )}
      {said && facts !== undefined ? (
        <View aria-hidden style={s.facts}>
          {facts}
        </View>
      ) : (
        facts
      )}
    </>
  );
}

function Words({
  title,
  info,
  note,
  facts,
  danger,
  ltr,
  whole,
  said,
}: Pick<RowProps, "title" | "info" | "note" | "facts"> &
  Readonly<{ danger: boolean; ltr: boolean; whole: boolean | undefined; said: boolean }>) {
  // Large words need more lines for the same name; it is never cut because of them.
  const large = useWordScale() >= LARGE_WORDS;
  const lines = whole === true || large ? 0 : 2;
  const name = (
    <AppText
      variant="label"
      style={[s.title, danger && s.danger, ltr && s.ltr]}
      numberOfLines={lines}
    >
      {title}
    </AppText>
  );
  return (
    <View style={s.words}>
      {info === undefined ? (
        name
      ) : (
        <InfoTip info={info} subject={title}>
          {name}
        </InfoTip>
      )}
      <Under note={note} facts={facts} said={said} lines={lines} />
    </View>
  );
}

/** Where a tap leads, or that this one is the choice. */
function Ending({
  selected,
  chooses = false,
}: Readonly<{ selected: boolean; chooses: boolean | undefined }>) {
  const { rtl } = useI18n();
  const night = useTone() === "night";
  if (selected)
    return (
      <Ionicons name="checkmark-circle" size={22} color={night ? c.gleam : c.pine} aria-hidden />
    );
  if (chooses) return null;
  return (
    <Ionicons
      name={rtl ? "chevron-back" : "chevron-forward"}
      size={18}
      color={night ? c.sand : c.leather}
      aria-hidden
    />
  );
}

/** What stands at the end has a box of its own: so a tag, which elsewhere starts its line, is in the middle of the row as well. */
const AtEnd = ({ end, said }: Pick<RowProps, "end"> & Readonly<{ said: boolean }>) =>
  end === undefined || end === null ? null : <View aria-hidden={said}>{end}</View>;

/** Whether its name says what stands on it. A row that cannot be tapped has no name: what stands on it is read there. */
const isSaid = ({ label, onPress }: Pick<RowProps, "label" | "onPress">): boolean =>
  label !== undefined && onPress !== undefined;

/** One line of a list. It is the same everywhere: a lead, one or two lines of words, and what stands at the end. */
export function Row({
  art,
  icon,
  lead,
  title,
  info,
  note,
  facts,
  end,
  selected = false,
  chooses,
  onPress,
  danger = false,
  ltr = false,
  low = false,
  whole,
  label,
}: RowProps) {
  const line = [s.row, low && s.low];
  const said = isSaid({ label, onPress });
  const body = (
    <>
      <Leading art={art} icon={icon} lead={lead} danger={danger} />
      <Words {...{ title, info, note, facts, danger, ltr, whole, said }} />
      <AtEnd end={end} said={said} />
    </>
  );
  if (onPress === undefined) return <View style={line}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(selected ? CHOSEN : {})}
      onPress={onPress}
      style={({ pressed }) => [line, pressed && s.pressed]}
    >
      {body}
      <Ending selected={selected} chooses={chooses} />
    </Pressable>
  );
}

/** Said by a screen reader, on a phone and in the browser. */
const CHOSEN = { accessibilityState: { selected: true }, "aria-current": true } as const;

/** A line starts where the words under it start: behind a picture, or at the edge of a row that has none. */
function lineAbove(row: ReactElement) {
  if (row.type !== Row) return s.line;
  const { art, icon, lead } = row.props as RowProps;
  return (art ?? icon ?? lead) ? s.line : [s.line, s.edge];
}

/** Rows that belong together, on one surface with a line between them. */
export function Rows({ children }: Readonly<{ children: ReactNode }>) {
  const rows = Children.toArray(children).filter(isValidElement);
  if (rows.length === 0) return null;
  return (
    <View style={s.rows}>
      <OnTone tone="paper">
        {rows.map((row, index) => (
          <Fragment key={row.key ?? index}>
            {index === 0 ? null : <View style={lineAbove(row)} />}
            {row}
          </Fragment>
        ))}
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  rows: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
    overflow: "hidden",
    boxShadow: "0 5px 16px #81572012",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  low: { minHeight: 56, paddingVertical: 6 },
  pressed: { backgroundColor: c.page },
  line: { height: 1, backgroundColor: c.rule, opacity: 0.55, marginStart: 74 },
  edge: { marginStart: 16 },
  well: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#164D4112",
  },
  alarm: { backgroundColor: "#973A2114" },
  words: { flex: 1, gap: 1 },
  facts: { gap: 1 },
  // The two dots under a last ي hang low.
  title: { fontSize: 16, lineHeight: 26 },
  note: { fontSize: 14, lineHeight: 21 },
  danger: { color: c.error },
  ltr: { writingDirection: "ltr" },
});
