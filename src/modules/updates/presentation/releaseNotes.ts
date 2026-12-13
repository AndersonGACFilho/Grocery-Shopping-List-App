/**
 * GitHub release notes are Markdown. The app shows them as plain text:
 * headings, emphasis, code marks and links are reduced to their text, and
 * list markers become bullets.
 */
export function plainReleaseNotes(markdown: string): string {
  return markdown
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^(\s*)[-*+]\s+/, '$1• ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/(\*\*|__|`)/g, '')
      .trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Local wall-clock time (HH:MM) of an ISO instant, for "try again after". */
export function formatClockTime(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
