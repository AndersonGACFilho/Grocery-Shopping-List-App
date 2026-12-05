import { SettingsRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../driver/DatabaseDriver';

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly driver: DatabaseDriver) {}

  async get(key: string): Promise<string | null> {
    const [row] = await this.driver.query<{ id: string; value: string }>('SELECT * FROM app_settings WHERE id = ?', [key]);
    return row?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    await this.driver.execute('INSERT OR REPLACE INTO app_settings (id, value) VALUES (?, ?)', [key, value]);
  }

  async remove(key: string): Promise<void> {
    await this.driver.execute('DELETE FROM app_settings WHERE id = ?', [key]);
  }
}
