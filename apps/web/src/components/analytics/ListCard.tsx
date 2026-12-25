"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import styles from "#src/components/analytics/analytics.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Section } from "#src/ui/Section.tsx";

/** A card with the first rows of a list. When there are more, its button opens all of them beside the page. */
export function ListCard({
  language,
  title,
  info,
  all = null,
  children,
}: Readonly<{
  language: Language;
  title: string;
  info?: ReactNode;
  /** The whole list; null while the card already shows it. */
  all?: ReactNode;
  children: ReactNode;
}>) {
  const t = useTranslator(language);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Section level={3} title={title} info={info}>
        {children}
        {all === null ? null : (
          <div className={styles.more}>
            <Button
              size="sm"
              aria-label={t("analytics.viewMoreOf", { title })}
              onClick={() => setOpen(true)}
            >
              {t("analytics.viewMore")}
            </Button>
          </div>
        )}
      </Section>
      {open && all !== null ? (
        <Drawer language={language} title={title} close={() => setOpen(false)}>
          {all}
        </Drawer>
      ) : null}
    </>
  );
}
