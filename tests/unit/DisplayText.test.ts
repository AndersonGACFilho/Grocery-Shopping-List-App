import { trimDisplayText } from '../../src/shared/utils/displayText';

describe('trimDisplayText', () => {
  it('removes whitespace around labels while preserving internal spacing', () => {
    expect(trimDisplayText('  Arroz   integral  ')).toBe('Arroz   integral');
  });

  it('does not alter already normalized labels', () => {
    expect(trimDisplayText('Feijão')).toBe('Feijão');
  });
});
