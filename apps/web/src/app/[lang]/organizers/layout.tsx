import type { ReactNode } from "react";
import { AllTexts } from "#src/components/AllTexts.tsx";

/** Every page of a team has all texts at hand; the frames inside draw the rest. */
export default function OrganizersLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AllTexts>{children}</AllTexts>;
}
