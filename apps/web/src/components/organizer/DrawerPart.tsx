"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Stack, SubHeading, Toolbar } from "#src/ui/Section.tsx";

/** A named part of a drawer: its small heading with an `infoTip` beside it when a rule needs one, and what it holds. */
export function DrawerPart({
  title,
  info,
  arrives = false,
  children,
}: Readonly<{
  title: string;
  info?: ReactNode;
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
        <SubHeading id={id} ref={heading} {...(arrives ? { tabIndex: -1 } : {})}>
          {title}
        </SubHeading>
        {info}
      </Toolbar>
      {children}
    </Stack>
  );
}
