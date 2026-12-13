import {
  KeyValueStore,
  clearTestDatabaseReset,
  readDatabaseChoice,
  requestTestDatabaseReset,
  setTestDatabaseEnabled,
} from '../../../src/app/debug/TestDatabaseChoice';

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

describe('test database choice', () => {
  it("opens the user's database by default", async () => {
    expect(await readDatabaseChoice(memoryStore(), true)).toEqual({ file: 'yur_market.db', isTest: false, resetTestDatabase: false });
  });

  it('opens the test database once enabled, and asks for a reset only once', async () => {
    const store = memoryStore();
    await setTestDatabaseEnabled(store, true);
    expect(await readDatabaseChoice(store, true)).toEqual({ file: 'yur_market_test.db', isTest: true, resetTestDatabase: false });

    await requestTestDatabaseReset(store);
    expect((await readDatabaseChoice(store, true)).resetTestDatabase).toBe(true);
    await clearTestDatabaseReset(store);
    expect((await readDatabaseChoice(store, true)).resetTestDatabase).toBe(false);

    await setTestDatabaseEnabled(store, false);
    expect((await readDatabaseChoice(store, true)).file).toBe('yur_market.db');
  });

  it("never opens the test database or resets anything in a release build", async () => {
    const store = memoryStore();
    await setTestDatabaseEnabled(store, true);
    await requestTestDatabaseReset(store);
    expect(await readDatabaseChoice(store, false)).toEqual({ file: 'yur_market.db', isTest: false, resetTestDatabase: false });
  });

  it('does not reset the test database while the user database is in use', async () => {
    const store = memoryStore();
    await requestTestDatabaseReset(store);
    expect((await readDatabaseChoice(store, true)).resetTestDatabase).toBe(false);
  });
});
