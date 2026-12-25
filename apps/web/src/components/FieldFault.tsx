"use client";

import { createContext, useContext, type ReactNode } from "react";
import styles from "#src/ui/form.module.css";

/** What was found wrong with the words of an editor: in which of its entries, in which field, and what to say there. */
export type FieldFault = Readonly<{
  /** The entry that holds the field, from 0; null for a field outside a list, and once its entry is reached. */
  entry: number | null;
  /** The field, by its name in the content. */
  field: string;
  text: string;
}>;

const FaultContext = createContext<FieldFault | null>(null);

/** Tells the fields inside what is wrong, so that the one it is about says it under itself. */
export function FaultScope({
  fault,
  children,
}: Readonly<{ fault: FieldFault | null; children: ReactNode }>) {
  return <FaultContext.Provider value={fault}>{children}</FaultContext.Provider>;
}

/** One entry of a list: it hears only of what is wrong with itself. */
export function EntryFaultScope({
  index,
  children,
}: Readonly<{ index: number; children: ReactNode }>) {
  const fault = useContext(FaultContext);
  const own = fault !== null && fault.entry === index ? { ...fault, entry: null } : null;
  return <FaultContext.Provider value={own}>{children}</FaultContext.Provider>;
}

/** What to say under a field that goes by one of these names in the content; nothing while it is in order. */
export function useFault(...names: readonly string[]): string | undefined {
  const fault = useContext(FaultContext);
  return fault?.entry === null && names.includes(fault.field) ? fault.text : undefined;
}

/** The words of a fault under something that is no `Field`: a picture, a list with nothing in it. */
export function FaultText({ id, children }: Readonly<{ id: string; children: ReactNode }>) {
  return (
    <p id={id} className={styles.error} role="alert">
      {children}
    </p>
  );
}
