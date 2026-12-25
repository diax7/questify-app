import type { MemberMapPin, MemberMaps, TeamMap, TeamMapPin } from "#src/maps/maps";
import { textOf, type Sample } from "#src/preview/sample";
import type { PlayerQuests } from "#src/preview/quests";
import type { MemberSession, SessionStatus, TeamSession } from "#src/sessions/sessions";
import {
  MEMBER_TAG_KINDS,
  type MemberSponsors,
  type MemberTagKind,
  type TeamSponsor,
} from "#src/sponsors/sponsors";

/** The event's sponsors, maps and agenda as the sample player reads them: the team's own lists by their public fields. */

/** Both languages of a text, each standing in for the other; null when neither is given. */
function bothOf(ar: string | null, en: string | null): { ar: string; en: string } | null {
  const [arabic, english] = [ar ?? en ?? "", en ?? ar ?? ""];
  return arabic === "" ? null : { ar: arabic, en: english };
}

const NOTHING = { ar: "", en: "" } as const;

const isMemberTag = (kind: string): kind is MemberTagKind =>
  MEMBER_TAG_KINDS.some((known) => known === kind);

export const sponsorsBody = (sponsors: readonly TeamSponsor[]): MemberSponsors => ({
  sponsors: sponsors.map((sponsor) => ({
    id: sponsor.id,
    name: bothOf(sponsor.nameAr, sponsor.nameEn) ?? NOTHING,
    tier: sponsor.tier,
    booth: sponsor.booth,
    logo: sponsor.logo ?? null,
    banner: sponsor.banner ?? null,
  })),
  tags: sponsors.flatMap((sponsor) =>
    sponsor.tags.flatMap(({ kind, targetId }) =>
      isMemberTag(kind) ? [{ kind, targetId, sponsorId: sponsor.id }] : [],
    ),
  ),
});

type Quest = PlayerQuests["quests"][number];

/** A pin as a member sees it, or none when it stands on a quest they cannot see. */
function pinOf(pin: TeamMapPin, quests: ReadonlyMap<string, Quest>): MemberMapPin[] {
  const quest = pin.questId === null ? null : quests.get(pin.questId);
  if (quest === undefined) return [];
  const title = quest === null ? null : (bothOf(quest.title.ar, quest.title.en) ?? NOTHING);
  return [
    {
      id: pin.id,
      kind: pin.kind,
      amenity: pin.amenity,
      x: pin.x,
      y: pin.y,
      name: title ?? bothOf(pin.nameAr, pin.nameEn),
      details: bothOf(pin.detailsAr, pin.detailsEn),
      quest:
        quest === null || title === null
          ? null
          : { id: quest.id, title, points: quest.points, state: quest.state },
    },
  ];
}

export function mapsBody(maps: readonly TeamMap[], list: readonly Quest[]): MemberMaps {
  const quests = new Map(list.map((quest) => [quest.id, quest]));
  return {
    maps: maps.map((map) => ({
      id: map.id,
      name: bothOf(map.nameAr, map.nameEn) ?? NOTHING,
      image:
        map.image === null || map.image === undefined
          ? null
          : { id: map.image.id, width: map.image.width, height: map.image.height },
      pins: map.pins.flatMap((pin) => pinOf(pin, quests)),
    })),
    here: null,
  };
}

function sessionStatus(session: TeamSession, sample: Sample): SessionStatus {
  if (session.access === "open") return "open";
  const closed =
    !session.registrationOpen ||
    Date.parse(sample.at(session.startsAt)) <= sample.now ||
    (session.closesAt !== null && Date.parse(sample.at(session.closesAt)) <= sample.now);
  if (closed) return "closed";
  return session.seats !== null && session.registered >= session.seats ? "full" : "available";
}

function sessionView(
  session: TeamSession,
  quests: ReadonlyMap<string, Quest>,
  sample: Sample,
): MemberSession {
  const quest = session.questId === null ? undefined : quests.get(session.questId);
  return {
    id: session.id,
    kind: session.kind,
    title: bothOf(session.titleAr, session.titleEn) ?? NOTHING,
    description: bothOf(session.descriptionAr, session.descriptionEn) ?? { ar: null, en: null },
    place: bothOf(session.placeAr, session.placeEn) ?? { ar: null, en: null },
    speakers: [...session.speakers],
    startsAt: sample.at(session.startsAt),
    endsAt: sample.at(session.endsAt),
    access: session.access,
    seats: session.seats,
    seatsLeft: session.seats === null ? null : Math.max(session.seats - session.registered, 0),
    points: session.points,
    registered: false,
    checkedIn: false,
    started: Date.parse(sample.at(session.startsAt)) <= sample.now,
    cancellable: false,
    status: sessionStatus(session, sample),
    quest: quest === undefined ? null : { id: quest.id, title: textOf(quest.title) },
  };
}

export function sessionsBody(
  sessions: readonly TeamSession[],
  list: readonly Quest[],
  sample: Sample,
): { sessions: MemberSession[] } {
  const quests = new Map(list.map((quest) => [quest.id, quest]));
  return {
    sessions: sessions
      .map((session) => sessionView(session, quests, sample))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  };
}
