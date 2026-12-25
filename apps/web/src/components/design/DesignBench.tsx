"use client";

import type { ReactNode } from "react";
import { useDesignFrame } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useRoomForPhone } from "#src/lib/use-wide.ts";
import { PhoneSheet } from "#src/ui/Drawer.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";

/**
 * The live phone: beside the page where there is room, and over it, when asked for, where there is none. Beside a Design page
 * it speaks the language that page is switched to; the last step of a new event (`atOnce`) has no such switch.
 */
function Phone() {
  const { language, read, atOnce, phone, sheet, showSheet } = useDesignFrame();
  const t = useTranslator(language);
  const room = useRoomForPhone();
  if (read === "failed") {
    return null;
  }
  if (room) {
    return (
      <div className={styles.beside}>
        <PhoneFrame language={language} phone={phone} languageKeys={atOnce} />
      </div>
    );
  }
  return sheet ? (
    <PhoneSheet language={language} title={t("design.phone.title")} close={() => showSheet(false)}>
      <PhoneFrame language={language} phone={phone} />
    </PhoneSheet>
  ) : null;
}

/** The Design pages' one table: the page, the phone beside it, and what a screen reader is told of a move. */
export function DesignBench({ children }: Readonly<{ children: ReactNode }>) {
  const { told } = useDesignFrame();
  return (
    <div className={styles.bench}>
      <div className={styles.work}>{children}</div>
      <Phone />
      <ScreenReaderOnly>
        <span role="status">{told}</span>
      </ScreenReaderOnly>
    </div>
  );
}
