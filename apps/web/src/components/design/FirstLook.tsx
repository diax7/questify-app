"use client";

import type { ReactNode } from "react";
import { DesignBench } from "#src/components/design/DesignBench.tsx";
import {
  DesignCenter,
  useDesignFrame,
  useDesignWhenRead,
} from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { PreviewButton } from "#src/components/design/DesignPage.tsx";
import { LookFixed } from "#src/components/design/FixedPanels.tsx";
import { FirstChoices } from "#src/components/design/LookPanel.tsx";
import type { EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Form } from "#src/ui/Field.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** The first look of a new event: a style, the colour, its pictures. The rest of it waits on the Design pages. */
export function FirstLook() {
  const { language, read, retry } = useDesignFrame();
  const design = useDesignWhenRead();
  const t = useTranslator(language);
  if (read === "failed") return <Failed language={language} retry={retry} />;
  if (design === null) return <Skeleton label={t("common.loading")} shape="form" />;
  return (
    <Form onSubmit={(event) => event.preventDefault()}>
      {design.closed ? <LookFixed /> : <FirstChoices />}
    </Form>
  );
}

/** The step's way on, and beside it the way to the live phone where that is not beside the page. */
export function WayOn({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className={styles.wayOn}>
      <PreviewButton />
      {children}
    </div>
  );
}

/** A step in the making of an event with the live phone beside it. `FirstLook` in it saves every choice as it is made. */
export function BesideThePhone({
  info: { language, organizerId, eventId },
  children,
}: Readonly<{ info: EventInfo; children: ReactNode }>) {
  return (
    <DesignCenter atOnce language={language} organizerId={organizerId} eventId={eventId}>
      <DesignBench>{children}</DesignBench>
    </DesignCenter>
  );
}
