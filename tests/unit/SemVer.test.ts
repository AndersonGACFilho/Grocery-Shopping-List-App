import { compareSemVer, formatSemVer, isNewerVersion, parseSemVer } from '../../src/core/version/SemVer';

const parse = (text: string) => {
  const version = parseSemVer(text);
  if (!version) throw new Error(`invalid ${text}`);
  return version;
};

describe('SemVer', () => {
  it('parses versions, Git tags, pre-releases and build metadata', () => {
    expect(parseSemVer('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [], build: [] });
    expect(parseSemVer('v1.1.0-build.16')).toEqual({ major: 1, minor: 1, patch: 0, prerelease: ['build', '16'], build: [] });
    expect(parseSemVer(' 2.0.0-rc.1+sha.5114f85 ')).toMatchObject({ prerelease: ['rc', '1'], build: ['sha', '5114f85'] });
    expect(formatSemVer(parse('v1.0.0-alpha.1+001'))).toBe('1.0.0-alpha.1+001');
  });

  it.each(['1.2', '1.2.3.4', '01.2.3', '1.02.3', '1.2.3-01', '1.2.3-', '1.2.3+', 'a.b.c', '', 'V1.2.3', '1.2.3-a..b'])(
    'rejects %p',
    (text) => expect(parseSemVer(text)).toBeNull(),
  );

  it('orders versions as the specification example (§11)', () => {
    const ordered = [
      '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0',
      '1.0.1', '1.1.0', '1.10.0', '2.0.0',
    ];
    for (let index = 1; index < ordered.length; index += 1) {
      const lower = parse(ordered[index - 1] ?? '');
      const higher = parse(ordered[index] ?? '');
      expect(compareSemVer(lower, higher)).toBe(-1);
      expect(compareSemVer(higher, lower)).toBe(1);
    }
  });

  it('ignores build metadata for precedence', () => {
    expect(compareSemVer(parse('1.0.0+a'), parse('1.0.0+b'))).toBe(0);
  });

  it('tells whether a release is newer than the installed version', () => {
    expect(isNewerVersion('v1.2.0', '1.1.0')).toBe(true);
    expect(isNewerVersion('v1.1.0', '1.1.0')).toBe(false);
    // Legacy CI builds are pre-releases of the version already installed.
    expect(isNewerVersion('v1.1.0-build.16', '1.1.0')).toBe(false);
    expect(isNewerVersion('garbage', '1.1.0')).toBe(false);
    expect(isNewerVersion('1.2.0', 'unknown')).toBe(false);
  });
});
