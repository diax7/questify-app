"use client";

import type { Language } from "@questify/shared";
import { useContext, useId, type ReactNode, type RefObject } from "react";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { useFirstOnceThere } from "#src/components/organizer/use-first-once-there.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useOnline } from "#src/lib/use-online.ts";
import { UnsavedHost, useReportUnsaved } from "#src/lib/use-unsaved.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { FieldGroup, Form } from "#src/ui/Field.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { Outcome, toldBy } from "#src/ui/Outcome.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

/** Tells the drawer around it that leaving would lose what was typed. */
function Typed({ unsaved }: Readonly<{ unsaved: boolean }>) {
  useReportUnsaved(useContext(UnsavedHost), useId(), unsaved);
  return null;
}

/** The button that sends the form `form`; where nothing can be changed, the word for that stands in its place. */
function Send({
  language,
  form,
  danger,
  busy,
  told,
  children,
}: Readonly<{
  language: Language;
  form: string;
  danger: boolean;
  busy: boolean;
  told: ReturnType<typeof toldBy>;
  children: string;
}>) {
  const t = useTranslator(language);
  const online = useOnline();
  return useReadOnly() ? (
    <Badge tone="warning">{t("studio.state.readOnly")}</Badge>
  ) : (
    <Button
      type="submit"
      form={form}
      variant={danger ? "danger" : "primary"}
      disabled={busy || !online}
      aria-busy={busy}
      {...told}
    >
      {children}
    </Button>
  );
}

/**
 * A drawer that is one form about something to do: its button is always in sight at the bottom edge, and leaving with
 * something typed asks first. The button is never grey for what is missing: pressing it says so, under the field. Where
 * nothing can be changed the same form is there to read, with its fields shut.
 */
export function FormDrawer({
  language,
  title,
  state,
  menu = [],
  before,
  needs,
  action,
  outcome,
  danger = false,
  busy,
  unsaved,
  beside,
  second,
  first,
  close,
  send,
  children,
}: Readonly<{
  language: Language;
  title: string;
  state?: ReactNode;
  menu?: MenuItems;
  /** What stands over the form and is not part of it: what runs already. */
  before?: ReactNode;
  /** What the form needs first: its shape stands there until then, and a failure in its place. */
  needs?: Needed;
  /** The word on the button; left out while there is nothing it could send. */
  action?: string | undefined;
  /** What the button is about to do, where that is not plain to see: what becomes what, and for whom. */
  outcome?: ReactNode;
  /** The action takes something away. */
  danger?: boolean;
  busy: boolean;
  unsaved: boolean;
  /** What stands next to the form where there is room: the live phone. */
  beside?: ReactNode;
  /** A button beside the one that sends: the way to the live phone where it has no room. */
  second?: ReactNode;
  /** The control that takes the focus instead of the title: the field the drawer is opened to fill in. */
  first?: RefObject<HTMLElement | null> | undefined;
  close: () => void;
  /** Hears the form, so what is wrong in it can take the focus. */
  send: (form: HTMLFormElement) => void;
  children: ReactNode;
}>) {
  const id = useId();
  const readOnly = useReadOnly();
  const there = needs === undefined || needs.state.kind === "ready";
  useFirstOnceThere(first, there);
  return (
    <Drawer
      language={language}
      title={title}
      state={state}
      menu={menu}
      close={close}
      busy={busy}
      beside={beside}
      first={first}
      foot={
        there && action !== undefined ? (
          <>
            {readOnly ? null : <Outcome id={`${id}-outcome`}>{outcome}</Outcome>}
            {second}
            <Send
              language={language}
              form={id}
              danger={danger}
              busy={busy}
              told={toldBy(`${id}-outcome`, outcome)}
            >
              {action}
            </Send>
          </>
        ) : undefined
      }
    >
      <Typed unsaved={unsaved} />
      <Awaited language={language} read={needs} shape="form">
        {before}
        <Form
          id={id}
          noValidate
          onSubmit={(sent) => {
            sent.preventDefault();
            send(sent.currentTarget);
          }}
        >
          {readOnly ? <FieldGroup disabled>{children}</FieldGroup> : children}
        </Form>
      </Awaited>
    </Drawer>
  );
}
