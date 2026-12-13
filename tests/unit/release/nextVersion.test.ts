import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import {
  bumpForCommit,
  bumpForCommits,
  latestReleasedVersion,
  planRelease,
  readRequestedBump,
  releasedVersionOfTag,
  versionCode,
} from '../../../scripts/release/nextVersion';
import { compareSemVer, parseSemVer } from '../../../src/core/version/SemVer';

const LEGACY_TAGS = ['v1.1.0-build.10', 'v1.1.0-build.16'];

describe('nextVersion', () => {
  it.each([
    ['feat: add shopping lists', 'minor'],
    ['Feat(lists): add shopping lists', 'minor'],
    ['fix: keep the cart after a restart', 'patch'],
    ['perf(pricing): cache the price model', 'patch'],
    ['feat!: redesign the purchase flow', 'major'],
    ['refactor(core)!: rework cycles', 'major'],
    ['fix: rename fields\n\nBREAKING CHANGE: backups v3 are no longer read', 'major'],
    ['feat: new export\n\nBREAKING-CHANGE: old export removed', 'major'],
    ['docs: document updates', null],
    ['chore: tidy', null],
    ['ci: release semver APKs', null],
    ['refactor: share fetch timeout', null],
    ['test: cover backup v4', null],
    ['build: bump gradle', null],
    ['Merge pull request #12 from owner/feature/x', null],
    ['feature: not a conventional type', null],
    ['feat:missing space', null],
    ['feat: ', null],
  ])('%p bumps %p', (message, expected) => {
    expect(bumpForCommit(message)).toBe(expected);
  });

  it('takes the largest bump of the commits', () => {
    expect(bumpForCommits(['docs: a', 'fix: b', 'feat: c', 'chore: d'])).toBe('minor');
    expect(bumpForCommits(['fix: b', 'feat!: c'])).toBe('major');
    expect(bumpForCommits(['docs: a', 'ci: b'])).toBeNull();
    expect(bumpForCommits([])).toBeNull();
  });

  it('counts clean tags and legacy build tags as releases, nothing else', () => {
    expect(releasedVersionOfTag('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
    expect(releasedVersionOfTag('v1.1.0-build.16')).toEqual({ major: 1, minor: 1, patch: 0 });
    for (const tag of ['1.2.3', 'v1.2', 'v01.2.3', 'v2.0.0-rc.1', 'v1.2.3+sha', 'latest']) {
      expect(releasedVersionOfTag(tag)).toBeNull();
    }
    expect(latestReleasedVersion([...LEGACY_TAGS, 'v1.9.0', 'v1.10.0', 'v2.0.0-rc.1', 'nightly'])).toEqual({
      major: 1,
      minor: 10,
      patch: 0,
    });
    expect(latestReleasedVersion(['nightly'])).toBeNull();
  });

  it('plans the first semver release on top of the legacy builds', () => {
    expect(planRelease({
      tags: LEGACY_TAGS,
      packageVersion: '1.1.0',
      commitMessages: ['docs: a', 'feat: shopping lists', 'fix: b'],
    })).toEqual({ release: true, bump: 'minor', version: '1.2.0', versionCode: 1002000, tag: 'v1.2.0' });
  });

  it('builds the last release again when no commit asks for one', () => {
    expect(planRelease({ tags: ['v1.2.0'], packageVersion: '1.1.0', commitMessages: ['docs: a', 'ci: b'] })).toEqual({
      release: false,
      bump: null,
      version: '1.2.0',
      versionCode: 1002000,
      tag: 'v1.2.0',
    });
  });

  it('starts from package.json without release tags and honours a forced bump', () => {
    const base = { tags: [], packageVersion: '1.1.0', commitMessages: ['feat: a'] };
    expect(planRelease(base).version).toBe('1.2.0');
    expect(planRelease({ ...base, requestedBump: 'patch' }).version).toBe('1.1.1');
    expect(planRelease({ ...base, commitMessages: [], requestedBump: 'major' })).toMatchObject({
      release: true,
      version: '2.0.0',
      versionCode: 2000000,
    });
    expect(() => planRelease({ ...base, requestedBump: 'huge' })).toThrow('Unknown bump');
    expect(() => planRelease({ ...base, packageVersion: '1.1' })).toThrow('not X.Y.Z');
  });

  it('reads the requested bump from the command line', () => {
    expect(readRequestedBump([])).toBe('auto');
    expect(readRequestedBump(['--bump', 'minor'])).toBe('minor');
    expect(readRequestedBump(['--bump=major'])).toBe('major');
    expect(readRequestedBump(['--bump', ''])).toBe('auto');
  });

  it('orders versionCode exactly as semantic version precedence', () => {
    const versions = ['1.1.0', '1.1.1', '1.1.10', '1.2.0', '1.10.0', '1.999.999', '2.0.0', '10.0.0'];
    const codes = versions.map((text) => {
      const [major, minor, patch] = text.split('.').map(Number);
      return versionCode({ major: major ?? 0, minor: minor ?? 0, patch: patch ?? 0 });
    });
    for (let index = 1; index < versions.length; index += 1) {
      const previous = parseSemVer(versions[index - 1] ?? '');
      const current = parseSemVer(versions[index] ?? '');
      if (!previous || !current) throw new Error('invalid fixture');
      expect(compareSemVer(previous, current)).toBe(-1);
      expect(codes[index - 1]).toBeLessThan(codes[index] ?? 0);
    }
    // Above the versionCode 2 of the builds made before semantic versioning.
    expect(codes[0]).toBeGreaterThan(2);
  });

  it('rejects versions the versionCode cannot hold', () => {
    expect(() => versionCode({ major: 1, minor: 1000, patch: 0 })).toThrow('below 1000');
    expect(() => versionCode({ major: 1, minor: 0, patch: 1000 })).toThrow('below 1000');
    expect(() => versionCode({ major: 2100, minor: 1, patch: 0 })).toThrow('outside');
    expect(() => versionCode({ major: 0, minor: 0, patch: 0 })).toThrow('outside');
  });
});

describe('nextVersion command', () => {
  const script = resolve(__dirname, '../../../scripts/release/nextVersion.js');
  let repo = '';

  const git = (...args: string[]) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], {
    cwd: repo,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
    },
    stdio: 'pipe',
  });
  const commit = (message: string) => git('commit', '-q', '--allow-empty', '-m', message);

  const run = (...args: string[]): Record<string, string> => {
    const output = join(repo, 'github-output.txt');
    writeFileSync(output, '');
    execFileSync(process.execPath, [script, ...args], { cwd: repo, env: { ...process.env, GITHUB_OUTPUT: output }, stdio: 'pipe' });
    return Object.fromEntries(
      readFileSync(output, 'utf8').trim().split('\n').map((line) => line.split('=') as [string, string]),
    );
  };

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'next-version-'));
    git('init', '-q');
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.1.0' }));
    commit('feat: before the last release');
    git('tag', 'v1.1.0-build.3');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('only counts the commits made since the last release', () => {
    commit('fix: after the release');
    commit('docs: notes');
    expect(run()).toEqual({ release: 'true', bump: 'patch', version: '1.1.1', version_code: '1001001', tag: 'v1.1.1' });
    expect(run('--bump', 'minor')).toMatchObject({ release: 'true', version: '1.2.0', tag: 'v1.2.0' });
  });

  it('publishes nothing when HEAD is already released', () => {
    commit('feat: released below');
    git('tag', 'v1.2.0');
    expect(run()).toEqual({ release: 'false', bump: 'none', version: '1.2.0', version_code: '1002000', tag: 'v1.2.0' });
  });
});
