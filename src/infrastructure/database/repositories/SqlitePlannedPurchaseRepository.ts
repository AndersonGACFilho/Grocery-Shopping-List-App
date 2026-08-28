import { PlannedPurchaseItem } from '../../../core/domain/entities';
import { PlannedPurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode } from '../../../core/money/Money';
import { DatabaseDriver } from '../driver/DatabaseDriver';

interface PlannedPurchaseRow {
  readonly product_id: string;
  readonly quantity: number;
  readonly unit_price_in_cents: number | null;
  readonly currency_code: string | null;
  readonly quantity_explicitly_edited: number;
  readonly price_explicitly_edited: number;
  readonly updated_at: string;
}

const toEntity = (row: PlannedPurchaseRow): PlannedPurchaseItem => ({
  productId: row.product_id,
  quantity: row.quantity,
  unitPriceInCents: row.unit_price_in_cents,
  currencyCode: row.currency_code as CurrencyCode | null,
  quantityWasExplicitlyEdited: row.quantity_explicitly_edited === 1,
  priceWasExplicitlyEdited: row.price_explicitly_edited === 1,
  updatedAt: row.updated_at,
});

/** SQLite adapter for durable planned purchase items. */
export class SqlitePlannedPurchaseRepository implements PlannedPurchaseRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getAll(): Promise<PlannedPurchaseItem[]> {
    const rows = await this.driver.query<PlannedPurchaseRow>(
      'SELECT * FROM planned_purchase_items ORDER BY updated_at DESC',
    );
    return rows.map(toEntity);
  }

  async getByProductId(productId: string): Promise<PlannedPurchaseItem | null> {
    const rows = await this.driver.query<PlannedPurchaseRow>(
      'SELECT * FROM planned_purchase_items WHERE product_id = ?', [productId],
    );
    return rows[0] ? toEntity(rows[0]) : null;
  }

  async save(item: PlannedPurchaseItem): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO planned_purchase_items
       (product_id, quantity, unit_price_in_cents, currency_code, quantity_explicitly_edited, price_explicitly_edited, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [item.productId, item.quantity, item.unitPriceInCents, item.currencyCode,
        Number(item.quantityWasExplicitlyEdited), Number(item.priceWasExplicitlyEdited), item.updatedAt],
    );
  }

  async deleteByProductId(productId: string): Promise<void> {
    await this.driver.execute('DELETE FROM planned_purchase_items WHERE product_id = ?', [productId]);
  }

  async deleteByProductIds(productIds: ReadonlyArray<string>): Promise<void> {
    for (const productId of productIds) await this.deleteByProductId(productId);
  }

  async deleteAll(): Promise<void> {
    await this.driver.execute('DELETE FROM planned_purchase_items');
  }
}
