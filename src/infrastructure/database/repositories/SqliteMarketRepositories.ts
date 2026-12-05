import { Market, MarketCorrection, MarketLookup, MarketLookupStatus, OsmPlace, PriceRecord } from '../../../core/domain/entities';
import {
  MarketCorrectionRepository,
  MarketLookupQueueRepository,
  MarketRepository,
  PriceRecordRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../driver/DatabaseDriver';
import { PriceRecordRow, insertPriceRecord, priceRecordFromRow, toNullableFlag } from './priceRecordRows';

interface MarketRow {
  readonly id: string;
  readonly name: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly osm_id: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

const marketFromRow = (row: MarketRow): Market => ({
  id: row.id,
  name: row.name,
  latitude: row.latitude ?? null,
  longitude: row.longitude ?? null,
  osmId: row.osm_id ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export class SqliteMarketRepository implements MarketRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getAll(): Promise<Market[]> {
    return (await this.driver.query<MarketRow>('SELECT * FROM markets ORDER BY name ASC')).map(marketFromRow);
  }

  async getById(id: string): Promise<Market | null> {
    const [row] = await this.driver.query<MarketRow>('SELECT * FROM markets WHERE id = ?', [id]);
    return row ? marketFromRow(row) : null;
  }

  async save(market: Market): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO markets (id, name, latitude, longitude, osm_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [market.id, market.name, market.latitude, market.longitude, market.osmId, market.createdAt, market.updatedAt],
    );
  }

  async delete(id: string): Promise<void> {
    await this.driver.execute('DELETE FROM markets WHERE id = ?', [id]);
  }
}

interface MarketCorrectionRow {
  readonly id: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly rejected_market_id: string;
  readonly created_at: string;
}

export class SqliteMarketCorrectionRepository implements MarketCorrectionRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getAll(): Promise<MarketCorrection[]> {
    const rows = await this.driver.query<MarketCorrectionRow>('SELECT * FROM market_corrections ORDER BY created_at ASC');
    return rows.map((row) => ({
      id: row.id, latitude: row.latitude, longitude: row.longitude, rejectedMarketId: row.rejected_market_id, createdAt: row.created_at,
    }));
  }

  async save(correction: MarketCorrection): Promise<void> {
    await this.driver.execute(
      'INSERT OR REPLACE INTO market_corrections (id, latitude, longitude, rejected_market_id, created_at) VALUES (?, ?, ?, ?, ?)',
      [correction.id, correction.latitude, correction.longitude, correction.rejectedMarketId, correction.createdAt],
    );
  }

  async deleteByMarketId(marketId: string): Promise<void> {
    await this.driver.execute('DELETE FROM market_corrections WHERE rejected_market_id = ?', [marketId]);
  }
}

export class SqlitePriceRecordRepository implements PriceRecordRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  private async select(sql: string, params: unknown[] = []): Promise<PriceRecord[]> {
    return (await this.driver.query<PriceRecordRow>(sql, params)).map(priceRecordFromRow);
  }

  getAll(): Promise<PriceRecord[]> {
    return this.select('SELECT * FROM price_records ORDER BY recorded_on ASC');
  }

  getByProductId(productId: string): Promise<PriceRecord[]> {
    return this.select('SELECT * FROM price_records WHERE product_id = ? ORDER BY recorded_on ASC', [productId]);
  }

  getByMarketId(marketId: string): Promise<PriceRecord[]> {
    return this.select('SELECT * FROM price_records WHERE market_id = ? ORDER BY recorded_on ASC', [marketId]);
  }

  getByPurchaseId(purchaseId: string): Promise<PriceRecord[]> {
    return this.select('SELECT * FROM price_records WHERE purchase_id = ?', [purchaseId]);
  }

  async save(record: PriceRecord): Promise<void> {
    await insertPriceRecord(this.driver, record);
  }

  async saveMany(records: ReadonlyArray<PriceRecord>): Promise<void> {
    for (const record of records) await insertPriceRecord(this.driver, record);
  }

  async updatePromotionFlag(id: string, promotionFlag: boolean | null): Promise<void> {
    await this.driver.execute('UPDATE price_records SET promotion_flag = ? WHERE id = ?', [toNullableFlag(promotionFlag), id]);
  }

  async assignMarketToPurchase(purchaseId: string, marketId: string | null): Promise<void> {
    await this.driver.execute('UPDATE price_records SET market_id = ? WHERE purchase_id = ?', [marketId, purchaseId]);
  }

  async reassignMarket(fromMarketId: string, toMarketId: string | null): Promise<void> {
    await this.driver.execute('UPDATE price_records SET market_id = ? WHERE market_id = ?', [toMarketId, fromMarketId]);
  }

  async delete(id: string): Promise<void> {
    await this.driver.execute('DELETE FROM price_records WHERE id = ?', [id]);
  }

  async deleteByPurchaseId(purchaseId: string): Promise<void> {
    await this.driver.execute('DELETE FROM price_records WHERE purchase_id = ?', [purchaseId]);
  }

  async deleteByPurchaseAndProduct(purchaseId: string, productId: string): Promise<void> {
    await this.driver.execute('DELETE FROM price_records WHERE purchase_id = ? AND product_id = ?', [purchaseId, productId]);
  }

  async deleteByProductId(productId: string): Promise<void> {
    await this.driver.execute('DELETE FROM price_records WHERE product_id = ?', [productId]);
  }
}

interface MarketLookupRow {
  readonly id: string;
  readonly purchase_id: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly accuracy: number;
  readonly status: string;
  readonly candidates_json: string | null;
  readonly attempts: number | null;
  readonly next_attempt_at: string;
  readonly created_at: string;
}

function parseCandidates(json: string | null): OsmPlace[] | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed) ? parsed as OsmPlace[] : null;
  } catch {
    return null;
  }
}

export class SqliteMarketLookupQueueRepository implements MarketLookupQueueRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  private fromRow(row: MarketLookupRow): MarketLookup {
    return {
      id: row.id,
      purchaseId: row.purchase_id ?? null,
      latitude: row.latitude,
      longitude: row.longitude,
      accuracy: row.accuracy,
      status: row.status as MarketLookupStatus,
      candidates: parseCandidates(row.candidates_json),
      attempts: row.attempts ?? 0,
      nextAttemptAt: row.next_attempt_at,
      createdAt: row.created_at,
    };
  }

  async getAll(): Promise<MarketLookup[]> {
    const rows = await this.driver.query<MarketLookupRow>('SELECT * FROM market_lookup_queue ORDER BY created_at ASC');
    return rows.map((row) => this.fromRow(row));
  }

  async getById(id: string): Promise<MarketLookup | null> {
    const [row] = await this.driver.query<MarketLookupRow>('SELECT * FROM market_lookup_queue WHERE id = ?', [id]);
    return row ? this.fromRow(row) : null;
  }

  async save(lookup: MarketLookup): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO market_lookup_queue (id, purchase_id, latitude, longitude, accuracy, status, candidates_json, attempts, next_attempt_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [lookup.id, lookup.purchaseId, lookup.latitude, lookup.longitude, lookup.accuracy, lookup.status,
        lookup.candidates ? JSON.stringify(lookup.candidates) : null, lookup.attempts, lookup.nextAttemptAt, lookup.createdAt],
    );
  }

  async delete(id: string): Promise<void> {
    await this.driver.execute('DELETE FROM market_lookup_queue WHERE id = ?', [id]);
  }
}
