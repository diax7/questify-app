"use client";

import { useDesignFrame } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { PhoneSource } from "#src/lib/phone-team.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import surface from "#src/ui/surface.module.css";

/** Whether the event has a feature on now. One this organizer cannot see is off for the players too. */
export const featureOnIn =
  ({ layers }: PhoneSource) =>
  (key: string): boolean =>
    layers.features.some((feature) => feature.key === key && feature.state === "on");

/** "Off", beside something no player sees because its feature is off; it leads an owner to where that is changed. */
export function OffChip({ off }: Readonly<{ off: boolean }>) {
  const frame = useDesignFrame();
  const owner = useEventInfo()?.owner === true;
  const word = useTranslator(frame.language)("studio.state.off");
  if (!off) {
    return null;
  }
  return owner ? (
    <AppLink className={surface.badgeLink} href={`${eventPages(frame)}/features`}>
      <Badge>{word}</Badge>
    </AppLink>
  ) : (
    <Badge>{word}</Badge>
  );
}

/** Where others have a switch: nobody changes this one here. `says` is why. */
export function Lock({ says }: Readonly<{ says: string }>) {
  return (
    <span className={styles.lock} role="img" aria-label={says} title={says}>
      <Icon name="lock" />
    </span>
  );
}

/** The same for what comes and goes with its feature: an owner's way to that switch, and a lock for everybody else. */
export function FeatureSwitch() {
  const frame = useDesignFrame();
  const owner = useEventInfo()?.owner === true;
  const t = useTranslator(frame.language);
  return owner ? (
    <AppLink className={styles.way} href={`${eventPages(frame)}/features`}>
      {t("studio.menu.features")}
    </AppLink>
  ) : (
    <Lock says={t("studio.state.ownerOnly")} />
  );
}
