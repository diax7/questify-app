"use client";

import { MAP_PIN_KINDS, type PreviewTeam, type TeamMap, type TeamMapPin } from "@questify/shared";
import { useCallback, useMemo, useState } from "react";
import { MapPhone } from "#src/components/maps/MapPhone.tsx";
import { PinFields } from "#src/components/maps/PinFields.tsx";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import { usePinForm } from "#src/components/maps/use-pin-form.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Spot } from "#src/lib/map-board.ts";
import { withPin, type PinKindNames } from "#src/lib/map-preview.ts";
import { pinName, pinTyped } from "#src/lib/pin-form.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What a pin without a name is called on the phone: what it is, in the event's own words. */
function useKindNames(): PinKindNames {
  const ar = useTranslator("ar");
  const en = useTranslator("en");
  return useMemo(
    () =>
      Object.fromEntries(
        MAP_PIN_KINDS.map((kind) => {
          const key = `maps.pin.kind.${kind}` as const;
          return [kind, { ar: ar(key), en: en(key) }];
        }),
      ) as PinKindNames,
    [ar, en],
  );
}

/** One pin, new or saved (OD-36): what it is, what it is called and where it stands, beside the player's own map. */
export function PinDrawer({
  here,
  map,
  pin,
  at,
  menu,
  close,
  done,
  ...place
}: Place &
  Readonly<{
    here: EventMaps;
    map: TeamMap;
    /** Null for a new one. */
    pin: TeamMapPin | null;
    /** Where a new one starts. */
    at: Spot;
    menu: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>) {
  const { language } = place;
  const { api, maps, naming } = here;
  const { t } = naming;
  const live = useStage().stage === "live";
  const form = usePinForm(language, map, pin, at);
  const { typed } = form;
  const { busy, taken, save } = useSteps(language, api, done, form.refuse);
  // The phone knows a new pin by an id of its own until the server gives it one.
  const [id] = useState(() => pin?.id ?? crypto.randomUUID());
  const kinds = useKindNames();
  const laid = useCallback(
    (event: PreviewTeam) => withPin(event, { maps, mapId: map.id, id }, typed, kinds),
    [maps, map.id, id, typed, kinds],
  );
  const phone = usePhoneBeside(
    language,
    <MapPhone {...place} mapId={map.id} pinId={id} laid={laid} />,
  );
  const steps = async (step: SendStep) =>
    (await form.send(step)) ? t("studio.toast.saved") : null;
  const send = async (sheet: HTMLFormElement) => {
    form.checked.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const add = t("maps.pin.add");
  return (
    <FormDrawer
      language={language}
      title={pin === null ? add : pinName(pinTyped(pin), naming)}
      menu={menu}
      action={live ? t("studio.save.forPlayers") : pin === null ? add : t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <PinFields here={here} map={map} pin={pin} form={form} busy={busy} />
      {phone.sheet}
    </FormDrawer>
  );
}
