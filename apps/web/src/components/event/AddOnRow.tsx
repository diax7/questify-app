"use client";

import { formatEventTime, type EventLayerRow, type MessageKey } from "@questify/shared";
import { FeaturePlace } from "#src/components/event/FeaturePlace.tsx";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { addonName } from "#src/lib/activation.ts";
import { askButtonOf, askState, type AskState } from "#src/lib/event-layers.ts";
import type { Translate } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

type Known = Readonly<{ icon: IconName; page: string; says: MessageKey; about: MessageKey }>;

/** What each add-on is, and once Questify has opened it, its page and what stands there. One added later gets its line here. */
const KNOWN: Readonly<Partial<Record<string, Known>>> = {
  bigScreen: {
    icon: "screen",
    page: "big-screen",
    says: "bigScreen.scenes",
    about: "wizard.addon.bigScreen",
  },
};

type Props = Readonly<{
  info: EventInfo;
  row: EventLayerRow;
  /** The guided setup's own words, which an admin may have changed (FR-1757). */
  words?: Translate;
}>;

/** The owner's press that asks Questify for it: once, and again when Questify said no a day ago. */
function Ask({ info, row, state }: Props & Readonly<{ state: AskState }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { busy, change } = useChange(language, eventApi(info));
  const button = askButtonOf(state);
  if (button === null) {
    return null;
  }
  const action = t(
    button === "askAgain" ? "wizard.addon.askAgain" : "studio.empty.notIncluded.action",
  );
  return (
    <Button
      size="sm"
      disabled={busy}
      aria-busy={busy}
      aria-label={t("liveOps.rowAction", { action, name: addonName(row.key, t) })}
      onClick={() =>
        void change(
          { method: "POST", path: "/feature-requests", payload: { feature: row.key } },
          t("studio.asked"),
        )
      }
    >
      {action}
    </Button>
  );
}

/** When the owner may ask again, after a request that was not approved; null in every other state. */
function askAgainDay(state: AskState, info: EventInfo): string | null {
  const at = state.kind === "declined" ? state.askAgainAt : null;
  return at === null
    ? null
    : formatEventTime(new Date(at), info.facts?.timezone ?? "Asia/Riyadh", info.language);
}

/** One Questify has not opened for this event: what became of the request for it, and when to ask again. */
function Locked({ info, row, words }: Props) {
  const { language, owner } = info;
  const t = useTranslator(language);
  const readOnly = useReadOnly();
  const asks = owner && !readOnly;
  const known = KNOWN[row.key];
  const state = askState(row.request, Date.now());
  const day = askAgainDay(state, info);
  return (
    <ListRow
      language={language}
      icon={known?.icon ?? "lock"}
      title={addonName(row.key, t)}
      state={known === undefined ? undefined : infoTip(words ?? t, known.about)}
      facts={[
        <Standing key="standing" kind={state.kind} t={t} />,
        day !== null && t("wizard.addon.askAgainAt", { date: day }),
      ]}
      action={asks ? <Ask info={info} row={row} state={state} /> : undefined}
      menu={[{ label: t("contact.title"), icon: "mail", href: `/${language}/contact` }]}
    />
  );
}

/** Where the request stands: not asked for yet, with Questify, or not approved. */
function Standing({ kind, t }: Readonly<{ kind: AskState["kind"]; t: Translate }>) {
  switch (kind) {
    case "requested":
      return <Badge tone="info">{t("studio.state.waitingQuestify")}</Badge>;
    case "declined":
      return <Badge tone="warning">{t("wizard.addon.declined")}</Badge>;
    default:
      return <Badge>{t("studio.empty.notIncluded")}</Badge>;
  }
}

/** One that Questify has opened: it is on, and its row names what it holds, like a feature with a switch. */
function Open({ info, row }: Props) {
  const { language } = info;
  const t = useTranslator(language);
  const known = KNOWN[row.key];
  return (
    <ListRow
      tight
      language={language}
      icon={known?.icon ?? "check"}
      title={addonName(row.key, t)}
      facts={[
        known !== undefined && (
          <FeaturePlace href={`${eventPages(info)}/${known.page}`}>{t(known.says)}</FeaturePlace>
        ),
      ]}
      action={<Badge tone="success">{t("studio.state.on")}</Badge>}
    />
  );
}

/** An add-on of the event (FR-1755, FR-1827): open, its row names the way to its page; else the owner asks Questify. */
export function AddOnRow(props: Props) {
  return props.row.state === "locked" ? <Locked {...props} /> : <Open {...props} />;
}
