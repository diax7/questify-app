import {
  EXPEDITION as c,
  formatLocalDate,
  type Language,
  type OwnEvent,
  type PublicStamp,
} from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Book, useColumns } from "#src/questify/Book.tsx";
import { emptyPlaces, stampLook } from "#src/questify/stamp-look.ts";
import { canOpenRecap, emblemOf, stampState, type StampState } from "#src/questify/stamps.ts";
import {
  EmptyPlace,
  StampLetter,
  StampMark,
  StampMedal,
  StampRing,
} from "#src/questify/StampRing.tsx";

type Bilingual = Readonly<{ ar: string; en: string }>;

/** The text in the screen's language, else the other one (an organizer may have written only one). */
export const wordsIn = (text: Bilingual, language: Language): string =>
  text[language] || text[language === "ar" ? "en" : "ar"];

/** A small stamp with an event's first letter, on the card a player shares of an event. */
export function StampEmblem({ letter }: Readonly<{ letter: string }>) {
  return (
    <View aria-hidden>
      <StampRing size={56} ink={c.leather}>
        <StampLetter letter={letter} size={28} ink={c.leather} />
      </StampRing>
    </View>
  );
}

type StampProps = Readonly<{
  /** What tells this stamp from the others: how it was pressed follows from it. */
  id: string;
  event: Readonly<{
    name: Bilingual;
    date: string;
    city: Bilingual | null;
    /** Whether the player's own event has a logo; another player's stamp has the logo's own address instead. */
    logo?: boolean | undefined;
    logoId?: string | null | undefined;
  }>;
  eventId?: string | undefined;
  state: StampState | null;
  onPress?: (() => void) | undefined;
}>;

type Words = ReturnType<typeof useI18n>["t"];

/** What the event came to, in words: the place, or that it still runs. */
function outcomeOf(state: StampState | null, t: Words): string | null {
  switch (state?.kind) {
    case "final":
      return t("passport.rank", { rank: state.rank });
    case "live":
      return t("passport.live");
    case "upcoming":
      return t("passport.upcoming");
    case "pending":
      return t("passport.rankPending");
    default:
      return null;
  }
}

/**
 * The last line under a stamp: a place as a number, what is still open as a tag. A place on the podium has its medal on the
 * stamp as well.
 */
function OutcomeLine({
  state,
  words,
}: Readonly<{ state: StampState | null; words: string | null }>) {
  return (
    <View style={s.outcome}>
      {words === null ? null : state?.kind === "final" ? (
        <AppText variant="label" style={s.rank}>
          {words}
        </AppText>
      ) : (
        <Tag tone={state?.kind === "live" ? "hot" : "calm"} label={words} />
      )}
    </View>
  );
}

/** Keeps the line of a fact that is not known, so what stands under it stays beside its neighbour's. */
const NONE = "\u00a0";

/** The event's logo, or its first letter, in the ring of its stamp, with the medal of a place on the podium. */
function Mark({ id, event, eventId, state }: Omit<StampProps, "onPress">) {
  const { language } = useI18n();
  const { ink, turn } = stampLook(id);
  return (
    <View aria-hidden>
      <StampRing ink={ink} turn={turn}>
        <StampMark
          eventId={eventId}
          name={event.name}
          logo={event.logo}
          logoId={event.logoId}
          letter={emblemOf(event.name, language)}
          ink={ink}
        />
      </StampRing>
      {state?.kind === "final" ? <StampMedal rank={state.rank} /> : null}
    </View>
  );
}

/** When and where it was, and what it came to. */
function Facts({ event, state }: Pick<StampProps, "event" | "state">) {
  const { t, language } = useI18n();
  return (
    <>
      <AppText muted style={s.fact}>
        {formatLocalDate(event.date, language)}
      </AppText>
      <AppText muted style={s.fact}>
        {event.city === null ? NONE : wordsIn(event.city, language)}
      </AppText>
      <OutcomeLine state={state} words={outcomeOf(state, t)} />
    </>
  );
}

/**
 * One stamp of the book: the event's own logo in its ring, its name, when and where it was, and the player's place. Names
 * are of different length: a stamp is as high as its neighbours, its name takes what is left over, and so the days, the
 * cities and the places of one row stand on one line. A stamp that leads somewhere is a button, called by its words.
 */
export function StampCard({ onPress, ...stamp }: StampProps) {
  const { language } = useI18n();
  const name = wordsIn(stamp.event.name, language);
  if (onPress === undefined)
    return (
      <View accessible style={s.stamp}>
        <Mark {...stamp} />
        <AppText {...NAME}>{name}</AppText>
        <Facts {...stamp} />
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.stamp, pressed && s.pressed]}
    >
      <Mark {...stamp} />
      <AppText {...NAME}>{name}</AppText>
      <Facts {...stamp} />
    </Pressable>
  );
}

/** Where a stamp leads: the event's story once it is over, the event itself while it runs. */
export function leadsTo(event: OwnEvent): (() => void) | undefined {
  const { eventId } = event;
  if (canOpenRecap(event))
    return () => router.push({ pathname: "/event/[eventId]/recap", params: { eventId } });
  return event.memberStatus === "active" && event.eventStatus === "live"
    ? () => router.push(`/event/${eventId}`)
    : undefined;
}

/** The places of the page: the stamps, then the empty ones that wait for the next events. */
function Places({
  stamps,
  ends,
  foot,
}: Readonly<{ stamps: readonly ReactNode[]; ends: boolean; foot?: ReactNode }>) {
  const empty = emptyPlaces(stamps.length, useColumns(), ends);
  return (
    <Book foot={foot}>
      {stamps}
      {Array.from({ length: empty }, (_, place) => (
        <EmptyPlace key={`empty-${place}`} />
      ))}
    </Book>
  );
}

/** What stands under the empty places of a book without a stamp. */
const Nothing = ({ title, children }: Readonly<{ title: string; children?: ReactNode }>) => (
  <>
    <AppText variant="title" accessibilityRole="header" style={s.nothing}>
      {title}
    </AppText>
    {children}
  </>
);

/** Your Event Passport (FR-709): a stamp for every event you played, newest first, with its date and final rank. */
export function OwnPassport({
  events,
  more,
}: Readonly<{ events: readonly OwnEvent[]; more: (() => void) | null }>) {
  const { t } = useI18n();
  const foot =
    events.length === 0 ? (
      <Nothing title={t("passport.empty")}>
        <Button label={t("nav.explore")} onPress={() => router.navigate("/explore")} />
      </Nothing>
    ) : more === null ? undefined : (
      <Button kind="quiet" label={t("locker.more")} onPress={more} />
    );
  return (
    <Places
      ends={more === null}
      foot={foot}
      stamps={events.map((event, index) => (
        <Enter key={event.eventId} index={index} from={1.12} rise={0} style={s.whole}>
          <StampCard
            id={event.eventId}
            eventId={event.eventId}
            event={event}
            state={stampState(event)}
            onPress={leadsTo(event)}
          />
        </Enter>
      ))}
    />
  );
}

/** Another player's passport: only the stamps the server sent (ended public events), each with its rank if it has one. */
export function PublicPassport({ stamps }: Readonly<{ stamps: readonly PublicStamp[] }>) {
  const { t } = useI18n();
  return (
    <Places
      ends
      foot={stamps.length === 0 ? <Nothing title={t("passport.publicEmpty")} /> : undefined}
      stamps={stamps.map((stamp, index) => (
        // A stamp has no id by design (no event id is sent): its name and day tell it from the others.
        <StampCard
          key={`${stamp.date}:${index}`}
          id={`${stamp.date}:${stamp.name.en}${stamp.name.ar}`}
          event={stamp}
          state={stamp.rank === null ? null : { kind: "final", rank: stamp.rank }}
        />
      ))}
    />
  );
}

const s = StyleSheet.create({
  whole: { alignSelf: "stretch", flexGrow: 1 },
  stamp: {
    alignSelf: "stretch",
    flexGrow: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: 4,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  /** Room for two lines, whatever the language makes of a name. */
  name: {
    flexGrow: 1,
    minHeight: 51,
    paddingTop: 7,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  fact: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  /** As high as a tag, whatever stands in it. */
  outcome: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 28,
    paddingTop: 2,
  },
  rank: { color: c.brassInk, fontSize: 14, lineHeight: 21, textAlign: "center" },
  nothing: { fontSize: 19, lineHeight: 28, textAlign: "center" },
});

const NAME = { variant: "label", numberOfLines: 3, style: s.name } as const;
