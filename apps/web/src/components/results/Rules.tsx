"use client";

import type { Language } from "@questify/shared";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useSteps } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { named, type PrizeSettings } from "#src/lib/prizes.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** The most characters of the organizer's own rules in one language. */
const LIMIT = 10_000;

/** The official rules (FR-1707, ADR-165): the organizer's own words, and the page that shows them with the fixed part. */
export function Rules({
  language,
  rules,
  href,
  page,
}: Readonly<{
  language: Language;
  rules: PrizeSettings["rules"];
  /** The drawer they are written in; left out once nothing can change any more. */
  href: string | undefined;
  /** The page everybody can read, once there is something on it. */
  page: string | null;
}>) {
  const t = useTranslator(language);
  const text = named(rules, language);
  return (
    <PagePart
      title={t("prizes.rules")}
      aside={
        page === null ? undefined : (
          <ButtonLink size="sm" href={page} target="_blank">
            {t("prizes.rulesPage")}
          </ButtonLink>
        )
      }
    >
      <List label={t("prizes.rules")}>
        <ListRow
          language={language}
          icon="file"
          title={t("office.ownRules")}
          href={href}
          facts={text === "" ? [t("office.notSet")] : []}
          quote={text}
        />
      </List>
    </PagePart>
  );
}

/** The organizer's own rules, in both languages. The fixed part stands on the page by itself. */
export function RulesDrawer({
  language,
  api,
  rules,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  rules: PrizeSettings["rules"];
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const { typed, dirty, set } = useTyped<{ ar: string; en: string }, never>(
    () => ({ ar: rules.ar ?? "", en: rules.en ?? "" }),
    () => [],
  );
  const { busy, taken, save } = useSteps(language, api, done);
  return (
    <FormDrawer
      language={language}
      title={t("office.ownRules")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={dirty && !taken}
      close={close}
      send={() =>
        void save(async (send) => {
          const payload = { rules: typed };
          const kept = await send({ method: "PUT", path: "/rank-prizes", payload });
          return kept === null ? null : t("studio.toast.saved");
        })
      }
    >
      <TwoLanguages
        language={language}
        labels={{ ar: t("prizes.rulesAr"), en: t("prizes.rulesEn") }}
        info={infoTip(t, "prizes.rulesHint")}
        texts={typed}
        limit={LIMIT}
        rows={14}
        disabled={busy}
        change={(lang, text) => set({ [lang]: text })}
      />
    </FormDrawer>
  );
}
