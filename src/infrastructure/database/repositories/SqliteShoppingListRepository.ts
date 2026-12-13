import { ShoppingList, ShoppingListItem, ShoppingListStatus } from '../../../core/domain/entities';
import { ShoppingListRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../driver/DatabaseDriver';

interface ShoppingListRow {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly base_list_id: string | null;
  readonly times_used: number | null;
  readonly last_used_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

interface ShoppingListItemRow {
  readonly id: string;
  readonly list_id: string;
  readonly product_id: string;
  readonly quantity: number;
  readonly position: number;
  readonly created_at: string;
}

const itemFromRow = (row: ShoppingListItemRow): ShoppingListItem => ({
  id: row.id, listId: row.list_id, productId: row.product_id, quantity: row.quantity, position: row.position, createdAt: row.created_at,
});

const listFromRow = (row: ShoppingListRow, items: ShoppingListItem[]): ShoppingList => ({
  id: row.id,
  name: row.name,
  status: row.status as ShoppingListStatus,
  baseListId: row.base_list_id ?? null,
  timesUsed: row.times_used ?? 0,
  lastUsedAt: row.last_used_at ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  items: [...items].sort((a, b) => a.position - b.position),
});

export class SqliteShoppingListRepository implements ShoppingListRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async getAll(): Promise<ShoppingList[]> {
    const rows = await this.driver.query<ShoppingListRow>('SELECT * FROM shopping_lists ORDER BY updated_at DESC');
    const itemRows = await this.driver.query<ShoppingListItemRow>('SELECT * FROM shopping_list_items');
    const itemsByList = new Map<string, ShoppingListItem[]>();
    for (const itemRow of itemRows) {
      const items = itemsByList.get(itemRow.list_id) ?? [];
      items.push(itemFromRow(itemRow));
      itemsByList.set(itemRow.list_id, items);
    }
    return rows.map((row) => listFromRow(row, itemsByList.get(row.id) ?? []));
  }

  async getById(id: string): Promise<ShoppingList | null> {
    const [row] = await this.driver.query<ShoppingListRow>('SELECT * FROM shopping_lists WHERE id = ?', [id]);
    if (!row) return null;
    const items = await this.driver.query<ShoppingListItemRow>('SELECT * FROM shopping_list_items WHERE list_id = ?', [id]);
    return listFromRow(row, items.map(itemFromRow));
  }

  async save(list: ShoppingList): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute(
        `INSERT OR REPLACE INTO shopping_lists (id, name, status, base_list_id, times_used, last_used_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [list.id, list.name, list.status, list.baseListId, list.timesUsed, list.lastUsedAt, list.createdAt, list.updatedAt],
      );
      await transaction.execute('DELETE FROM shopping_list_items WHERE list_id = ?', [list.id]);
      for (const item of list.items) {
        await transaction.execute(
          'INSERT OR REPLACE INTO shopping_list_items (id, list_id, product_id, quantity, position, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [item.id, list.id, item.productId, item.quantity, item.position, item.createdAt],
        );
      }
    });
  }

  async delete(id: string): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute('DELETE FROM shopping_list_items WHERE list_id = ?', [id]);
      await transaction.execute('DELETE FROM shopping_lists WHERE id = ?', [id]);
    });
  }
}
