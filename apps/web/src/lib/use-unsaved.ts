"use client";

import { createContext, useCallback, useEffect, useRef, useState } from "react";

/** Tells a page that a form (named by `source`) holds edits it has not saved, or no longer does. */
export type ReportUnsaved = (source: string, unsaved: boolean) => void;

/**
 * What a drawer gives the forms inside it: they report their unsaved edits to it, and it asks before it closes. Outside a
 * drawer there is none, and the form guards the page itself.
 */
export const UnsavedHost = createContext<ReportUnsaved | undefined>(undefined);

/** The sources that hold unsaved edits after `source` reports `unsaved`; the same set when nothing changed. */
export function withReport(
  sources: ReadonlySet<string>,
  source: string,
  unsaved: boolean,
): ReadonlySet<string> {
  if (sources.has(source) === unsaved) {
    return sources;
  }
  const next = new Set(sources);
  if (unsaved) {
    next.add(source);
  } else {
    next.delete(source);
  }
  return next;
}

/**
 * Collects the reports of the forms on a page: whether any of them holds unsaved edits. `unsaved` is what the page was
 * drawn with; `holds` knows a report at once. A form that was saved and closes its drawer in the same breath needs that:
 * the browser's step back arrives before the page is drawn again.
 */
export function useUnsavedReports(): Readonly<{
  unsaved: boolean;
  holds: () => boolean;
  report: ReportUnsaved;
}> {
  const [sources, setSources] = useState<ReadonlySet<string>>(new Set());
  const latest = useRef(sources);
  const report = useCallback<ReportUnsaved>((source, unsaved) => {
    latest.current = withReport(latest.current, source, unsaved);
    setSources(latest.current);
  }, []);
  const holds = useCallback(() => latest.current.size > 0, []);
  return { unsaved: sources.size > 0, holds, report };
}

/** Reports a form's unsaved state to the page that asked, and that it has none once the form is gone. */
export function useReportUnsaved(
  report: ReportUnsaved | undefined,
  source: string,
  unsaved: boolean,
): void {
  useEffect(() => {
    report?.(source, unsaved);
  }, [report, source, unsaved]);
  useEffect(() => () => report?.(source, false), [report, source]);
}
