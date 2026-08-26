import { BackupData } from '../../core/domain/backup/BackupTypes';
import { validateBackupData } from '../../core/domain/backup/BackupValidator';
import { InvalidBackupFormatError } from '../../core/errors/DomainErrors';

export class JsonBackupImporter {
  parseAndValidate(jsonString: string): BackupData {
    if (!jsonString || typeof jsonString !== 'string') {
      throw new InvalidBackupFormatError('Backup content must be a non-empty string.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Invalid JSON';
      throw new InvalidBackupFormatError(`Failed to parse JSON backup: ${msg}`);
    }

    return validateBackupData(parsed);
  }
}
