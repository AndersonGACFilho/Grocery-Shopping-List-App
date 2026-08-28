/** Removes accidental whitespace around user-created labels without mutating persisted values. */
export function trimDisplayText(value: string): string {
  return value.trim();
}
