/**
 * Semantic Versioning 2.0.0 (https://semver.org): `MAJOR.MINOR.PATCH`, an
 * optional pre-release (`-rc.1`) and optional build metadata (`+sha`). A leading
 * `v` (as in Git tags) is accepted. Build metadata never affects precedence.
 */
export interface SemVer {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: ReadonlyArray<string>;
  readonly build: ReadonlyArray<string>;
}

const NUMERIC = '0|[1-9]\\d*';
const IDENTIFIER = `(?:${NUMERIC}|\\d*[a-zA-Z-][0-9a-zA-Z-]*)`;
const SEMVER_PATTERN = new RegExp(
  `^v?(${NUMERIC})\\.(${NUMERIC})\\.(${NUMERIC})`
  + `(?:-(${IDENTIFIER}(?:\\.${IDENTIFIER})*))?`
  + '(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$',
);
const NUMERIC_IDENTIFIER = /^\d+$/;

/** The version, or null when the text is not a valid semantic version. */
export function parseSemVer(text: string): SemVer | null {
  const match = SEMVER_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, major, minor, patch, prerelease, build] = match;
  const numbers = [major, minor, patch].map(Number);
  if (numbers.some((value) => !Number.isSafeInteger(value))) return null;
  return {
    major: numbers[0] ?? 0,
    minor: numbers[1] ?? 0,
    patch: numbers[2] ?? 0,
    prerelease: prerelease ? prerelease.split('.') : [],
    build: build ? build.split('.') : [],
  };
}

export function formatSemVer(version: SemVer): string {
  const core = `${version.major}.${version.minor}.${version.patch}`;
  const prerelease = version.prerelease.length > 0 ? `-${version.prerelease.join('.')}` : '';
  const build = version.build.length > 0 ? `+${version.build.join('.')}` : '';
  return core + prerelease + build;
}

function compareIdentifiers(a: string, b: string): number {
  const aNumeric = NUMERIC_IDENTIFIER.test(a);
  const bNumeric = NUMERIC_IDENTIFIER.test(b);
  if (aNumeric && bNumeric) return Math.sign(Number(a) - Number(b));
  if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Precedence (spec §11): negative when a < b, 0 when equal, positive when a > b. */
export function compareSemVer(a: SemVer, b: SemVer): number {
  const core = Math.sign(a.major - b.major) || Math.sign(a.minor - b.minor) || Math.sign(a.patch - b.patch);
  if (core !== 0) return core;
  // A pre-release has lower precedence than the release it precedes.
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return Math.sign(b.prerelease.length - a.prerelease.length);
  }
  const length = Math.min(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const result = compareIdentifiers(a.prerelease[index] ?? '', b.prerelease[index] ?? '');
    if (result !== 0) return result;
  }
  return Math.sign(a.prerelease.length - b.prerelease.length);
}

/** True only when both texts are valid versions and `candidate` is newer. */
export function isNewerVersion(candidate: string, installed: string): boolean {
  const next = parseSemVer(candidate);
  const current = parseSemVer(installed);
  return next !== null && current !== null && compareSemVer(next, current) > 0;
}
