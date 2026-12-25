import type { EventTicketKind, LocalizedText } from "@questify/shared";
import Constants from "expo-constants";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { sendTicket, type SendAnswer, type SendingOff } from "#src/event/help.ts";
import { usePhotoDraft, type PhotoDraftState } from "#src/event/PhotoField.tsx";
import { ticketPhotoPath } from "#src/event/photos.ts";
import { sendKey } from "#src/event/submissions.ts";
import {
  cardNeedsEvent,
  sendLine,
  sendPlatformTicket,
  usernameOf,
  type Way,
} from "#src/help/center.ts";
import {
  deviceFactsOf,
  loadExpoDevice,
  readModelName,
  type DeviceFacts,
} from "#src/help/device.ts";
import {
  isReady,
  saidFor,
  saidProblem,
  saidText,
  ticketChannel,
  type Said,
} from "#src/help/ticket-form.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The phone's facts for an app problem, read once: `expo-device` only now, and never the phone's own name. */
function useDeviceFacts(): DeviceFacts | null | undefined {
  const [facts, setFacts] = useState<DeviceFacts | null | undefined>(
    Platform.OS === "web" ? null : undefined,
  );
  useEffect(() => {
    if (Platform.OS === "web") return;
    let current = true;
    void readModelName(loadExpoDevice).then((modelName) => {
      if (!current) return;
      setFacts(
        deviceFactsOf({
          appVersion: Constants.expoConfig?.version,
          os: Platform.OS,
          osVersion: Platform.Version,
          modelName,
          androidModel: (Platform.constants as { Model?: string } | undefined)?.Model,
        }),
      );
    });
    return () => {
      current = false;
    };
  }, []);
  return facts;
}

/** Where a request goes: the event it is sent to, and the quest it speaks of. */
export type Place = Readonly<{ eventId: string | null; questId: string | null }>;

type Request = Readonly<{ kind: string; text: string; username: string; key: string }>;

/** An event request's photo, uploaded first when there is one (T-301b): its id, or why it could not be sent. */
async function photoFor(
  photos: PhotoDraftState,
  eventId: string,
  /** Uploads it again with a new key. */
  fresh = false,
): Promise<Readonly<{ photoId?: string }> | SendAnswer> {
  if (photos.draft === null) return {};
  const uploaded = await photos.upload(ticketPhotoPath(eventId), fresh);
  return uploaded.kind === "uploaded" ? { photoId: uploaded.photoId } : uploaded;
}

async function sendOnce(
  { eventId, questId }: Place,
  { kind, text, username, key }: Request,
  photo: Readonly<{ photoId?: string }> | SendAnswer,
): Promise<SendAnswer> {
  if ("kind" in photo) return photo;
  const reports = kind === "report_player";
  return sendTicket(api.session, {
    eventId: eventId ?? "",
    kind: kind as EventTicketKind,
    questId: reports ? null : questId,
    ...(reports ? { reportedUsername: usernameOf(username) } : {}),
    text,
    key,
    ...photo,
  });
}

/**
 * Sends a request to the event's team: its photo first, then the request with the photo's id. A photo the server calls
 * unusable (swept while the player waited) is uploaded again once and sent under the same key, which the refusal left
 * unused.
 */
async function sendToEvent(
  place: Place,
  photos: PhotoDraftState,
  request: Request,
): Promise<SendAnswer> {
  const eventId = place.eventId ?? "";
  const answer = await sendOnce(place, request, await photoFor(photos, eventId));
  if (answer.kind !== "refused" || answer.photoUnusable !== true) return answer;
  return sendOnce(place, request, await photoFor(photos, eventId, true));
}

/** Sends with one Idempotency-Key per text and photo, kept after a failure so Retry cannot send twice. */
function useSend(place: Place, facts: DeviceFacts | null | undefined, photos: PhotoDraftState) {
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ key: string; text: string } | undefined>(undefined);
  const send = async (kind: string, text: string, username: string): Promise<SendAnswer> => {
    // The photo by its picked file, not its upload key: a fresh upload after `photo_unusable` is the same send.
    const signature = `${kind}:${username}:${text}:${photos.draft?.photo.uri ?? ""}`;
    const key = sendKey(last, signature, randomUuid);
    setBusy(true);
    const answer =
      kind === "app_problem" || kind === "suggestion"
        ? await sendPlatformTicket(api.session, { kind, text, device: facts ?? null, key })
        : await sendToEvent(place, photos, { kind, text, username, key });
    setBusy(false);
    setLast(answer.kind === "sent" ? undefined : { key, text: signature });
    return answer;
  };
  return { busy, retrying: last !== undefined, send };
}

/** What stands in the way of the last send, in the screen's words or the server's own. */
const wrongOf = (said: Said, language: keyof LocalizedText): string | null =>
  saidText(said) ?? saidProblem(said)?.[language] ?? null;

/** One request on its way: what was written, whether it may be sent, and what came of it. */
export function useAsk(
  way: Way,
  place: Place,
  on: Readonly<{ sent: () => void; off: (why: SendingOff) => void }>,
) {
  const { t, language } = useI18n();
  const facts = useDeviceFacts();
  const photos = usePhotoDraft();
  const [text, setText] = useState("");
  const [username, setUsername] = useState("");
  const [said, setSaid] = useState<Said>(null);
  const [sent, setSent] = useState(false);
  const { busy, retrying, send } = useSend(place, facts, photos);
  // Where the phone's facts cannot be read, an app problem goes as feedback without them.
  const channel = ticketChannel(way.kind, facts) ?? way.kind;
  const ready = isReady(channel, text, username, facts) && !photos.uploading;
  const go = async () => {
    if (!ready || busy) return;
    const answer = await send(channel, text, username);
    if (answer.kind === "off") return on.off(answer.why);
    if (answer.kind !== "sent")
      return setSaid(saidFor(answer, sendLine(answer, !cardNeedsEvent(way.card)), t));
    setText("");
    setUsername("");
    setSaid(null);
    photos.clear();
    setSent(true);
    on.sent();
  };
  return {
    facts,
    photos,
    text,
    setText,
    username,
    setUsername,
    wrong: wrongOf(said, language),
    sent,
    /** A new request: the word that the last one arrived goes. */
    again: () => setSent(false),
    busy: busy || photos.uploading,
    retrying,
    ready,
    bare: channel !== way.kind,
    go,
  };
}

export type Ask = ReturnType<typeof useAsk>;
