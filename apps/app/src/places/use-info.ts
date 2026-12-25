import type { MemberSession } from "@questify/shared";
import { router } from "expo-router";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { fetchAgenda } from "#src/event/agenda.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchHome, type Home } from "#src/event/home-api.ts";
import { keepHome } from "#src/event/kept-homes.ts";
import { forget } from "#src/event/launch.ts";
import { fetchRules, type RulesAnswer } from "#src/event/rules-api.ts";
import { useKeptHome } from "#src/event/use-help.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { toHome } from "#src/places/again.ts";
import { useRead } from "#src/questify/use-read.ts";

/** Home as the server has it. An answer that ends the visit leads to where it is said, as on Home itself. */
async function readHere(eventId: string): Promise<Home | null> {
  const answer = await fetchHome(
    api.session,
    eventId,
    (body) => void keepHome(keyValueStore, eventId, body, Date.now()),
  );
  if (answer.kind === "home") return answer.home;
  if (answer.kind === "unavailable") router.replace(`/event/${eventId}`);
  if (answer.kind === "signed_out") return toHome();
  if (answer.kind === "gone") {
    await forget(keyValueStore, eventId);
    return toHome();
  }
  return null;
}

/** The official rules. That there are none is an answer; one that could not be read is asked for again. */
async function readRules(
  eventId: string,
): Promise<Exclude<RulesAnswer, { kind: "network" }> | null> {
  const answer = await fetchRules(api.session, eventId);
  return answer.kind === "network" ? null : answer;
}

/** The name of the event the page belongs to, from the first moment on: what is known of it is known somewhere already. */
export function useEventName(home: Home | null): string {
  const { language } = useI18n();
  const { eventId, events, knownName } = useEvent();
  const name = home?.event.name ?? events?.find(({ id }) => id === eventId)?.name;
  return name === undefined ? (knownName ?? "") : textIn(name, language);
}

/** Everything the event's own page is made of. What this phone last saw stands there at once. */
export function useInfo() {
  const { eventId, featureOn } = useEvent();
  const kept = useKeptHome(eventId);
  const home = useRead(() => readHere(eventId), [eventId]);
  const rules = useRead(() => readRules(eventId), [eventId]);
  const agendaOn = featureOn("agenda");
  const agenda = useRead<readonly MemberSession[]>(async () => {
    if (!agendaOn) return [];
    const answer = await fetchAgenda(api.session, eventId);
    return answer.kind === "agenda" ? answer.sessions : null;
  }, [eventId, agendaOn]);
  return {
    home: { ...home, data: home.data ?? kept },
    rules,
    /** Until the agenda has been read it is taken to hold something: only an empty one has no line here. */
    hasAgenda: agenda.data?.length !== 0,
    pull: {
      pulling: home.pulling,
      pull: () => {
        home.pull();
        rules.pull();
        agenda.pull();
      },
    },
  };
}

export type Info = ReturnType<typeof useInfo>;
