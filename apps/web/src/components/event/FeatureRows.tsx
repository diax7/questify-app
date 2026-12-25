"use client";

import { formatNumber, type EventLayers, type Language } from "@questify/shared";
import { createContext, useContext, type ReactNode } from "react";
import { countHeldPrizes } from "#src/lib/held-prizes.ts";
import { FeaturePlace } from "#src/components/event/FeaturePlace.tsx";
import { useOnOff } from "#src/components/event/use-on-off.ts";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";
import {
  featureOf,
  offQuestion,
  placeOf,
  switchOf,
  type FeatureName,
} from "#src/lib/event-features.ts";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Switch } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

const Asking = createContext<((question: Confirmation) => void) | null>(null);

/** Asks before one of these switches is turned off. The rows of its lists stand inside it, the question outside them. */
export function SwitchBoard({
  language,
  children,
}: Readonly<{ language: Language; children: ReactNode }>) {
  const { ask, dialog } = useConfirmation(language);
  return (
    <Asking.Provider value={ask}>
      {children}
      {dialog}
    </Asking.Provider>
  );
}

/** What a switch of this event needs around it. */
export function useBoard(info: EventInfo) {
  const ask = useContext(Asking);
  if (ask === null) {
    throw new Error("A switch needs a SwitchBoard around its list");
  }
  return { language: info.language, api: eventApi(info), ask };
}

/** While players are in, or when that could not be read, turning something off takes it from them. */
export const isLive = ({ facts }: EventInfo): boolean =>
  facts === null || facts.statusNow === "live";

/** Whether something is on: the owner has the switch; an editor, and who can only look, reads how it stands. */
export function OnOff({
  language,
  label,
  owner,
  on,
  busy,
  flip,
}: Readonly<{
  language: Language;
  /** What the switch does, for a screen reader: beside it stands only the name. */
  label: string;
  owner: boolean;
  on: boolean;
  busy: boolean;
  flip: (next: boolean) => void;
}>) {
  const t = useTranslator(language);
  const readOnly = useReadOnly();
  return owner && !readOnly ? (
    <Switch
      label={<ScreenReaderOnly>{label}</ScreenReaderOnly>}
      checked={on}
      disabled={busy}
      aria-busy={busy}
      onChange={(pressed) => flip(pressed.currentTarget.checked)}
    />
  ) : (
    <Badge tone={on ? "success" : "neutral"}>
      {t(on ? "studio.state.on" : "studio.state.off")}
    </Badge>
  );
}

/** How many prizes still wait at the desk once the shop is off, in words; null when none do. */
async function stillHeld(
  { language, organizerId, eventId }: EventInfo,
  t: ReturnType<typeof useTranslator>,
): Promise<string | null> {
  const held = await countHeldPrizes(organizerId, eventId);
  if (held === null) {
    return t("events.shop.heldFailed");
  }
  return held === 0 ? null : t("events.shop.heldAfterOff", { count: formatNumber(held, language) });
}

function FeatureRow({
  info,
  name,
  now,
  doors,
}: Readonly<{ info: EventInfo; name: FeatureName; now: boolean; doors: readonly string[] }>) {
  const { language, owner } = info;
  const t = useTranslator(language);
  const { path, title, label, icon, rule } = featureOf(name);
  const asks = offQuestion(name, isLive(info));
  const { on, busy, flip } = useOnOff(useBoard(info), {
    path: `/${path}`,
    now,
    payload: (enabled) => ({ enabled }),
    question:
      asks === null
        ? null
        : {
            title: t("events.switchOff.title", { feature: t(title) }),
            body: asks.map((key) => t(key)).join(" "),
            confirmLabel: t("events.switchOff.confirm"),
          },
    saysOff: name === "shop" ? () => stillHeld(info, t) : undefined,
  });
  const place = placeOf(name, on);
  return (
    <ListRow
      tight
      language={language}
      icon={icon}
      title={t(title)}
      state={rule === undefined ? undefined : infoTip(t, rule)}
      facts={[
        place !== undefined && !doors.includes(place.path) && (
          <FeaturePlace href={`${eventPages(info)}${place.path}`}>{t(place.says)}</FeaturePlace>
        ),
      ]}
      action={
        <OnOff language={language} label={t(label)} owner={owner} on={on} busy={busy} flip={flip} />
      }
    />
  );
}

/**
 * The switches of these features, as rows of the list around them; one the organizer cannot have is left out. `doors` are
 * the pages that list leads to by rows of their own, so no feature names them once more.
 */
export const featureRows = (
  info: EventInfo,
  layers: EventLayers,
  names: readonly FeatureName[],
  doors: readonly string[] = [],
): readonly ReactNode[] =>
  names.flatMap((name) => {
    const now = switchOf(layers, name);
    return now === undefined
      ? []
      : [<FeatureRow key={name} info={info} name={name} now={now} doors={doors} />];
  });
