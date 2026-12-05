import { InflationIndexRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { MonthlyRate } from '../../../core/pricing/Deflator';
import { IpcaLevel, IpcaNode } from '../../../core/pricing/IpcaTree';
import { DatabaseDriver } from '../driver/DatabaseDriver';

interface InflationRow {
  readonly id: string;
  readonly table_id: string;
  readonly region: string;
  readonly category_id: string;
  readonly month: string;
  readonly monthly_rate: string;
  readonly fetched_at: string;
}

interface IpcaCategoryRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly level: string;
  readonly parent_code: string | null;
  readonly fetched_at: string;
}

export class SqliteInflationIndexRepository implements InflationIndexRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getRates(): Promise<MonthlyRate[]> {
    const rows = await this.driver.query<InflationRow>('SELECT * FROM inflation_index ORDER BY month ASC');
    return rows.flatMap((row) => {
      const ratePercent = Number(row.monthly_rate);
      if (!Number.isFinite(ratePercent) || (row.table_id !== '7060' && row.table_id !== '7062')) return [];
      return [{ tableId: row.table_id, region: row.region, categoryId: row.category_id, month: row.month, ratePercent }];
    });
  }

  async saveRates(rates: ReadonlyArray<MonthlyRate>, fetchedAt: string): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      for (const rate of rates) {
        await transaction.execute(
          'INSERT OR REPLACE INTO inflation_index (id, table_id, region, category_id, month, monthly_rate, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [`${rate.tableId}:${rate.region}:${rate.categoryId}:${rate.month}`, rate.tableId, rate.region, rate.categoryId, rate.month, String(rate.ratePercent), fetchedAt],
        );
      }
    });
  }

  async getNodes(): Promise<IpcaNode[]> {
    const rows = await this.driver.query<IpcaCategoryRow>('SELECT * FROM ipca_categories ORDER BY code ASC');
    return rows.map((row) => ({ id: row.id, code: row.code, name: row.name, level: row.level as IpcaLevel, parentCode: row.parent_code ?? null }));
  }

  async replaceNodes(nodes: ReadonlyArray<IpcaNode>, fetchedAt: string): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute('DELETE FROM ipca_categories');
      for (const node of nodes) {
        await transaction.execute(
          'INSERT OR REPLACE INTO ipca_categories (id, code, name, level, parent_code, fetched_at) VALUES (?, ?, ?, ?, ?, ?)',
          [node.id, node.code, node.name, node.level, node.parentCode, fetchedAt],
        );
      }
    });
  }

  async getNodesFetchedAt(): Promise<string | null> {
    const rows = await this.driver.query<{ fetched_at: string }>('SELECT fetched_at FROM ipca_categories ORDER BY fetched_at DESC');
    return rows[0]?.fetched_at ?? null;
  }
}
