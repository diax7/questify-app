/**
 * Deleting an editor's final draft deliberately retains its ID as a deny-all sentinel.
 * Only include events still present in the owner's successfully loaded list when editing that scope.
 */
export function visibleScope(
  assigned: readonly string[],
  events: readonly { id: string }[],
): string[] {
  const available = new Set(events.map((event) => event.id));
  return assigned.filter((id) => available.has(id));
}
