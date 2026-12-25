import type { MessageKey } from "@questify/shared";
import { router } from "expo-router";
import type { Pose } from "#src/art/Guide.tsx";
import { clockText } from "#src/auth/code-entry.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { useSecondsUntil } from "#src/auth/use-seconds-until.ts";
import { StateView, type StateAction } from "#src/components/StateView.tsx";
import { CodeForm } from "#src/home/CodeForm.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Door } from "#src/join/door.ts";
import type { DoorView, Stop } from "#src/join/door-view.ts";

type Stopped = Extract<DoorView, { kind: "stop" }>;

type Look = Readonly<{
  pose: Pose;
  /** The words where the server sent none. */
  words: MessageKey;
  /**
   * The app's own few words are the heading also when the server sent some, because a person reads them at a glance; and
   * this stands under them.
   */
  under?: "the wait" | "the server's words" | "nothing";
}>;

/** Who tells it, and in which words. */
const LOOKS: Readonly<Record<Stop, Look>> = {
  not_found: { pose: "lost", words: "join.notFound" },
  gone: { pose: "lost", words: "arrival.inviteGone" },
  throttled: { pose: "wait", words: "arrival.tooMany", under: "the wait" },
  closed: { pose: "guard", words: "error.generic" },
  invited: { pose: "guard", words: "arrival.inviteOnly", under: "nothing" },
  email: { pose: "guard", words: "error.generic" },
  inside: { pose: "point", words: "join.already" },
  paused: { pose: "repair", words: "arrival.backSoon", under: "the server's words" },
};

type Ways = Readonly<{ action?: StateAction; second?: StateAction }>;

/** The way on from each: nobody is left before a closed gate (PG-31), and nobody is asked to try while it cannot help. */
function useWays(
  { stop, eventId }: Stopped,
  {
    busy,
    holds,
    retry,
    again,
  }: Readonly<{ busy: boolean; holds: boolean; retry: () => void; again: () => void }>,
): Ways {
  const { t } = useI18n();
  const to = (label: MessageKey, path: "/home" | "/explore" | `/event/${string}`): StateAction => ({
    label: t(label),
    onPress: () => router.replace(path),
  });
  const home = to("eventHome.backHome", "/home");
  const later = holds
    ? { action: home }
    : { action: { label: t("common.retry"), onPress: retry, busy }, second: home };
  const addEmail = {
    label: t("account.addEmail"),
    onPress: () => {
      // They come back to the card with its button, and not to the refusal.
      again();
      router.push({ pathname: "/account", params: { channel: "email" } });
    },
  };
  const ways: Readonly<Record<Stop, Ways>> = {
    not_found: {},
    gone: { action: to("onboarding.explore", "/explore") },
    throttled: later,
    paused: later,
    closed: { action: home },
    invited: { action: home },
    inside: { action: eventId === null ? home : to("arrival.goIn", `/event/${eventId}`) },
    email: { action: addEmail, second: home },
  };
  return ways[stop];
}

/** The domains that the server's sentence names keep their own direction inside an Arabic one. */
const inOrder = (words: string) => words.replace(/@[\w-]+(?:\.[\w-]+)*/gu, isolatedLtr);

/** The heading, and the one fact that belongs under it: when to try again, or what Questify's team has written. */
function useWords({ stop, words }: Stopped, door: Door, left: number) {
  const { t, language } = useI18n();
  const { words: own, under } = LOOKS[stop];
  const said = words === null ? undefined : inOrder(words[language]);
  if (under !== undefined) {
    const wait = left > 0 ? t("arrival.tryIn", { time: clockText(left) }) : undefined;
    const facts = { "the wait": wait, "the server's words": said, nothing: undefined };
    return { title: t(own), fact: facts[under] };
  }
  const key = stop === "not_found" && door.kind === "rehearsal" ? "rehearsal.notFound" : own;
  return { title: said ?? t(key), fact: undefined };
}

/** Why there is no card to join with, and what a person can do about it. */
export function DoorStop({
  view,
  door,
  ...ways
}: Readonly<{
  view: Stopped;
  door: Door;
  busy: boolean;
  /** Asks again what was just refused. */
  retry: () => void;
  /** Puts the refusal away. */
  again: () => void;
}>) {
  const left = useSecondsUntil(view.held);
  const unknown = view.stop === "not_found";
  return (
    <>
      <StateView
        alert
        pose={LOOKS[view.stop].pose}
        {...useWords(view, door, left)}
        size={unknown ? "section" : "page"}
        {...useWays(view, { ...ways, holds: left > 0 })}
      />
      {unknown ? <CodeForm instead tried={door.back["code"]} /> : null}
    </>
  );
}
