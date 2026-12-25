import type { ReactNode } from "react";

/** Whether an optional piece of content is there to show: `{open && <X />}` and `null` are not. */
export const given = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false;
