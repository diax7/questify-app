import { notFound } from "next/navigation";

/** Every address that no page has: it answers 404 and shows the not-found page beside this folder. */
export default function UnknownPage(): never {
  notFound();
}
