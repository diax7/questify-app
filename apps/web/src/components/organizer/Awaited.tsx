"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clockIn } from "#src/lib/clock.ts";
import { Failed } from "#src/ui/Failed.tsx";
import { Late } from "#src/ui/Late.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** Something that is read before it can be shown or filled in, as a read gives it. */
export type Needed = Readonly<{
  state:
    | Readonly<{ kind: "loading" | "failed" }>
    /** `late`: a newer answer was asked for and did not come; `at` is when this one did. */
    | Readonly<{ kind: "ready"; at?: Date; late?: boolean }>;
  reload: () => unknown;
}>;

/** When an answer came that should be newer by now; nothing for any other read. */
const lateSince = ({ state }: Needed): readonly Date[] =>
  state.kind === "ready" && state.late === true && state.at !== undefined ? [state.at] : [];

/**
 * The worst standing of several reads: one that failed, one still on the way, or all there. When newer answers did not
 * come, the oldest of them says how old the page is, and asking again asks for each of them.
 */
export function allOf(...reads: readonly Needed[]): Needed {
  const kinds = reads.map(({ state }) => state.kind);
  const since = reads.flatMap(lateSince).map((at) => at.getTime());
  const there: Needed["state"] =
    since.length === 0
      ? { kind: "ready" }
      : { kind: "ready", at: new Date(Math.min(...since)), late: true };
  const behind = (read: Needed) => read.state.kind === "failed" || lateSince(read).length > 0;
  return {
    state: kinds.includes("failed")
      ? { kind: "failed" }
      : kinds.includes("loading")
        ? { kind: "loading" }
        : there,
    reload: () => reads.filter(behind).forEach(({ reload }) => reload()),
  };
}

/** Over an answer that should be newer by now: how old it is, and the way to ask again. */
function Age({
  language,
  read: { state, reload },
}: Readonly<{ language: Language; read: Needed }>) {
  const zone = useEventZone();
  return state.kind === "ready" && state.late === true && state.at !== undefined ? (
    <Late language={language} time={clockIn(state.at, zone)} retry={() => void reload()} />
  ) : null;
}

/**
 * What is drawn once `read` has brought it: until then its shape, and a failure with "Try again" in its place. When a
 * newer answer did not come, it says how old this one is; a form does not, because it is about what is typed in it.
 */
export function Awaited({
  language,
  read,
  shape = "list",
  children,
}: Readonly<{
  language: Language;
  /** Left out when there is nothing to wait for. */
  read: Needed | undefined;
  shape?: "list" | "form" | "figures";
  children: ReactNode;
}>) {
  const t = useTranslator(language);
  switch (read?.state.kind) {
    case "loading":
      return <Skeleton label={t("common.loading")} shape={shape} />;
    case "failed":
      return <Failed language={language} retry={() => void read.reload()} />;
    default:
      return (
        <>
          {read === undefined || shape === "form" ? null : <Age language={language} read={read} />}
          {children}
        </>
      );
  }
}
