import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Section } from "#src/components/Card.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Sign } from "#src/places/Pin.tsx";
import { QuestRows, SpotCard, type AtPlace } from "#src/places/SpotCard.tsx";
import type { Spot, SpotQuest } from "#src/places/spots.ts";

export type AtOf = (name: string) => AtPlace;

/** A place that only the quests name, where the organizer has no map: it looks like any other place. */
export const namedSpot = (name: string): Spot => ({
  id: name,
  kind: "place",
  x: 0,
  y: 0,
  name,
  details: "",
  here: false,
  quest: null,
  next: false,
  place: "",
  goal: false,
  face: { icon: "location-outline" },
  desk: false,
});

/** The quest of the pin a link asked for is done at this place. */
const holds = ({ quests }: AtPlace, asked: Spot | undefined): boolean =>
  asked?.quest != null && quests.some(({ id }) => id === asked.quest?.id);

/** What a link asked for comes into view. */
function Brought({ asked, children }: Readonly<{ asked: boolean; children: ReactNode }>) {
  const part = useRef<View>(null);
  const bring = useBring();
  useEffect(() => {
    if (asked) bring(part.current, "whole");
  }, [asked, bring]);
  return (
    <View ref={part} collapsable={false}>
      {children}
    </View>
  );
}

function Place({
  spot,
  at,
  eventId,
  lifted,
  index,
}: Readonly<{ spot: Spot; at: AtPlace; eventId: string; lifted: boolean; index: number }>) {
  return (
    <Brought asked={lifted}>
      <Enter index={index}>
        <SpotCard spot={spot} at={at} eventId={eventId} lifted={lifted} />
      </Enter>
    </Brought>
  );
}

/**
 * An event's places without a picture of where they are: a card for each with what there is to do, the quests that name no
 * place before them, and the services in a short list. Pins on a blank sheet would only say that something is missing.
 */
export function PlaceCards({
  spots,
  atOf,
  eventId,
  chosen,
}: Readonly<{
  spots: readonly Spot[];
  atOf: AtOf;
  eventId: string;
  chosen: string | undefined;
}>) {
  const { t } = useI18n();
  const { places, services, free } = useMemo(() => {
    const stands = spots.filter(({ kind }) => kind === "place");
    const there = new Set(stands.flatMap(({ name }) => atOf(name).quests.map(({ id }) => id)));
    const quests = spots.flatMap(({ quest }): SpotQuest[] => (quest === null ? [] : [quest]));
    return {
      places: stands,
      services: spots.filter(({ kind }) => kind === "service"),
      free: quests.filter(({ id }) => !there.has(id)),
    };
  }, [spots, atOf]);
  const asked = spots.find(({ id }) => id === chosen);
  return (
    <View style={s.cards}>
      {free.length === 0 ? null : (
        <Brought asked={free.some(({ id }) => id === asked?.quest?.id)}>
          <Section title={t("nav.quests")}>
            <QuestRows quests={free} eventId={eventId} />
          </Section>
        </Brought>
      )}
      {places.map((spot, index) => (
        <Place
          key={spot.id}
          spot={spot}
          at={atOf(spot.name)}
          eventId={eventId}
          lifted={spot.id === chosen || holds(atOf(spot.name), asked)}
          index={index}
        />
      ))}
      {services.length === 0 ? null : (
        <Brought asked={asked?.kind === "service"}>
          <Section title={t("places.services")}>
            <Rows>
              {services.map(({ id, face, name, details }) => (
                <Row
                  key={id}
                  low
                  whole
                  lead={<Sign face={face} size={36} />}
                  title={name}
                  note={details}
                />
              ))}
            </Rows>
          </Section>
        </Brought>
      )}
    </View>
  );
}

const s = StyleSheet.create({ cards: { gap: 14 } });
