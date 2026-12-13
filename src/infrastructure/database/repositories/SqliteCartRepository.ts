import { CartItem, CartSession, PriceCondition } from '../../../core/domain/entities';
import { CartRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode } from '../../../core/money/Money';
import { DatabaseDriver } from '../driver/DatabaseDriver';
import { fromNullableFlag, toNullableFlag } from './priceRecordRows';

interface CartItemRow {
  readonly id: string;
  readonly quantity: number;
  readonly unit_price_in_minor_units: number;
  readonly promotion_flag: number | null;
  readonly price_condition: string | null;
  readonly updated_at: string;
}

interface CartSessionRow {
  readonly id: string;
  readonly shopping_list_id: string | null;
  readonly market_id: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly accuracy: number | null;
  readonly position_captured_at: string | null;
  readonly purchase_date: string | null;
  readonly currency_code: string | null;
  readonly lookup_id: string | null;
  readonly started_at: string;
}

const SESSION_ID = 'current';

export class SqliteCartRepository implements CartRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getItems(): Promise<CartItem[]> {
    const rows = await this.driver.query<CartItemRow>('SELECT * FROM cart_items ORDER BY updated_at ASC');
    return rows.map((row) => ({
      productId: row.id,
      quantity: row.quantity,
      unitPriceInMinorUnits: row.unit_price_in_minor_units,
      promotionFlag: fromNullableFlag(row.promotion_flag),
      priceCondition: (row.price_condition as PriceCondition | null) ?? null,
      updatedAt: row.updated_at,
    }));
  }

  async saveItem(item: CartItem): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO cart_items (id, quantity, unit_price_in_minor_units, promotion_flag, price_condition, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [item.productId, item.quantity, item.unitPriceInMinorUnits, toNullableFlag(item.promotionFlag), item.priceCondition, item.updatedAt],
    );
  }

  async removeItem(productId: string): Promise<void> {
    await this.driver.execute('DELETE FROM cart_items WHERE id = ?', [productId]);
  }

  async getSession(): Promise<CartSession | null> {
    const [row] = await this.driver.query<CartSessionRow>('SELECT * FROM cart_session WHERE id = ?', [SESSION_ID]);
    if (!row) return null;
    const hasPosition = row.latitude !== null && row.longitude !== null && row.accuracy !== null;
    return {
      shoppingListId: row.shopping_list_id ?? null,
      marketId: row.market_id ?? null,
      position: hasPosition
        ? { latitude: row.latitude as number, longitude: row.longitude as number, accuracyMeters: row.accuracy as number, capturedAt: row.position_captured_at ?? row.started_at }
        : null,
      purchaseDate: row.purchase_date ?? null,
      currencyCode: (row.currency_code as CurrencyCode | null) ?? null,
      lookupId: row.lookup_id ?? null,
      startedAt: row.started_at,
    };
  }

  async saveSession(session: CartSession): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO cart_session (id, shopping_list_id, market_id, latitude, longitude, accuracy, position_captured_at, purchase_date, currency_code, lookup_id, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [SESSION_ID, session.shoppingListId, session.marketId, session.position?.latitude ?? null, session.position?.longitude ?? null,
        session.position?.accuracyMeters ?? null, session.position?.capturedAt ?? null, session.purchaseDate, session.currencyCode,
        session.lookupId, session.startedAt],
    );
  }

  async clear(): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute('DELETE FROM cart_items');
      await transaction.execute('DELETE FROM cart_session');
    });
  }
}
