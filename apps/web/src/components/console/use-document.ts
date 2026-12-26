"use client";

import type { Language } from "@questify/shared";
import { useCalls } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { revertPath } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** One document of the catalog: where it is read, where it is saved, and what the API answers to a save. */
export type Document<All> = Source<All> &
  Readonly<{
    api: string;
    /** The document itself, where the read brings others along: all of it goes back only while it stands as it was seen. */
    holds: (all: All) => unknown;
    saved: (answer: unknown) => All | undefined;
  }>;

/**
 * A page that is one document of the catalog: it is saved whole, and what the last change replaced can be put back, from
 * the message right after a save or later from the page's menu. Neither goes over what a colleague changed meanwhile
 * (`useUnchanged`). `busy` lasts until the document is read again.
 */
export function useDocument<All>(
  language: Language,
  { api, holds, saved: savedAs, ...source }: Document<All>,
  reload: () => Promise<void>,
): Readonly<{
  busy: boolean;
  /**
   * Saves `whole`, made from what holds by now, unless `part` of it is another than the page knows. Resolves to whether
   * the API took it, once the document is read again.
   */
  save: (part: (all: All) => unknown, whole: (now: All) => object) => Promise<boolean>;
  /** Says that the API took a change, with the way back beside it, and reads the document again. */
  taken: (last: PostResult | null) => void;
  /** Puts back what the last change replaced. */
  back: () => Promise<void>;
}> {
  const { saved, say } = useToast();
  const { busy, run } = useCalls(language);
  const unchanged = useUnchanged(language);
  const backFrom = async (known: All) => {
    await run(
      async () =>
        (await unchanged({ ...source, known }, holds)) === null
          ? null
          : [{ method: "POST", path: revertPath(api), payload: {} }],
      ({ all }) => {
        if (!all) {
          return undefined;
        }
        say(translatorFor(language)("console.catalog.reverted"));
        return reload();
      },
    );
  };
  const took = (last: PostResult | null): Promise<void> => {
    const now = savedAs(last?.body);
    saved(now === undefined ? undefined : () => void backFrom(now));
    return reload();
  };
  const save = async (part: (all: All) => unknown, whole: (now: All) => object) => {
    const { all } = await run(
      async () => {
        const now = await unchanged(source, part);
        return now === null ? null : [{ method: "PUT", path: api, payload: whole(now) }];
      },
      (sent) => (sent.all ? took(sent.last) : undefined),
    );
    return all;
  };
  return {
    busy,
    save,
    taken: (last) => void took(last),
    back: () => backFrom(source.known),
  };
}
