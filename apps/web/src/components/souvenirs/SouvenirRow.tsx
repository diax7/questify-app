"use client";

import { formatNumber, type Language, type SouvenirRule } from "@questify/shared";
import { ItemPicture } from "#src/components/console/PlayerView.tsx";
import { PresentedBy } from "#src/components/rewards/PresentedBy.tsx";
import styles from "#src/components/souvenirs/souvenirs.module.css";
import { useAudience, type Stage } from "#src/components/souvenirs/use-audience.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useNarrow } from "#src/lib/use-wide.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

type Shown = Readonly<{ language: Language; rule: SouvenirRule }>;

const TONES = { draft: "neutral", active: "success", stopped: "neutral" } as const;

/** Where it stands, in one word: one for places of the ranking goes out once the results are there. */
function State({ language, rule }: Shown) {
  const t = useTranslator(language);
  return rule.waitingForResults ? (
    <Badge tone="warning">{t("office.waitsResults")}</Badge>
  ) : (
    <Badge tone={TONES[rule.status]}>{t(`souvenir.${rule.status}`)}</Badge>
  );
}

/** How many have it, or a dash while nobody can have it yet. */
function Received({ language, rule }: Shown) {
  const t = useTranslator(language);
  const words = t("office.receivedBy", { count: formatNumber(rule.granted, language) });
  return rule.status === "draft" || rule.waitingForResults ? (
    <>
      <span aria-hidden="true">–</span>
      <ScreenReaderOnly>{words}</ScreenReaderOnly>
    </>
  ) : (
    words
  );
}

/** A souvenir of the event: how it looks on a player, who gets it and how many have it. A draft has its next step. */
export function SouvenirRow({
  language,
  rule,
  stages,
  href,
  activate,
  menu,
}: Shown &
  Readonly<{
    stages: readonly Stage[];
    /** Its form, while it is a draft. */
    href: string | undefined;
    activate: (() => void) | undefined;
    menu: MenuItems;
  }>) {
  const t = useTranslator(language);
  const { who, needs } = useAudience(language, stages);
  const narrow = useNarrow();
  const { item } = rule;
  const name = item.name[language];
  const label = t("souvenir.activate");
  const received = <Received key="received" language={language} rule={rule} />;
  return (
    <ListRow
      language={language}
      picture={
        <span className={styles.worn} data-photo="">
          <ItemPicture {...item} size={56} words={name} plain />
        </span>
      }
      title={name}
      href={href}
      state={
        <>
          <State language={language} rule={rule} />
          <PresentedBy language={language} kind="souvenir" targetId={rule.id} />
        </>
      }
      facts={[who(rule), needs(rule), narrow && rule.granted > 0 ? received : null]}
      figure={narrow ? undefined : received}
      action={
        activate === undefined ? undefined : (
          <Button
            changes
            size="sm"
            aria-label={t("liveOps.rowAction", { action: label, name })}
            onClick={activate}
          >
            {label}
          </Button>
        )
      }
      menu={menu}
    />
  );
}
