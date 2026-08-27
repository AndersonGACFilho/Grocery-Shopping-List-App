import {
  BackupData,
  CURRENT_BACKUP_SCHEMA_VERSION,
} from './BackupTypes';
import {
  InvalidBackupFormatError,
  UnsupportedBackupVersionError,
} from '../../errors/DomainErrors';
import { isValidUuid } from '../../uuid/uuid';
import { CURRENCY_METADATA, DEFAULT_CURRENCY } from '../../money/Money';

/**
 * Validates parsed JSON backup structure, schema version, and required fields.
 */
export function validateBackupData(data: unknown): BackupData {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new InvalidBackupFormatError('Root backup element must be an object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj['schemaVersion'] !== 'number') {
    throw new InvalidBackupFormatError("Missing or invalid 'schemaVersion' number.");
  }

  if (obj['schemaVersion'] > CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new UnsupportedBackupVersionError(obj['schemaVersion'], CURRENT_BACKUP_SCHEMA_VERSION);
  }

  if (!Array.isArray(obj['categories'])) {
    throw new InvalidBackupFormatError("Missing or invalid 'categories' array.");
  }

  if (!Array.isArray(obj['products'])) {
    throw new InvalidBackupFormatError("Missing or invalid 'products' array.");
  }

  if (!Array.isArray(obj['purchases'])) {
    throw new InvalidBackupFormatError("Missing or invalid 'purchases' array.");
  }

  // Validate purchases structure
  for (let i = 0; i < obj['purchases'].length; i++) {
    const p = obj['purchases'][i];
    if (!p || typeof p !== 'object') {
      throw new InvalidBackupFormatError(`Purchase at index ${i} is not a valid object.`);
    }
    if (typeof p.id !== 'string' || !isValidUuid(p.id)) {
      throw new InvalidBackupFormatError(`Purchase at index ${i} has invalid UUID: '${p.id}'.`);
    }
    if (typeof p.purchaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.purchaseDate)) {
      throw new InvalidBackupFormatError(
        `Purchase ${p.id} has invalid purchaseDate '${p.purchaseDate}'. Expected YYYY-MM-DD.`
      );
    }
    if (!Array.isArray(p.items)) {
      throw new InvalidBackupFormatError(`Purchase ${p.id} is missing 'items' array.`);
    }
    if (p.currencyCode !== undefined && !Object.prototype.hasOwnProperty.call(CURRENCY_METADATA, p.currencyCode)) {
      throw new InvalidBackupFormatError(`Purchase ${p.id} has unsupported currency '${p.currencyCode}'.`);
    }
  }

  // Backups created before schema v2 were BRL-only. Normalize them at the
  // boundary so the rest of the application can rely on an explicit currency.
  const normalized = {
    ...obj,
    purchases: (obj['purchases'] as Array<Record<string, unknown>>).map((purchase) => ({
      ...purchase,
      currencyCode: purchase.currencyCode ?? DEFAULT_CURRENCY,
    })),
  };
  return normalized as unknown as BackupData;
}
