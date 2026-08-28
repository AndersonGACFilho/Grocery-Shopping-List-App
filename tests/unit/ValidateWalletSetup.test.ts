import { hasWalletSetupErrors, validateWalletSetup } from '../../src/modules/settings/application/ValidateWalletSetup';

describe('validateWalletSetup', () => {
  it('accepts valid wallet setup values', () => {
    const errors = validateWalletSetup({ name: 'Minha carteira', budget: 120000, startDay: '20' });

    expect(errors).toEqual({ name: undefined, budget: undefined, startDay: undefined });
    expect(hasWalletSetupErrors(errors)).toBe(false);
  });

  it('requires a wallet name and a non-negative finite budget', () => {
    const errors = validateWalletSetup({ name: '  ', budget: Number.NaN, startDay: '20' });

    expect(errors.name).toBe('walletNameRequired');
    expect(errors.budget).toBe('budgetInvalid');
    expect(hasWalletSetupErrors(errors)).toBe(true);
  });

  it.each(['0', '32', '20.5', 'invalid'])('rejects cycle day %s', (startDay) => {
    expect(validateWalletSetup({ name: 'Carteira', budget: 0, startDay }).startDay)
      .toBe('cycleStartDayInvalid');
  });

  it.each(['1', '20', '31'])('accepts cycle day %s', (startDay) => {
    expect(validateWalletSetup({ name: 'Carteira', budget: 0, startDay }).startDay).toBeUndefined();
  });
});
