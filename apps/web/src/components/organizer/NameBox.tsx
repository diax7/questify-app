"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

/**
 * Around the two fields of a name: finds the first of them for `first`, so the drawer they stand in starts there. It
 * looks once it is drawn, which is before the drawer around it opens.
 */
export function NameBox({
  first,
  className,
  children,
}: Readonly<{
  first: RefObject<HTMLElement | null>;
  className?: string | undefined;
  children: ReactNode;
}>) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    first.current = box.current?.querySelector<HTMLElement>("[lang]") ?? null;
  }, [first]);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
