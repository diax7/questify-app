import type { Language } from "@questify/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { newestOnly } from "#src/lib/newest-only.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import {
  planOf,
  refusedKeyOf,
  rowsFor,
  scenesToSave,
  type BigScreenPlan,
  type SceneRow,
} from "#src/lib/scene-plan.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Rows = readonly SceneRow[];
/** A new list, and what to say once it is kept ("Saved" when nothing better is given). */
type Change = Readonly<{ rows: Rows; says?: string | undefined }>;

export type Scenes = Readonly<{
  /** What the server offers; null until it has been read. */
  plan: BigScreenPlan | null;
  rows: Rows;
  /** The list could not be read; `retry` asks again. */
  failed: boolean;
  retry: () => void;
  change: (rows: Rows, says?: string) => void;
}>;

const savePlan = (api: string, rows: Rows): Promise<PostResult> =>
  requestJson(
    "PUT",
    api,
    { scenes: scenesToSave(rows) },
    { "idempotency-key": crypto.randomUUID() },
  );

/** The sign-in is over. The shell says so over the page and leads back to it (`ui/SessionGate.tsx`). */
const signedOut = ({ status, body }: PostResult): boolean => saysEnded(status ?? 0, body);

/**
 * The event's list of scenes. A change stands on the page at once and is saved at once; the message says so and can take
 * it back. When the server does not keep it, the page shows what the server has and says why.
 */
export function useScenes(api: string, language: Language): Scenes {
  const t = useTranslator(language);
  const toast = useToast();
  const [plan, setPlan] = useState<BigScreenPlan | null>(null);
  const [rows, setRows] = useState<Rows>([]);
  const [failed, setFailed] = useState(false);
  /** The lines as the server last confirmed them. */
  const kept = useRef<Rows>([]);
  const settle = useRef<(result: PostResult, asked: Change) => void>(() => undefined);
  const refuse = useRefusal(language, (body) => {
    const reason = refusedKeyOf(body);
    return reason === undefined ? undefined : t(reason);
  });

  const read = useCallback(async (): Promise<PostResult> => {
    const result = await requestJson("GET", api);
    const found = result.ok ? planOf(result.body) : undefined;
    if (found === undefined) {
      return { ...result, ok: false };
    }
    kept.current = rowsFor(found);
    setPlan(found);
    setRows(kept.current);
    return result;
  }, [api]);
  const open = useCallback(() => {
    setFailed(false);
    void read().then((result) => setFailed(!result.ok && !signedOut(result)));
  }, [read]);
  useEffect(open, [open]);

  // One sender for the page's life: a new one would not know what is still on its way.
  const send = useMemo(
    () =>
      newestOnly<Change, PostResult>(
        (asked) => savePlan(api, asked.rows),
        (result, asked) => settle.current(result, asked),
      ),
    [api],
  );
  const change = useCallback(
    (next: Rows, says?: string) => {
      toast.pressed();
      setRows(next);
      void send({ rows: next, says });
    },
    [send, toast],
  );
  useEffect(() => {
    settle.current = (result, asked) => {
      if (!result.ok) {
        refuse(result);
        setRows(kept.current);
        if (!signedOut(result)) {
          void read();
        }
        return;
      }
      const before = kept.current;
      const undo = () => change(before);
      kept.current = asked.rows;
      if (asked.says === undefined) {
        toast.saved(undo);
      } else {
        toast.say(asked.says, undo);
      }
    };
  }, [refuse, toast, read, change]);
  return { plan, rows, failed, retry: open, change };
}
