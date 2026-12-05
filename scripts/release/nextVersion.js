#!/usr/bin/env node
'use strict';

/**
 * Next app version from the Conventional Commits (https://www.conventionalcommits.org/en/v1.0.0/)
 * made since the last release, following Semantic Versioning 2.0.0:
 *
 * - `type!:` or a `BREAKING CHANGE:` footer -> major;
 * - `feat:` -> minor;
 * - `fix:` or `perf:` -> patch;
 * - any other commit -> no release.
 *
 * Releases are the Git tags `vX.Y.Z`. The legacy CI tags `vX.Y.Z-build.N` shipped
 * with `X.Y.Z` as their version name, so they count as release `X.Y.Z`. Without
 * any release tag, the `package.json` version is taken as the last release.
 *
 * Runs in plain Node (no TypeScript loader), so it keeps its own minimal version
 * handling; its tests check it agrees with `src/core/version/SemVer.ts`.
 *
 * Usage: node scripts/release/nextVersion.js [--bump auto|patch|minor|major]
 * Prints the plan and, on GitHub Actions, writes `release`, `bump`, `version`,
 * `version_code` and `tag` to `$GITHUB_OUTPUT`.
 */

const { execFileSync } = require('node:child_process');
const { appendFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

/** @typedef {'major' | 'minor' | 'patch'} Bump */
/** @typedef {{ major: number, minor: number, patch: number }} Version */
/**
 * @typedef {object} ReleasePlan
 * @property {boolean} release Whether this build publishes a new release.
 * @property {Bump | null} bump
 * @property {string} version `X.Y.Z` of this build: the new release, or the last one.
 * @property {number} versionCode Android `versionCode` of `version`.
 * @property {string} tag Git tag of `version`.
 */

/** @type {ReadonlyArray<Bump>} lowest first */
const BUMPS = ['patch', 'minor', 'major'];
const REQUESTS = ['auto', ...BUMPS];
const HEADER = /^(\w+)(?:\([^()]*\))?(!)?: \S/;
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE: /m;
const NUMBER = '(0|[1-9]\\d*)';
const PACKAGE_VERSION = new RegExp(`^${NUMBER}\\.${NUMBER}\\.${NUMBER}$`);
const TAG = new RegExp(`^v${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-([0-9A-Za-z.-]+))?$`);
const LEGACY_BUILD = /^build\.\d+$/;
/** `versionCode = MAJOR * 1000000 + MINOR * 1000 + PATCH`: three digits each for minor and patch. */
const PART_LIMIT = 1000;
/** The largest `versionCode` Google Play accepts. */
const MAX_VERSION_CODE = 2100000000;

/**
 * @param {string} message full commit message
 * @returns {Bump | null}
 */
function bumpForCommit(message) {
  const header = HEADER.exec(message.trimStart().split('\n', 1)[0] ?? '');
  if (!header) return null;
  if (header[2] === '!' || BREAKING_FOOTER.test(message)) return 'major';
  const type = (header[1] ?? '').toLowerCase();
  if (type === 'feat') return 'minor';
  if (type === 'fix' || type === 'perf') return 'patch';
  return null;
}

/**
 * The largest bump any of the commits asks for.
 * @param {ReadonlyArray<string>} messages
 * @returns {Bump | null}
 */
function bumpForCommits(messages) {
  let rank = -1;
  for (const message of messages) {
    const bump = bumpForCommit(message);
    if (bump) rank = Math.max(rank, BUMPS.indexOf(bump));
  }
  return BUMPS[rank] ?? null;
}

/**
 * @param {RegExpExecArray} match
 * @returns {Version}
 */
function versionOf(match) {
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

/**
 * The version a tag released, or null when the tag is not a release.
 * @param {string} tag
 * @returns {Version | null}
 */
function releasedVersionOfTag(tag) {
  const match = TAG.exec(tag.trim());
  if (!match) return null;
  const prerelease = match[4];
  if (prerelease !== undefined && !LEGACY_BUILD.test(prerelease)) return null;
  return versionOf(match);
}

/**
 * @param {Version} a
 * @param {Version} b
 * @returns {number}
 */
function compareVersions(a, b) {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/**
 * @param {ReadonlyArray<string>} tags
 * @returns {Version | null}
 */
function latestReleasedVersion(tags) {
  /** @type {Version | null} */
  let latest = null;
  for (const tag of tags) {
    const version = releasedVersionOfTag(tag);
    if (version && (!latest || compareVersions(version, latest) > 0)) latest = version;
  }
  return latest;
}

/**
 * @param {string} text
 * @returns {Version}
 */
function parsePackageVersion(text) {
  const match = PACKAGE_VERSION.exec(text.trim());
  if (!match) throw new Error(`package.json version "${text}" is not X.Y.Z.`);
  return versionOf(match);
}

/**
 * @param {Version} version
 * @param {Bump} bump
 * @returns {Version}
 */
function applyBump(version, bump) {
  if (bump === 'major') return { major: version.major + 1, minor: 0, patch: 0 };
  if (bump === 'minor') return { major: version.major, minor: version.minor + 1, patch: 0 };
  return { ...version, patch: version.patch + 1 };
}

/**
 * @param {Version} version
 * @returns {string}
 */
function formatVersion(version) {
  return `${version.major}.${version.minor}.${version.patch}`;
}

/**
 * Android `versionCode`: grows with every release, so Android accepts each one as an upgrade.
 * @param {Version} version
 * @returns {number}
 */
function versionCode(version) {
  if (version.minor >= PART_LIMIT || version.patch >= PART_LIMIT) {
    throw new Error(`${formatVersion(version)}: minor and patch must stay below ${PART_LIMIT}.`);
  }
  const code = version.major * 1000000 + version.minor * 1000 + version.patch;
  if (code < 1 || code > MAX_VERSION_CODE) {
    throw new Error(`${formatVersion(version)}: versionCode ${code} is outside 1..${MAX_VERSION_CODE}.`);
  }
  return code;
}

/**
 * @param {object} input
 * @param {ReadonlyArray<string>} input.tags Git tags of the repository.
 * @param {string} input.packageVersion `package.json` version, the base when no release tag exists.
 * @param {ReadonlyArray<string>} input.commitMessages commits since the last release.
 * @param {string} [input.requestedBump] `auto` (from the commits) or a forced bump.
 * @returns {ReleasePlan}
 */
function planRelease({ tags, packageVersion, commitMessages, requestedBump = 'auto' }) {
  if (!REQUESTS.includes(requestedBump)) {
    throw new Error(`Unknown bump "${requestedBump}"; use one of ${REQUESTS.join(', ')}.`);
  }
  const base = latestReleasedVersion(tags) ?? parsePackageVersion(packageVersion);
  const bump = requestedBump === 'auto' ? bumpForCommits(commitMessages) : /** @type {Bump} */ (requestedBump);
  const version = bump ? applyBump(base, bump) : base;
  const text = formatVersion(version);
  return { release: bump !== null, bump, version: text, versionCode: versionCode(version), tag: `v${text}` };
}

/**
 * @param {ReadonlyArray<string>} args
 * @returns {string}
 */
function readRequestedBump(args) {
  const index = args.findIndex((arg) => arg === '--bump' || arg.startsWith('--bump='));
  if (index < 0) return 'auto';
  const arg = args[index] ?? '';
  const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[index + 1] ?? '';
  return value.trim() || 'auto';
}

/**
 * @param {ReadonlyArray<string>} args
 * @returns {string}
 */
function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

/**
 * Messages of the commits reachable from HEAD and from no release tag.
 * @param {ReadonlyArray<string>} releaseTags
 * @returns {string[]}
 */
function commitsSinceReleases(releaseTags) {
  const excluded = releaseTags.length > 0 ? ['--not', ...releaseTags.map((tag) => `refs/tags/${tag}`)] : [];
  return git(['log', '--format=%B%x1e', 'HEAD', ...excluded])
    .split('\x1e')
    .map((message) => message.trim())
    .filter((message) => message.length > 0);
}

/** @param {ReadonlyArray<string>} args */
function main(args) {
  const requestedBump = readRequestedBump(args);
  const releaseTags = git(['tag', '--list', 'v[0-9]*'])
    .split('\n')
    .map((tag) => tag.trim())
    .filter((tag) => releasedVersionOfTag(tag) !== null);
  const commitMessages = commitsSinceReleases(releaseTags);
  const packageVersion = String(JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version);
  const plan = planRelease({ tags: releaseTags, packageVersion, commitMessages, requestedBump });

  console.log(plan.release
    ? `Release ${plan.tag} (${plan.bump}, ${commitMessages.length} commit(s) since the last release).`
    : `No release: none of the ${commitMessages.length} commit(s) since the last release is feat, fix, perf or breaking.`);
  const outputs = [
    `release=${plan.release}`,
    `bump=${plan.bump ?? 'none'}`,
    `version=${plan.version}`,
    `version_code=${plan.versionCode}`,
    `tag=${plan.tag}`,
  ].join('\n');
  console.log(outputs);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs}\n`);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

module.exports = {
  applyBump,
  bumpForCommit,
  bumpForCommits,
  formatVersion,
  latestReleasedVersion,
  planRelease,
  readRequestedBump,
  releasedVersionOfTag,
  versionCode,
};
