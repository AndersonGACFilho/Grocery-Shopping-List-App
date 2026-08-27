import { ExchangeRateRepository, ExchangeRateSnapshot } from '../../../core/exchange/ExchangeRate';
import { CurrencyCode } from '../../../core/money/Money';
import { DatabaseDriver } from '../driver/DatabaseDriver';

export class SqliteExchangeRateRepository implements ExchangeRateRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getLatest(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot | null> {
    const rows = await this.driver.query<{
      source_currency: string; target_currency: string; rate: string; reference_date: string; fetched_at: string; provider: string;
    }>('SELECT * FROM exchange_rates WHERE source_currency = ? AND target_currency = ?', [sourceCurrency, targetCurrency]);
    const row = rows[0];
    return row ? {
      sourceCurrency: row.source_currency as CurrencyCode,
      targetCurrency: row.target_currency as CurrencyCode,
      rate: row.rate,
      referenceDate: row.reference_date,
      fetchedAt: row.fetched_at,
      provider: row.provider,
      source: 'cache',
    } : null;
  }

  async save(snapshot: ExchangeRateSnapshot): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO exchange_rates (source_currency, target_currency, rate, reference_date, fetched_at, provider)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [snapshot.sourceCurrency, snapshot.targetCurrency, snapshot.rate, snapshot.referenceDate, snapshot.fetchedAt, snapshot.provider],
    );
  }
}
