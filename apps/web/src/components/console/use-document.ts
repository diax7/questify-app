"use client";

import type { Language } from "@questify/shared";
import { useCalls } from "#src/components/console/use-saving.ts";
import { revertPath } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * A page that is one document of the catalog: it is saved whole, and what the last change replaced can be put back, from
 * the message right after a save or later from the page's menu. `busy` lasts until the document is read again.
 */
export function useDocument(
  language: Language,
  api: string,
  reload: () => Promise<void>,
): Readonly<{
  busy: boolean;
  /** Resolves to whether the API took it, once the document is read again. */
  save: (whole: object) => Promise<boolean>;
  /** Says that the API took a change, with the way back beside it, and reads the document again. */
  taken: () => void;
  /** Puts back what the last change replaced. */
  back: () => Promise<void>;
}> {
  const { saved, say } = useToast();
  const { busy, run } = useCalls(language);
  const back = async () => {
    await run([{ method: "POST", path: revertPath(api), payload: {} }], ({ all }) => {
      if (!all) {
        return undefined;
      }
      say(translatorFor(language)("console.catalog.reverted"));
      return reload();
    });
  };
  const took = (): Promise<void> => {
    saved(() => void back());
    return reload();
  };
  const save = async (whole: object) => {
    const { all } = await run([{ method: "PUT", path: api, payload: whole }], (sent) =>
      sent.all ? took() : undefined,
    );
    return all;
  };
  return { busy, save, taken: () => void took(), back };
}
