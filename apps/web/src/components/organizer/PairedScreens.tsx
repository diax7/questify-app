"use client";

import type { Language } from "@questify/shared";
import { DevicePicture } from "#src/components/onsite/DevicePicture.tsx";
import { LastSeen, Standing } from "#src/components/onsite/DeviceRow.tsx";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { devicePagePath } from "#src/lib/device.ts";
import type { DeviceLine } from "#src/lib/devices.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { Section } from "#src/ui/Section.tsx";

type Props = Readonly<{
  language: Language;
  /** The event's devices as they were read (`pairedScreensOf`), or on their way. */
  read: Needed;
  screens: readonly DeviceLine[];
  /** The address of the event's Devices page. */
  devices: string;
}>;

/** One screen: its name, and when it was last heard from. It opens on the Devices page, where it can be unpaired. */
function Screen({
  language,
  line,
  devices,
}: Pick<Props, "language" | "devices"> & Readonly<{ line: DeviceLine }>) {
  return (
    <ListRow
      language={language}
      picture={<DevicePicture kind="screen" />}
      title={line.label}
      href={`${devices}?edit=${line.id}`}
      state={
        <>
          <Standing language={language} line={line} />
          <LastSeen language={language} line={line} />
        </>
      }
      tight
    />
  );
}

/** No screen shows the scenes yet: the way to pair one. */
function NoScreen({ language, devices }: Pick<Props, "language" | "devices">) {
  const t = useTranslator(language);
  return (
    <ListRow
      language={language}
      picture={<DevicePicture kind="screen" />}
      title={t("readiness.line.bigScreen.unpaired")}
      action={
        <ButtonLink changes size="sm" href={`${devices}?new=1`}>
          {t("devices.pair")}
        </ButtonLink>
      }
    />
  );
}

/**
 * Which screens show the scenes below (FR-1612): the paired ones by name, each with its last contact, and the page a
 * further one opens. What a screen shows at this moment is not said: it does not report it. Once the event is over
 * nothing can be paired any more, so without a screen there is nothing to say.
 */
export function PairedScreens({ language, read, screens, devices }: Props) {
  const t = useTranslator(language);
  const over = useStage().stage === "over";
  const none = read.state.kind === "ready" && screens.length === 0;
  return over && none ? null : (
    <Section
      title={t("venue.screens")}
      actions={
        over ? undefined : (
          <ButtonLink
            size="sm"
            href={devicePagePath("screen", language)}
            target="_blank"
            rel="noopener"
          >
            {t("venue.openScreen")}
          </ButtonLink>
        )
      }
    >
      <Awaited language={language} read={read}>
        <List flat>
          {none ? (
            <NoScreen language={language} devices={devices} />
          ) : (
            screens.map((line) => (
              <Screen key={line.id} language={language} line={line} devices={devices} />
            ))
          )}
        </List>
      </Awaited>
    </Section>
  );
}
