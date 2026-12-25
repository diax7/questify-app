"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { clockIn } from "#src/lib/clock.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { ConsoleRead } from "#src/lib/use-console-read.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Late } from "#src/ui/Late.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** What a page reads from the console's API, and the way to ask for it again (`useConsoleRead`). */
export type Read<T> = Readonly<{ state: ConsoleRead<T>; reload: () => Promise<void> }>;

/** The page a page about one thing leads back to. */
type Back = Readonly<{ href: string; label: string }>;

/** The page is about something that is not there: a link that is too old, a draft that was deleted. */
function Gone({ language, back }: Readonly<{ language: Language; back: Back }>) {
  return (
    <StateView
      size="page"
      art="guide-lost"
      title={translatorFor(language)("visit.lost")}
      action={
        <ButtonLink variant="primary" href={back.href}>
          {back.label}
        </ButtonLink>
      }
    />
  );
}

/**
 * What the console shows of one read: its shape while it is on the way, a failure with "Try again" in its place, else
 * the answer, with its age over it when a newer one did not come.
 */
export function Answer<T>({
  language,
  read: { state, reload },
  shape = "list",
  children,
}: Readonly<{
  language: Language;
  read: Read<T>;
  shape?: "list" | "form" | "figures";
  children: (value: T) => ReactNode;
}>) {
  const [asking, setAsking] = useState(false);
  const again = async () => {
    setAsking(true);
    await reload();
    setAsking(false);
  };
  if (state.kind === "loading") {
    return <Skeleton label={translatorFor(language)("common.loading")} shape={shape} />;
  }
  if (state.kind === "failed") {
    return <Failed language={language} busy={asking} retry={() => void again()} />;
  }
  return (
    <>
      {state.late ? (
        <Late language={language} time={clockIn(state.at, SAUDI_ZONE)} retry={() => void again()} />
      ) : null}
      {children(state.value)}
    </>
  );
}

/**
 * A page about one thing (a player, an organizer, an event): the name of its list and the way back while it is read or
 * when it does not come, the way back alone when there is no such thing, else the page, which brings its own header.
 */
export function OnePage<T>({
  language,
  read,
  title,
  back,
  children,
}: Readonly<{
  language: Language;
  read: Read<T>;
  title: string;
  back: Back;
  children: (value: T) => ReactNode;
}>) {
  const { state } = read;
  if (state.kind === "failed" && state.gone === true) {
    return <Gone language={language} back={back} />;
  }
  return (
    <Stack>
      {state.kind === "ready" ? null : <PageHeader title={title} back={back} />}
      <Answer language={language} read={read}>
        {children}
      </Answer>
    </Stack>
  );
}
