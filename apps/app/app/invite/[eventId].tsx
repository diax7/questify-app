import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { DoorScreen } from "#src/join/DoorScreen.tsx";
import { inviteDoor } from "#src/join/door.ts";

/** An event whose guest list holds the player's phone or email (FR-133): joined without a code or an approval. */
export default function InviteScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const door = useMemo(() => inviteDoor(String(eventId)), [eventId]);
  return <DoorScreen key={door.place} door={door} />;
}
