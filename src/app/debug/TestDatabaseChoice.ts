import { DATABASE_FILES, DatabaseFile } from '../../infrastructure/database/driver/PersistentSqliteDriver';

/** The part of AsyncStorage this needs; injected so it can be tested without the native module. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const USE_TEST_DATABASE_KEY = '@yur-market/debug/use-test-database';
const RESET_TEST_DATABASE_KEY = '@yur-market/debug/reset-test-database';

export interface DatabaseChoice {
  readonly file: DatabaseFile;
  readonly isTest: boolean;
  /** Delete the test database before opening it (then refill it with the sample data). */
  readonly resetTestDatabase: boolean;
}

/**
 * Which database file the app opens. The test database is a debug-build tool:
 * a release build always opens the user's database, whatever is stored.
 */
export async function readDatabaseChoice(store: KeyValueStore, isDebugBuild: boolean): Promise<DatabaseChoice> {
  if (!isDebugBuild) return { file: DATABASE_FILES.main, isTest: false, resetTestDatabase: false };
  const [useTest, reset] = await Promise.all([store.getItem(USE_TEST_DATABASE_KEY), store.getItem(RESET_TEST_DATABASE_KEY)]);
  const isTest = useTest === 'true';
  return { file: isTest ? DATABASE_FILES.test : DATABASE_FILES.main, isTest, resetTestDatabase: isTest && reset === 'true' };
}

export async function setTestDatabaseEnabled(store: KeyValueStore, enabled: boolean): Promise<void> {
  await store.setItem(USE_TEST_DATABASE_KEY, String(enabled));
}

/** Asks for a fresh test database on the next start. */
export async function requestTestDatabaseReset(store: KeyValueStore): Promise<void> {
  await store.setItem(RESET_TEST_DATABASE_KEY, 'true');
}

export async function clearTestDatabaseReset(store: KeyValueStore): Promise<void> {
  await store.removeItem(RESET_TEST_DATABASE_KEY);
}
