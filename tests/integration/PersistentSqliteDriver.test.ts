const executeSql = jest.fn();
const close = jest.fn();
const enablePromise = jest.fn();
const openDatabase = jest.fn();

jest.mock('react-native-sqlite-storage', () => ({
  enablePromise,
  openDatabase,
}));

import { PersistentSqliteDriver } from '../../src/infrastructure/database/driver/PersistentSqliteDriver';

describe('PersistentSqliteDriver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    executeSql.mockResolvedValue([{ rows: { length: 0, item: () => undefined } }]);
    openDatabase.mockResolvedValue({ executeSql, close });
  });

  it('opens the stable app-private database filename and commits successful work', async () => {
    const driver = await PersistentSqliteDriver.open();

    await driver.transaction(async (transaction) => {
      await transaction.execute('INSERT INTO purchases (id) VALUES (?)', ['purchase-1']);
    });

    expect(enablePromise).toHaveBeenCalledWith(true);
    expect(openDatabase).toHaveBeenCalledWith({ name: 'yur_market.db' });
    expect(executeSql.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN IMMEDIATE TRANSACTION',
      'INSERT INTO purchases (id) VALUES (?)',
      'COMMIT',
    ]);
  });

  it('rolls back on failure without issuing destructive reset SQL', async () => {
    const driver = await PersistentSqliteDriver.open();

    await expect(driver.transaction(async () => {
      throw new Error('migration failed');
    })).rejects.toThrow('migration failed');

    const statements = executeSql.mock.calls.map(([sql]) => String(sql).toUpperCase());
    expect(statements).toEqual(['BEGIN IMMEDIATE TRANSACTION', 'ROLLBACK']);
    expect(statements.some((sql) => sql.includes('DROP') || sql.includes('DELETE'))).toBe(false);
  });
});
