"use client";

import { GuestsDrawer } from "#src/components/joining/GuestsDrawer.tsx";
import { LimitDrawer } from "#src/components/joining/LimitDrawer.tsx";
import { QuestionDrawer } from "#src/components/joining/QuestionDrawer.tsx";
import {
  DomainsDrawer,
  NamesDrawer,
  WelcomeDrawer,
  type JoinForm,
} from "#src/components/joining/RuleDrawers.tsx";
import type { JoinDrawer } from "#src/components/joining/use-joining.ts";
import type { QuestionActions } from "#src/components/joining/use-question-actions.tsx";
import type { AudienceView } from "#src/lib/audience.ts";

/** The settings that have a form of their own, by their name in the address. */
const SETTINGS = {
  domains: DomainsDrawer,
  welcome: WelcomeDrawer,
  names: NamesDrawer,
  guests: GuestsDrawer,
} as const;

const keyOf = (one: Readonly<{ id: string }> | null): string => one?.id ?? "new";

/** A question's own drawer: one that is changed, or a new one. */
function Question({
  drawer: { question, asks },
  actions,
  ...form
}: JoinForm & Readonly<{ drawer: JoinDrawer; actions: QuestionActions }>) {
  return question === null && !asks ? null : (
    <QuestionDrawer
      key={keyOf(question)}
      {...form}
      question={question}
      menu={question === null ? [] : actions.menuOf(question)}
    />
  );
}

/** The one drawer the address names, over the page of joining and over its step in the guided setup. */
export function JoinDrawers({
  drawer,
  view,
  actions,
  ...form
}: JoinForm &
  Readonly<{
    drawer: JoinDrawer;
    /** Who sees what; left out where it is not shown. */
    view: AudienceView | undefined;
    actions: QuestionActions;
  }>) {
  const { drawers, entry, named } = drawer;
  if (named !== null && named !== "limit") {
    const Setting = SETTINGS[named];
    return <Setting {...form} />;
  }
  if (view !== undefined && (named === "limit" || entry !== null)) {
    return (
      <LimitDrawer
        key={keyOf(entry)}
        {...form}
        view={view}
        entry={entry}
        addQuestion={drawers.add}
        addGuests={() => drawers.edit("guests")}
      />
    );
  }
  return <Question {...form} drawer={drawer} actions={actions} />;
}
