"use client";

import type { TeamSponsor } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/maps/maps.module.css";
import { PinSign } from "#src/components/maps/PinSign.tsx";
import { signOf } from "#src/lib/map-signs.ts";
import { SERVICES, type Unplaced } from "#src/lib/map-unplaced.ts";
import { pinName, type Naming } from "#src/lib/pin-form.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuPanel, useMenu, type MenuItem } from "#src/ui/Menu.tsx";

/** The sign before a line, in a place as wide as before every other. */
const listed = (sign: ReactNode) => <span className={styles.listed}>{sign}</span>;

/**
 * One more pin: a place nobody has named yet, what the event has and its maps do not show, or a service. What is chosen
 * is in the hand at once, over the map.
 */
export function AddPin({
  naming,
  sponsors,
  things,
  take,
  start,
}: Readonly<{
  naming: Naming;
  sponsors: readonly TeamSponsor[];
  things: readonly Unplaced[];
  take: (thing: Unplaced) => void;
  /** Starts a pin for a new place. */
  start: () => void;
}>) {
  const { language, t } = naming;
  const { menu, trigger } = useMenu();
  const line = (thing: Unplaced): MenuItem => ({
    id: thing.key,
    label: pinName(thing.pin, naming),
    sign: listed(<PinSign language={language} sign={signOf(thing.pin, sponsors)} />),
    select: () => take(thing),
  });
  const name = t("maps.pin.add");
  return (
    <span className={styles.adding}>
      <Button changes data-add="" {...trigger}>
        <Icon name="plus" />
        {name}
      </Button>
      <MenuPanel
        menu={menu}
        name={name}
        title={name}
        side="start"
        sections={[
          {
            items: [
              { label: t("program.map.new"), sign: listed(<Icon name="plus" />), select: start },
            ],
          },
          { label: t("program.map.unplaced"), items: things.map(line) },
          { label: t("program.map.services"), items: SERVICES.map(line) },
        ]}
      />
    </span>
  );
}
