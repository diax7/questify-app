"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Stack, SubHeading, Toolbar } from "#src/ui/Section.tsx";
import { Titled } from "#src/ui/Titled.tsx";

/** A named part of a drawer: its small heading, with an `infoTip` when a rule needs one, and what it holds. */
export function DrawerPart({
  title,
  info,
  state,
  arrives = false,
  children,
}: Readonly<{
  title: string;
  info?: ReactNode;
  /** Beside the heading: a chip, how many there are. */
  state?: ReactNode;
  /** It appeared because somebody pressed for it, so the focus goes to its heading, and with it the drawer's scroll. */
  arrives?: boolean;
  children: ReactNode;
}>) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (arrives) {
      heading.current?.focus();
    }
    // Only when it appears.
  }, []);
  return (
    <Stack as="section" aria-labelledby={id}>
      <Toolbar>
        <Titled info={info} title={title}>
          <SubHeading id={id} ref={heading} {...(arrives ? { tabIndex: -1 } : {})}>
            {title}
          </SubHeading>
        </Titled>
        {state}
      </Toolbar>
      {children}
    </Stack>
  );
}
