/** Key under which connection names are compared (case and width ignored). */
export function connectionNameKey(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}
