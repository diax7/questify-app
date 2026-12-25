"use client";

import type { Language, SouvenirList, SouvenirRule } from "@questify/shared";
import { useEffect, useState } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import styles from "#src/components/souvenirs/souvenirs.module.css";
import { useAudience, type Stage } from "#src/components/souvenirs/use-audience.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { readTrail } from "#src/lib/quest-trail.ts";
import { textFor } from "#src/lib/quests.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { readSouvenirs, sentBy, SOUVENIRS, stillWaiting } from "#src/lib/souvenir-form.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { useToast } from "#src/ui/Toast.tsx";

export type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** Souvenirs are sent while people play, so the numbers are read again by themselves. */
const EVERY_MS = 10_000;

/** What waits to be sent, once a second look has found it too. */
function useWaiting(list: SouvenirList | undefined): number {
  const [looks, setLooks] = useState<readonly number[]>([]);
  useEffect(() => {
    if (list !== undefined) {
      setLooks((before) => [...before.slice(-1), list.due]);
    }
  }, [list]);
  return list === undefined ? 0 : stillWaiting(list, looks.length < 2 ? 0 : (looks[0] ?? 0));
}

const NONE: readonly SouvenirRule[] = [];

/** The event's souvenirs and the names of its stages, as they are now; an archived event's are only read. */
export function useSouvenirs(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const read = useEventRead(`${api}${SOUVENIRS}`, readSouvenirs, api, EVERY_MS);
  const trail = useEventRead(`${api}/quests`, readTrail, api);
  const list = read.state.kind === "ready" ? read.state.value : undefined;
  const stages: readonly Stage[] =
    trail.state.kind === "ready"
      ? trail.state.value.categories.map(({ id, name }) => ({ id, name: textFor(name, language) }))
      : [];
  const rules = list?.rules ?? NONE;
  const changes = list?.archived === false;
  return { api, read, trail, list, rules, changes, stages, waiting: useWaiting(list) };
}

export type Souvenirs = ReturnType<typeof useSouvenirs>;

/**
 * What can be done with a souvenir: a draft is activated or deleted, an active one is stopped, and what the server could
 * not send is sent again. Activating is a promise to players, so it says what it promises and to whom.
 */
export function useSouvenirActions(
  language: Language,
  { api, read, stages }: Souvenirs,
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const { say } = useToast();
  const { who, needs } = useAudience(language, stages);
  const { ask, dialog } = useConfirmation(language);
  const { remove, dialog: removal } = useRemoval(language, api, done);
  const { busy, send } = useChange(language, api, (body) => {
    if (errorCodeOf(body) === "souvenir_changed") {
      read.reload();
    }
    return undefined;
  });
  const about = (rule: SouvenirRule) => (
    <div className={styles.asked}>
      <strong>
        <bdi>{rule.item.name[language]}</bdi>
      </strong>
      <span>{who(rule)}</span>
      <span>{needs(rule)}</span>
    </div>
  );
  const activate = (rule: SouvenirRule) =>
    ask({
      title: t("souvenir.confirm"),
      body: t("souvenir.promise"),
      facts: about(rule),
      confirmLabel: t("souvenir.activate"),
      run: async () => {
        const path = `${SOUVENIRS}/${rule.id}/activate`;
        const payload = { targetIds: rule.targetIds };
        if ((await send({ method: "POST", path, payload })) !== null) {
          say(t("office.souvenirActive"));
        }
      },
    });
  const stop = (rule: SouvenirRule) =>
    ask({
      title: t("souvenir.stopConfirm"),
      body: t("souvenir.stopHint"),
      facts: about(rule),
      confirmLabel: t("souvenir.stop"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "POST", path: `${SOUVENIRS}/${rule.id}/stop` })) !== null) {
          say(t("office.souvenirStopped"));
        }
      },
    });
  const sendWaiting = async () => {
    const answer = await send({ method: "POST", path: `${SOUVENIRS}/process` });
    if (answer !== null) {
      say(t("office.sent", { count: sentBy(answer.body) }));
    }
  };
  return { busy, activate, stop, remove, sendWaiting, dialog, removal };
}

export type SouvenirActions = ReturnType<typeof useSouvenirActions>;

/** The menu of a souvenir: what takes it away while it is a draft, and what ends it once it runs. */
export function useSouvenirMenu(
  language: Language,
  { stop, remove }: SouvenirActions,
  results: string,
): (rule: SouvenirRule) => MenuItems {
  const t = useTranslator(language);
  return (rule) => [
    rule.waitingForResults && { label: t("prizes.link"), icon: "trophy", href: results },
    rule.status === "active" && {
      label: t("souvenir.stop"),
      icon: "blocked",
      danger: true,
      select: () => stop(rule),
    },
    rule.status === "draft" && {
      label: t("souvenir.remove"),
      icon: "trash",
      danger: true,
      select: () =>
        remove({
          name: rule.item.name[language],
          title: t("office.deleteDraft"),
          body: t("office.nobodyYet"),
          action: t("souvenir.remove"),
          path: `${SOUVENIRS}/${rule.id}`,
          says: t("office.draftDeleted"),
        }),
    },
  ];
}
