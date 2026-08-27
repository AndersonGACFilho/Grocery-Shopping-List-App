import { AppClock } from '../../../core/date/AppClock';
import { Wallet } from '../../../core/domain/entities';
import { WalletRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode } from '../../../core/money/Money';

/** Persists locale-derived currency only when no user preference exists yet. */
export class InitializeCurrencyPreferenceUseCase {
  constructor(private readonly walletRepository: WalletRepository, private readonly clock: AppClock) {}

  async execute(detectedCurrency: CurrencyCode): Promise<Wallet> {
    const existing = await this.walletRepository.getWallet();
    if (existing) return existing;
    const now = this.clock.now().toISOString();
    const wallet: Wallet = {
      id: 'default_wallet', name: 'Yur Market', defaultBudgetInCents: 120000,
      cycleStartDay: 10, currencyCode: detectedCurrency, createdAt: now, updatedAt: now,
    };
    await this.walletRepository.saveWallet(wallet);
    return wallet;
  }
}
