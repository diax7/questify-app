"use client";

import type { Language, MessageKey } from "@questify/shared";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { FeatureSwitches } from "#src/components/console/FeatureSwitches.tsx";
import { Notices } from "#src/components/console/Notices.tsx";
import { TuningNumbers } from "#src/components/console/TuningNumbers.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { NOTICES_API, readNotices } from "#src/lib/console-notices.ts";
import {
  SWITCHES_API,
  SWITCH_TABS,
  readSwitches,
  type SwitchTab,
} from "#src/lib/console-switches.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Speaks = Readonly<{ language: Language }>;

const TAB_NAMES = {
  features: "console.switches.tab.features",
  numbers: "console.switches.tab.numbers",
  notices: "hq.settings.maintenance",
} as const satisfies Record<SwitchTab, MessageKey>;

/** The features and the numbers come in one answer. */
function Settings({ language, numbers }: Speaks & Readonly<{ numbers: boolean }>) {
  const read = useConsoleRead(SWITCHES_API, readSwitches);
  const { reload } = read;
  return (
    <Answer language={language} read={read}>
      {({ features, tuning }) => (
        <div className={`${styles.narrow} ${styles.lit}`}>
          <Stack>
            {numbers ? (
              <TuningNumbers language={language} rows={tuning} reload={reload} />
            ) : (
              <FeatureSwitches language={language} rows={features} reload={reload} />
            )}
          </Stack>
        </div>
      )}
    </Answer>
  );
}

function Pauses({ language }: Speaks) {
  const read = useConsoleRead(NOTICES_API, readNotices);
  return (
    <Answer language={language} read={read}>
      {(notices) => <Notices language={language} notices={notices} reload={read.reload} />}
    </Answer>
  );
}

/**
 * What holds for every event at once (T-703, T-703b): the features, the numbers the app and the server read, and the
 * pauses and the banner.
 */
export function SettingsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const [tab, show] = useTab(SWITCH_TABS);
  const title = t("console.switches.title");
  return (
    <Stack>
      <PageHeader title={title} />
      <Tabs
        label={title}
        items={SWITCH_TABS.map((key) => ({
          key,
          label: t(TAB_NAMES[key]),
          current: tab === key,
          select: () => show(key),
        }))}
      />
      {tab === "notices" ? (
        <Pauses language={language} />
      ) : (
        <Settings language={language} numbers={tab === "numbers"} />
      )}
    </Stack>
  );
}
