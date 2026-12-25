import type { ReactNode } from "react";
import { AllTexts } from "#src/components/AllTexts.tsx";

/** The account of somebody who runs events has all texts at hand, as their other pages do. */
export default function AccountLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AllTexts>{children}</AllTexts>;
}
