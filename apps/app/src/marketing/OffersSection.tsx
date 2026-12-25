import {
  MARKETING_CHANNELS,
  type Marketing,
  type MarketingChannel,
  type MessageKey,
} from "@questify/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { RowSwitch } from "#src/components/SwitchRow.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { fetchMarketing, saveMarketing } from "#src/marketing/marketing-api.ts";
import { CHANNEL_TEXT, consentNotice, switchBody, ticksOf } from "#src/marketing/marketing-flow.ts";
import { useRead } from "#src/questify/use-read.ts";

/** The saved state after the player's own switches, the save in flight and its notice (one save at a time). */
function useChannelSave(fresh: Marketing | null) {
  const [saved, setSaved] = useState<Marketing | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  // A fresher read (the screen gained focus again) replaces what an earlier save here left.
  useEffect(() => setSaved(null), [fresh]);
  const change = async (channel: MarketingChannel, on: boolean) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const outcome = await saveMarketing(api.session, switchBody(channel, on));
    if (outcome.kind === "saved") setSaved(outcome.marketing);
    if (outcome.kind === "signed_out") router.replace("/home");
    setNotice(consentNotice(outcome));
    setBusy(false);
  };
  return { current: saved ?? fresh, busy, notice, change };
}

/** The three switches, and why they may be stuck off. */
function Switches({
  current,
  busy,
  change,
}: Readonly<{
  current: Marketing;
  busy: boolean;
  change: (channel: MarketingChannel, on: boolean) => Promise<void>;
}>) {
  const { t } = useI18n();
  const ticks = ticksOf(current);
  return (
    <>
      {current.canOptIn ? null : <AppText>{t("marketing.ageLimited")}</AppText>}
      <Rows>
        {MARKETING_CHANNELS.map((channel) => (
          <Row
            key={channel}
            title={t(CHANNEL_TEXT[channel].title)}
            info={t(CHANNEL_TEXT[channel].about)}
            end={
              <RowSwitch
                label={t(CHANNEL_TEXT[channel].title)}
                on={ticks[channel]}
                disabled={busy || (!current.canOptIn && !ticks[channel])}
                onChange={(on) => void change(channel, on)}
              />
            }
          />
        ))}
      </Rows>
    </>
  );
}

/** What came of the last switch: "Saved." in passing, anything else as what went wrong. */
function Notice({ notice }: Readonly<{ notice: MessageKey | null }>) {
  const { t } = useI18n();
  if (notice === null) return null;
  return notice === "marketing.saved" ? (
    <AppText muted accessibilityRole="alert">
      {t(notice)}
    </AppText>
  ) : (
    <Alarm text={t(notice)} />
  );
}

/**
 * The promotional channels (FR-736, FR-1114): the three channels, each saved the moment its switch moves, so turning
 * one off is as easy as turning it on. One save runs at a time; a failed save leaves the switch where the server last
 * had it. It is the second half of Settings → Offers and notifications (the first is `NotificationSettingsScreen`).
 */
export function OffersSection() {
  const { t } = useI18n();
  const read = useRead(() => fetchMarketing(api.session), []);
  const { current, busy, notice, change } = useChannelSave(read.data);
  return (
    <Section title={t("marketing.title")}>
      <Loaded read={{ ...read, data: current }} rows={MARKETING_CHANNELS.length} size="section">
        {(marketing) => <Switches current={marketing} busy={busy} change={change} />}
      </Loaded>
      <Notice notice={notice} />
    </Section>
  );
}
