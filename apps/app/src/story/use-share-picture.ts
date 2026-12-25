import type { EventRecap } from "@questify/shared";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { View } from "react-native";
import { createRecapSharer } from "#src/event/recap-share.ts";
import { prepareRecap, recapShareDeps, recapWay } from "#src/event/recap-share-native.ts";
import { recapShareText } from "#src/event/recap.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat } from "#src/motion/timing.ts";
import type { Drawn } from "#src/story/picture.ts";
import { useTheme } from "#src/theme/theme.tsx";

export type PictureShare = Readonly<{
  /** What the button does here: `save` in a browser that cannot hand a picture on; null where nothing works. */
  way: "share" | "save" | null;
  share: () => Promise<void>;
  busy: boolean;
  failed: boolean;
}>;

/**
 * Hands the player's picture to the phone's share sheet (ADR-339): made on this device, sent nowhere by us, without a word
 * or a link beside it. The last one is deleted before the next, and when the story closes. `ready`: the picture shows, so
 * a browser may begin to paint it; it only opens its share sheet right after a press. The button comes where the way on
 * stood: a press before the page has turned was the second of two on that one, and hands on nothing.
 */
export function useSharePicture(
  recap: EventRecap | null,
  picture: Readonly<{ view: RefObject<View | null>; parts: readonly Drawn[] }>,
  ready: boolean,
): PictureShare {
  const { t, language } = useI18n();
  const { text } = useTheme();
  const [sharer] = useState(() => createRecapSharer(recapShareDeps));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { view, parts } = picture;
  const heading = text.display.fontFamily;
  const label = text.label.fontFamily;
  const body = text.body.fontFamily;
  const target = useMemo(
    () => ({ view, parts, fonts: { heading, label, body } }),
    [view, parts, heading, label, body],
  );
  useEffect(() => {
    if (ready) prepareRecap(target);
  }, [ready, target]);
  const since = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    since.current = ready ? Date.now() : Number.POSITIVE_INFINITY;
  }, [ready]);
  useEffect(() => () => sharer.release(), [sharer]);
  const share = async () => {
    if (recap === null || Date.now() - since.current < beat.turn) return;
    setBusy(true);
    setFailed(false);
    try {
      await sharer.share(target, {
        message: recapShareText(recap, language, t),
        dialogTitle: t("recap.share"),
      });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return { way: recapWay(), share, busy, failed };
}
