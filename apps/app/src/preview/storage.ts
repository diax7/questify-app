/**
 * The browser's storage for a page that has none: kept in memory and gone with the page. The names are the browser's own,
 * so the app and the libraries under it work as always, and nothing a preview does stays on the organizer's computer.
 */
export function memoryStorage(first: Readonly<Record<string, string>> = {}) {
  const kept = new Map(Object.entries(first));
  return {
    get length(): number {
      return kept.size;
    },
    key: (index: number): string | null => [...kept.keys()][index] ?? null,
    getItem: (key: string): string | null => kept.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      kept.set(key, String(value));
    },
    removeItem: (key: string): void => {
      kept.delete(key);
    },
    clear: (): void => kept.clear(),
  };
}
