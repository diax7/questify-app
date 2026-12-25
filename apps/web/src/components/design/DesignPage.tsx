"use client";

import type { MessageKey } from "@questify/shared";
import { useEffect, type MouseEvent, type ReactNode } from "react";
import {
  useDesign,
  useDesignFrame,
  useDesignWhenRead,
} from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import { LanguageKeys } from "#src/components/phone/LanguageKeys.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { tabOf } from "#src/lib/design-draft.ts";
import { Button } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Form } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { PageTabsScope, SisterPages } from "#src/ui/PageState.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

export type DesignTab = "design" | "layout" | "texts";

const TITLES: Readonly<Record<DesignTab, MessageKey>> = {
  design: "design.title",
  layout: "design.layout",
  texts: "design.words",
};

/** Whether the focus is in something that takes words or a choice, which a look at the phone must not take it from. */
const isFilling = (): boolean =>
  document.activeElement?.matches("input, textarea, select") === true;

/**
 * Opens the phone on a window that has no room for it beside the form. A press with the mouse or a finger leaves the focus
 * in the field somebody is filling in, so closing the phone leads back there; otherwise the button has it.
 */
export function PreviewButton() {
  const { language, showSheet } = useDesignFrame();
  const t = useTranslator(language);
  const open = ({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
    if (!isFilling()) currentTarget.focus({ preventScroll: true });
    showSheet(true);
  };
  return (
    <Button
      className={styles.preview}
      onMouseDown={(pressed) => pressed.preventDefault()}
      onClick={open}
    >
      <Icon name="phone" />
      <span>{t("design.phone.preview")}</span>
    </Button>
  );
}

/**
 * The page's name, and at the end of its line everything about how it is seen: the one switch for the language of its
 * boxes and of the phone, the way to the phone where it is not beside, the page's menu. The line stays at the top while the
 * page scrolls under it, so the tabs, which go with the page, are not in it.
 */
function Top({ tab, menu }: Readonly<{ tab: DesignTab; menu: ReactNode }>) {
  const { language, read, phone } = useDesignFrame();
  const closed = useDesignWhenRead()?.closed === true;
  const t = useTranslator(language);
  // Look has no box to write in, and an archived event none on any page: there only the phone beside them has a language.
  const written = tab !== "design" && !closed;
  const full = menu !== undefined && !closed;
  return (
    <div className={styles.top}>
      <PageTabsScope tabs={null}>
        <PageHeader title={t(TITLES[tab])} />
      </PageTabsScope>
      {read === "failed" ? null : (
        <div className={full ? `${styles.tools} ${styles.full}` : styles.tools}>
          <div className={written ? undefined : styles.phoneKeys}>
            <LanguageKeys
              label={t("design.language")}
              value={phone.language}
              choose={phone.setLanguage}
            />
          </div>
          <PreviewButton />
          {read === "ready" ? menu : null}
        </div>
      )}
    </div>
  );
}

/** Save, in sight from the first change on. */
function Save() {
  const { organizerId, eventId } = useDesignFrame();
  const { language, source, unsaved, saving, savedAt, discard } = useDesign();
  const pages = eventPages({ language, organizerId, eventId });
  return (
    <SaveBar
      language={language}
      unsaved={unsaved}
      saving={saving}
      savedAt={savedAt}
      live={source.event.statusNow === "live"}
      discard={discard}
      across={["design", "layout", "texts", "preview"].map((page) => `${pages}/${page}`)}
    />
  );
}

/** One page's part of the draft as a form: Enter saves too, and what was found wrong takes the focus. */
function DesignForm({ tab, children }: Readonly<{ tab: DesignTab; children: ReactNode }>) {
  const { closed, found, pointed, save } = useDesign();
  useEffect(() => {
    if (found === null || found === pointed.current || tabOf(found.fault) !== tab) return;
    pointed.current = found;
    focusFirst();
  }, [found, pointed, tab]);
  return (
    <Form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {children}
      {closed ? null : <Save />}
    </Form>
  );
}

/** One of the Design pages: its header, then its part of the draft once the event is read. */
export function DesignPage({
  tab,
  menu,
  fixed,
  children,
}: Readonly<{
  tab: DesignTab;
  menu?: ReactNode;
  /** What stands there for an archived event: the same as text. */
  fixed: ReactNode;
  children: ReactNode;
}>) {
  const { language, read, retry } = useDesignFrame();
  const closed = useDesignWhenRead()?.closed === true;
  const t = useTranslator(language);
  return (
    <div className={styles.page}>
      <Top tab={tab} menu={menu} />
      <div className={styles.tabs}>
        <SisterPages />
      </div>
      {read === "loading" ? <Skeleton label={t("common.loading")} shape="form" /> : null}
      {read === "failed" ? <Failed language={language} retry={retry} /> : null}
      {read === "ready" ? <DesignForm tab={tab}>{closed ? fixed : children}</DesignForm> : null}
    </div>
  );
}
