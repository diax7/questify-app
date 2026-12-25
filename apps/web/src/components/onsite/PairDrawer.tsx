"use client";

import type { Language } from "@questify/shared";
import { DevicePicture } from "#src/components/onsite/DevicePicture.tsx";
import styles from "#src/components/onsite/onsite.module.css";
import { usePairing } from "#src/components/onsite/use-pairing.ts";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { deviceKindKey } from "#src/lib/device.ts";
import { DEVICE_NAME_MAX, takesQuest, type DevicePreview } from "#src/lib/devices.ts";
import { textFor } from "#src/lib/quests.ts";
import { readQuestList } from "#src/lib/room.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { Stack } from "#src/ui/Section.tsx";

type Pairing = ReturnType<typeof usePairing>;

/** No quest is scanned on such a device yet: which switch is missing, and the way to it. */
function NoQuests({
  language,
  kind,
  questsPage,
}: Readonly<{ language: Language; kind: DevicePreview["kind"]; questsPage: string }>) {
  const t = useTranslator(language);
  return (
    <Stack>
      <Notice tone="warning">
        {t(kind === "kiosk" ? "devices.noKioskQuests" : "devices.noQuests")}
      </Notice>
      <ButtonLink href={questsPage}>{t("quests.title")}</ButtonLink>
    </Stack>
  );
}

/** The screen that shows this code, with the quest it gets and the name it is found by. */
function Screen({
  language,
  screen: { kind, client },
  pairing: { typed, quests, wrong, busy, change },
  questsPage,
}: Readonly<{
  language: Language;
  screen: DevicePreview;
  pairing: Pairing;
  questsPage: string;
}>) {
  const t = useTranslator(language);
  const stuck = takesQuest(kind) && quests.length === 0;
  return (
    <DrawerPart
      title={t(deviceKindKey(kind))}
      info={kind === "kiosk" ? infoTip(t, "devices.kioskTip") : undefined}
      arrives
    >
      <figure className={styles.portrait}>
        <DevicePicture kind={kind} />
        <figcaption>
          {t(client === "" ? "devices.clientUnknown" : "devices.client", { client })}
        </figcaption>
      </figure>
      {stuck ? <NoQuests language={language} kind={kind} questsPage={questsPage} /> : null}
      {quests.length === 0 ? null : (
        <Field label={t("devices.quest")} error={wrong.questId}>
          <Select
            value={typed.questId}
            disabled={busy}
            onChange={(picked) => change({ questId: picked.target.value })}
          >
            {typed.questId === "" ? <option value="">{t("liveOps.choose")}</option> : null}
            {quests.map((quest) => (
              <option key={quest.id} value={quest.id}>
                {textFor(quest.title, language)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {stuck ? null : (
        <Field label={t("devices.label")} error={wrong.name}>
          <Input
            dir="auto"
            maxLength={DEVICE_NAME_MAX}
            autoComplete="off"
            placeholder={t("devices.labelHint")}
            value={typed.name}
            disabled={busy}
            onChange={(name) => change({ name: name.target.value })}
          />
        </Field>
      )}
    </DrawerPart>
  );
}

/**
 * Pairs a station, a kiosk or a big screen by the code it shows (T-309, FR-1713): first the code, which tells what kind of
 * screen it is, then what stands on it and what it is called.
 */
export function PairDrawer({
  language,
  api,
  questsPage,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** Where a quest gets the way of scanning a device needs. */
  questsPage: string;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const read = useEventRead(`${api}/quests`, readQuestList, api);
  const categories = read.state.kind === "ready" ? read.state.value.categories : [];
  const pairing = usePairing({ language, api, categories, done });
  const { typed, screen, quests, wrong, busy, unsaved, change, send } = pairing;
  const stuck = screen !== null && takesQuest(screen.kind) && quests.length === 0;
  const submit = async (sheet: HTMLFormElement) => {
    if (!(await send())) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("devices.pair")}
      needs={read}
      action={stuck ? undefined : t(screen === null ? "devices.check" : "devices.confirm")}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={(sheet) => void submit(sheet)}
    >
      <Field label={t("devices.code")} error={wrong.code}>
        <Input
          code
          className={styles.capitals}
          dir="ltr"
          maxLength={12}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={typed.code}
          disabled={busy}
          onChange={(code) => change({ code: code.target.value })}
        />
      </Field>
      {screen === null ? null : (
        <Screen
          key={screen.code}
          language={language}
          screen={screen}
          pairing={pairing}
          questsPage={questsPage}
        />
      )}
    </FormDrawer>
  );
}
