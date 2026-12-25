import { useCallback, useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { Sheet } from "#src/components/Sheet.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Way } from "#src/event/moment.ts";
import { rankOf } from "#src/event/place.ts";
import { balanceOf } from "#src/event/purse.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import type { LivePhone } from "#src/preview/phone.ts";
import { sampleWin } from "#src/preview/sample-win.ts";
import { preview } from "#src/preview/start.ts";
import type { Taken } from "#src/seal/follow.ts";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";

/** A press on "Play the celebration": each one starts from the beginning. */
type Play = Readonly<{ turn: number; taken: Taken }>;

/** The seal it ends in; an event without a quest shows the one of a scan. */
const sealOf = ({ taken }: Play): string => taken.award.quest?.type ?? "check_in";

/**
 * The end of a quest on the organizer's live phone, when their dashboard asks for it: the same one every player sees
 * (ADR-845), in the event's own look, with the player and the quest of the preview. In the app as always there is none.
 */
export function Celebration() {
  return preview === undefined ? null : <Stage phone={preview} />;
}

function Stage({ phone }: Readonly<{ phone: LivePhone }>) {
  const { eventId } = useEvent();
  const { t } = useI18n();
  const [play, setPlay] = useState<Play | null>(null);
  const [open, setOpen] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const type = play === null ? undefined : sealOf(play);
  const close = useCallback(() => setOpen(false), []);
  useEffect(
    () =>
      phone.listen((message) => {
        if (message.type !== "celebrate") return;
        void fetchQuests(api.session, eventId).then((list) => {
          const view = list.kind === "quests" ? list.view : null;
          const known = { balance: balanceOf(eventId), rank: rankOf(eventId) };
          const taken = sampleWin(eventId, view, known);
          setPlay((before) => ({ turn: (before?.turn ?? 0) + 1, taken }));
          setOpen(true);
        });
      }),
    [phone, eventId],
  );
  const leaveFor = (way: Way, quest?: string) => {
    close();
    openWay(way, eventId, quest);
  };
  const out = {
    next: (questId: string) => leaveFor("quest", questId),
    way: (way: Way) => leaveFor(way),
    back: close,
  };
  return (
    <>
      <SealPicture type={type} onReady={setDrawn} />
      <Sheet visible={open && drawn === type} bare title={t("questsTab.done")} onClose={close}>
        {play === null ? null : (
          <SealStage key={play.turn} eventId={eventId} taken={play.taken} type={type} out={out} />
        )}
      </Sheet>
    </>
  );
}
