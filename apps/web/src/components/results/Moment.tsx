"use client";

import type { Language } from "@questify/shared";
import { Podium } from "#src/components/overview/Podium.tsx";
import styles from "#src/components/results/results.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Place } from "#src/lib/prizes.ts";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Guide } from "#src/ui/Guide.tsx";

/** The moment after the reveal, for the team that made the evening: the winners, one after another. */
export function Moment({
  language,
  places,
  close,
}: Readonly<{ language: Language; places: readonly Place[]; close: () => void }>) {
  const t = useTranslator(language);
  return (
    <Dialog
      role="dialog"
      title={t("finale.celebrate.title")}
      cancel={close}
      actions={
        <Button variant="primary" onClick={close}>
          {t("finale.celebrate.close")}
        </Button>
      }
    >
      <div className={styles.moment}>
        <Guide pose="crown" side={132} />
        <Podium language={language} places={places.slice(0, 3)} />
      </div>
    </Dialog>
  );
}
