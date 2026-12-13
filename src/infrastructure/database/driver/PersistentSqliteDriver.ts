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
  deleteDatabase(params: { readonly name: string }): Promise<void>;
};

/** The app-private database files: the user's data and, in debug builds, the test database. */
export const DATABASE_FILES = {
  main: 'yur_market.db',
  test: 'yur_market_test.db',
} as const;

export type DatabaseFile = (typeof DATABASE_FILES)[keyof typeof DATABASE_FILES];

function loadSqlite(): SqliteModule {
  // Keep the native module out of the Node/Jest module graph. Tests inject the
  // in-memory driver while Android and iOS resolve this native dependency.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sqlite = require('react-native-sqlite-storage') as SqliteModule;
  sqlite.enablePromise(true);
  return sqlite;
}

/**
 * Android/iOS SQLite driver backed by the app-private `yur_market.db` file.
 * Android preserves this file when an APK with the same applicationId is updated.
 */
export class PersistentSqliteDriver implements DatabaseDriver {
  private transactionDepth = 0;

  private constructor(private readonly database: SqliteDatabase) {}

  static async open(name: DatabaseFile = DATABASE_FILES.main): Promise<PersistentSqliteDriver> {
    const database = await loadSqlite().openDatabase({ name });
    return new PersistentSqliteDriver(database);
  }

  /** Deletes a database file. Only the test database is ever deleted. */
  static async deleteTestDatabase(): Promise<void> {
    await loadSqlite().deleteDatabase({ name: DATABASE_FILES.test }).catch(() => undefined);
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
