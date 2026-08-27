import { DatabaseDriver } from './DatabaseDriver';

type SqlResultSet = {
  readonly rows: {
    readonly length: number;
    item(index: number): unknown;
  };
};

type SqliteDatabase = {
  executeSql(statement: string, params?: unknown[]): Promise<readonly SqlResultSet[]>;
  close(): Promise<void>;
};

type SqliteModule = {
  enablePromise(enabled: boolean): void;
  openDatabase(params: { readonly name: string }): Promise<SqliteDatabase>;
};

/**
 * Android/iOS SQLite driver backed by the app-private `yur_market.db` file.
 * Android preserves this file when an APK with the same applicationId is updated.
 */
export class PersistentSqliteDriver implements DatabaseDriver {
  private transactionDepth = 0;

  private constructor(private readonly database: SqliteDatabase) {}

  static async open(): Promise<PersistentSqliteDriver> {
    // Keep the native module out of the Node/Jest module graph. Tests inject the
    // in-memory driver while Android and iOS resolve this native dependency.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite = require('react-native-sqlite-storage') as SqliteModule;
    sqlite.enablePromise(true);
    const database = await sqlite.openDatabase({ name: 'yur_market.db' });
    return new PersistentSqliteDriver(database);
  }

  async execute(sql: string, params: unknown[] = []): Promise<void> {
    await this.database.executeSql(sql, params);
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const [result] = await this.database.executeSql(sql, params);
    if (!result) return [];

    const rows: T[] = [];
    for (let index = 0; index < result.rows.length; index += 1) {
      rows.push(result.rows.item(index) as T);
    }
    return rows;
  }

  async transaction<T>(action: (driver: DatabaseDriver) => Promise<T>): Promise<T> {
    if (this.transactionDepth > 0) return action(this);

    await this.execute('BEGIN IMMEDIATE TRANSACTION');
    this.transactionDepth += 1;
    try {
      const result = await action(this);
      await this.execute('COMMIT');
      return result;
    } catch (error) {
      try {
        await this.execute('ROLLBACK');
      } catch {
        // The original migration/use-case error is more actionable.
      }
      throw error;
    } finally {
      this.transactionDepth -= 1;
    }
  }

  async close(): Promise<void> {
    await this.database.close();
  }
}
