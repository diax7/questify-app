"use client";

import { ACCENTS, ACCENT_KEYS, DEFAULT_THEME, type AccentKey } from "@questify/shared";
import { useId, useState } from "react";
import styles from "#src/components/event/event.module.css";
import { Halves } from "#src/components/event/Halves.tsx";
import { ImageField, useImagesOn } from "#src/components/ImageField.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readEvent } from "#src/lib/events.ts";
import type { Translate } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Swatch } from "#src/ui/Feedback.tsx";
import { Section } from "#src/ui/Section.tsx";

type Look = Readonly<{ accent: AccentKey | null; logo: string | null; banner: string | null }>;

/** Questify's own green, then the few colors that stay readable on a button. */
const COLOURS: readonly (AccentKey | null)[] = [null, ...ACCENT_KEYS];

/** One look at a time: what is picked shows at once, and goes back to what it was when the API refuses it. */
function useLook(info: EventInfo, first: Look) {
  const [look, setLook] = useState(first);
  const { busy, change } = useChange(info.language, eventApi(info));
  const save = async (part: Partial<Look>) => {
    const next = { ...look, ...part };
    setLook(next);
    if ((await change({ method: "PUT", path: "/branding", payload: next })) === null) {
      setLook(look);
    }
  };
  return { look, busy, save: (part: Partial<Look>) => void save(part) };
}

/** The colors, each a pill: the whole pill is its press area. */
function Colours({ t, look, busy, save }: Readonly<{ t: Translate }> & ReturnType<typeof useLook>) {
  const name = useId();
  const title = useId();
  return (
    <Section title={t("design.colour")} titleId={title} look="sub">
      <div role="radiogroup" aria-labelledby={title} className={styles.chips}>
        {COLOURS.map((accent) => (
          <label key={accent ?? "own"} className={styles.chip}>
            <input
              type="radio"
              name={name}
              checked={look.accent === accent}
              disabled={busy}
              onChange={() => save({ accent })}
            />
            <Swatch
              color={accent === null ? DEFAULT_THEME.colors.primaryAction : ACCENTS[accent].hex}
            />
            {t(accent === null ? "branding.accent.default" : ACCENTS[accent].label)}
          </label>
        ))}
      </div>
    </Section>
  );
}

function LookForm({ info, first }: Readonly<{ info: EventInfo; first: Look }>) {
  const { language } = info;
  const t = useTranslator(language);
  const own = useLook(info, first);
  const { look, busy, save } = own;
  const colours = <Colours t={t} {...own} />;
  return useImagesOn() ? (
    <Halves
      first={colours}
      second={
        <Section title={t("design.pictures")} look="sub">
          <div className={styles.pictures}>
            <ImageField
              language={language}
              purpose="logo"
              label={t("image.logo")}
              value={look.logo}
              disabled={busy}
              onChange={(logo) => save({ logo })}
            />
            <ImageField
              language={language}
              purpose="banner"
              label={t("design.cover")}
              value={look.banner}
              disabled={busy}
              onChange={(banner) => save({ banner })}
            />
          </div>
        </Section>
      }
    />
  ) : (
    colours
  );
}

/**
 * The color, logo and cover of the surrounding event (FR-1023), each saved as it is chosen: the look as a step of an
 * event's making and of the guided setup. Everything else about it is on the Design pages.
 */
export function LookOf({ info }: Readonly<{ info: EventInfo }>) {
  const read = useConsoleRead(eventApi(info), readEvent);
  const look = read.state.kind === "ready" ? read.state.value.branding : undefined;
  return (
    <Awaited language={info.language} read={read} shape="form">
      <LookForm
        info={info}
        first={{
          accent: look?.accent ?? null,
          logo: look?.logo ?? null,
          banner: look?.banner ?? null,
        }}
      />
    </Awaited>
  );
}
