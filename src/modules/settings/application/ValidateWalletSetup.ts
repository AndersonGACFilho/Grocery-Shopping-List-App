export type WalletSetupErrorKey = 'walletNameRequired' | 'budgetInvalid' | 'cycleStartDayInvalid';

export interface WalletSetupValidationErrors {
  readonly name?: WalletSetupErrorKey;
  readonly budget?: WalletSetupErrorKey;
  readonly startDay?: WalletSetupErrorKey;
}

export interface WalletSetupValues {
  readonly name: string;
  readonly budget: number;
  readonly startDay: string;
}

export function validateWalletSetup(values: WalletSetupValues): WalletSetupValidationErrors {
  const parsedDay = Number(values.startDay);
  return {
    name: values.name.trim() ? undefined : 'walletNameRequired',
    budget: Number.isFinite(values.budget) && values.budget >= 0 ? undefined : 'budgetInvalid',
    startDay: Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 31
      ? undefined
      : 'cycleStartDayInvalid',
  };
}

export function hasWalletSetupErrors(errors: WalletSetupValidationErrors): boolean {
  return Boolean(errors.name || errors.budget || errors.startDay);
}
