"use client";

import type { Language } from "@questify/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { newestOnly } from "#src/lib/newest-only.ts";
import { morePhotos, pickerOf, type PickerPhoto } from "#src/lib/photo-wall.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

export type Wall = readonly PickerPhoto[];

/** A photo's link lives for two minutes: a photo that is only shown later needs one that is not much older. */
const EVERY_MS = 60_000;

const saveWall = (path: string, wall: Wall): Promise<PostResult> =>
  requestJson(
    "PUT",
    path,
    { submissionIds: wall.map(({ submissionId }) => submissionId) },
    { "idempotency-key": crypto.randomUUID() },
  );

/** The photos that can go on the wall after the first ones, read when somebody asks for them. */
function useFurther(language: Language, path: string, next: string | null) {
  const refuse = useRefusal(language);
  const [further, setFurther] = useState<Readonly<{ photos: Wall; cursor: string | null }>>();
  const [growing, setGrowing] = useState(false);
  const cursor = further === undefined ? next : further.cursor;
  /** Resolves to whether some came. */
  const more = async (from: string): Promise<boolean> => {
    setGrowing(true);
    const result = await requestJson("GET", `${path}?cursor=${encodeURIComponent(from)}`);
    setGrowing(false);
    const page = result.ok ? pickerOf(result.body) : undefined;
    if (page === undefined) {
      refuse(result);
      return false;
    }
    setFurther((before) => ({
      photos: morePhotos(before?.photos ?? [], page.candidates),
      cursor: page.cursor,
    }));
    return page.candidates.length > 0;
  };
  return {
    photos: further?.photos ?? [],
    more: cursor === null ? null : () => more(cursor),
    growing,
  };
}

/**
 * The wall as it stands here. A change shows at once and is saved at once; its message can take it back. When the server
 * does not keep it, the wall is again what the server has. `kept` is what the server last said.
 */
function useKept(language: Language, path: string, kept: Wall | undefined, refresh: () => unknown) {
  const refuse = useRefusal(language);
  const { saved, pressed } = useToast();
  const [put, setPut] = useState<Wall | null>(null);
  const confirmed = useRef<Wall>([]);
  const sending = useRef(false);
  const settle = useRef<(result: PostResult, asked: Wall) => void>(() => undefined);
  useEffect(() => {
    if (kept !== undefined && !sending.current) {
      confirmed.current = kept;
      setPut(null);
    }
  }, [kept]);

  // One sender for the page's life: a new one would not know what is still on its way.
  const send = useMemo(
    () =>
      newestOnly<Wall, PostResult>(
        (wall) => saveWall(path, wall),
        (result, asked) => settle.current(result, asked),
      ),
    [path],
  );
  const change = useCallback(
    (next: Wall) => {
      pressed();
      sending.current = true;
      setPut(next);
      void send(next);
    },
    [send, pressed],
  );
  useEffect(() => {
    settle.current = (result, asked) => {
      sending.current = false;
      if (!result.ok) {
        setPut(null);
        refuse(result);
        refresh();
        return;
      }
      const before = confirmed.current;
      confirmed.current = asked;
      saved(() => change(before));
    };
  }, [refuse, refresh, saved, change]);
  return { wall: put ?? kept ?? [], change };
}

/** The photo wall of the big screen (T-504b, FR-636): the photos on it, in their order, and those that can go on it. */
export function useWall(language: Language, api: string) {
  const path = `${api}/photo-wall`;
  const read = useEventRead(path, pickerOf, api, EVERY_MS);
  const now = read.state.kind === "ready" ? read.state.value : undefined;
  const { wall, change } = useKept(language, path, now?.picked, read.refresh);
  const { photos, more, growing } = useFurther(language, path, now?.cursor ?? null);
  return { read, wall, change, photos: morePhotos(now?.candidates ?? [], photos), more, growing };
}
