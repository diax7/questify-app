/**
 * What an answer that did not open a private link says about it: it may be asked again after a while, it is no longer
 * good, or nobody answered. Only the server's own "no" makes a link a lost one; a dropped connection never does.
 */
export function linkTrouble(status: number | undefined): "throttled" | "lost" | "failed" {
  if (status === 429) return "throttled";
  return status !== undefined && status >= 400 && status < 500 ? "lost" : "failed";
}
