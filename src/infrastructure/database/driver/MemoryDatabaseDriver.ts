import { DatabaseDriver } from './DatabaseDriver';

type Row = Record<string, unknown>;

export class MemoryDatabaseDriver implements DatabaseDriver {
  private tables = new Map<string, Map<string, Row>>();

  constructor(initialTables?: Map<string, Map<string, Row>>) {
    if (initialTables) {
      this.tables = this.cloneTables(initialTables);
    }
  }

  private cloneTables(source: Map<string, Map<string, Row>>): Map<string, Map<string, Row>> {
    const clone = new Map<string, Map<string, Row>>();
    for (const [tableName, rows] of source.entries()) {
      const rowClone = new Map<string, Row>();
      for (const [id, row] of rows.entries()) {
        rowClone.set(id, { ...row });
      }
      clone.set(tableName, rowClone);
    }
    return clone;
  }

  async execute(sql: string, params: unknown[] = []): Promise<void> {
    const trimmed = sql.trim().replace(/\s+/g, ' ');

    // Handle CREATE TABLE
    const createTableMatch = /^CREATE TABLE (?:IF NOT EXISTS )?([a-zA-Z0-9_]+)/i.exec(trimmed);
    if (createTableMatch) {
      const tableName = createTableMatch[1]!.toLowerCase();
      if (!this.tables.has(tableName)) {
        this.tables.set(tableName, new Map());
      }
      return;
    }

    // Handle CREATE INDEX
    if (/^CREATE INDEX/i.test(trimmed)) {
      return;
    }

    // Handle additive schema migrations used by the production SQLite driver.
    const alterTableMatch = /^ALTER TABLE ([a-zA-Z0-9_]+) ADD COLUMN ([a-zA-Z0-9_]+)(?: .+)?$/i.exec(trimmed);
    if (alterTableMatch) {
      const tableName = alterTableMatch[1]!.toLowerCase();
      const columnName = alterTableMatch[2]!.toLowerCase();
      const defaultMatch = /\bDEFAULT\s+'([^']*)'/i.exec(trimmed);
      const table = this.tables.get(tableName);
      if (!table) return;

      for (const [id, row] of table.entries()) {
        if (!(columnName in row)) {
          table.set(id, { ...row, [columnName]: defaultMatch?.[1] ?? null });
        }
      }
      return;
    }

    // Handle INSERT OR REPLACE / INSERT INTO
    const insertMatch = /^INSERT (?:OR REPLACE INTO|INTO) ([a-zA-Z0-9_]+) \(([^)]+)\) VALUES \(([^)]+)\)/i.exec(
      trimmed
    );
    if (insertMatch) {
      const tableName = insertMatch[1]!.toLowerCase();
      const columns = insertMatch[2]!.split(',').map((c) => c.trim().toLowerCase());

      let table = this.tables.get(tableName);
      if (!table) {
        table = new Map();
        this.tables.set(tableName, table);
      }

      const row: Row = {};
      columns.forEach((col, idx) => {
        row[col] = params[idx];
      });

      const primaryKey = String(row['id'] ?? row['version'] ?? Math.random().toString());
      table.set(primaryKey, row);
      return;
    }

    // Handle UPDATE table SET col1 = ?, col2 = ? WHERE id = ?
    const updateMatch = /^UPDATE ([a-zA-Z0-9_]+) SET (.+?)(?: WHERE (.+))?$/i.exec(trimmed);
    if (updateMatch) {
      const tableName = updateMatch[1]!.toLowerCase();
      const setClause = updateMatch[2]!.trim();
      const whereClause = updateMatch[3] ? updateMatch[3].trim() : null;

      const table = this.tables.get(tableName);
      if (!table) return;

      // Migration backfill: copy an existing column into a newly added column.
      const copyMatch = /^([a-zA-Z0-9_]+)\s*=\s*([a-zA-Z0-9_]+)$/i.exec(setClause);
      const nullWhereMatch = /^([a-zA-Z0-9_]+)\s+IS\s+NULL$/i.exec(whereClause ?? '');
      if (copyMatch && nullWhereMatch) {
        const destination = copyMatch[1]!.toLowerCase();
        const source = copyMatch[2]!.toLowerCase();
        const nullable = nullWhereMatch[1]!.toLowerCase();
        for (const [id, row] of table.entries()) {
          if (row[nullable] == null) table.set(id, { ...row, [destination]: row[source] });
        }
        return;
      }

      const setAssignments = setClause.split(',').map((s) => s.trim());

      for (const [id, row] of Array.from(table.entries())) {
        if (this.matchesWhere(row, whereClause, params, setAssignments.length)) {
          const updatedRow = { ...row };
          let pIdx = 0;
          for (const assign of setAssignments) {
            const col = assign.split('=')[0]!.trim().toLowerCase();
            updatedRow[col] = params[pIdx++];
          }
          table.set(id, updatedRow);
        }
      }
      return;
    }

    // Handle DELETE FROM table WHERE ...
    const deleteMatch = /^DELETE FROM ([a-zA-Z0-9_]+)(?: WHERE (.+))?$/i.exec(trimmed);
    if (deleteMatch) {
      const tableName = deleteMatch[1]!.toLowerCase();
      const whereClause = deleteMatch[2] ? deleteMatch[2].trim() : null;

      const table = this.tables.get(tableName);
      if (!table) return;

      if (!whereClause) {
        table.clear();
        return;
      }

      for (const [id, row] of Array.from(table.entries())) {
        if (this.matchesWhere(row, whereClause, params, 0)) {
          table.delete(id);
        }
      }
      return;
    }
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const trimmed = sql.trim().replace(/\s+/g, ' ');

    const selectMatch = /^SELECT (.+?) FROM ([a-zA-Z0-9_]+)(?: WHERE (.+?))?(?: ORDER BY (.+?))?$/i.exec(
      trimmed
    );

    if (selectMatch) {
      const tableName = selectMatch[2]!.toLowerCase();
      const whereClause = selectMatch[3] ? selectMatch[3].trim() : null;
      const orderByClause = selectMatch[4] ? selectMatch[4].trim() : null;

      const table = this.tables.get(tableName);
      if (!table) return [];

      let rows = Array.from(table.values()).filter((row) =>
        this.matchesWhere(row, whereClause, params, 0)
      );

      if (orderByClause) {
        const parts = orderByClause.split(/\s+/);
        const col = parts[0]!.toLowerCase();
        const desc = parts.length > 1 && parts[1]!.toUpperCase() === 'DESC';

        rows.sort((a, b) => {
          const valA = String(a[col] ?? '');
          const valB = String(b[col] ?? '');
          const cmp = valA.localeCompare(valB);
          return desc ? -cmp : cmp;
        });
      }

      return rows as unknown as T[];
    }

    return [];
  }

  private matchesWhere(
    row: Row,
    whereClause: string | null,
    params: unknown[],
    paramOffset: number
  ): boolean {
    if (!whereClause) return true;

    const conditions = whereClause.split(/\s+AND\s+/i);
    let pIdx = paramOffset;

    for (const cond of conditions) {
      const eqMatch = /^([a-zA-Z0-9_]+)\s*=\s*\?$/i.exec(cond.trim());
      if (eqMatch) {
        const col = eqMatch[1]!.toLowerCase();
        const expected = params[pIdx++];
        if (row[col] !== expected) return false;
        continue;
      }

      const inMatch = /^([a-zA-Z0-9_]+)\s+IN\s*\(([^)]+)\)$/i.exec(cond.trim());
      if (inMatch) {
        const col = inMatch[1]!.toLowerCase();
        const placeholders = inMatch[2]!.split(',').map((p) => p.trim());
        const inValues = placeholders.map(() => params[pIdx++]);
        if (!inValues.includes(row[col])) return false;
        continue;
      }
    }

    return true;
  }

  async transaction<T>(action: (driver: DatabaseDriver) => Promise<T>): Promise<T> {
    const backupSnapshot = this.cloneTables(this.tables);
    try {
      const result = await action(this);
      return result;
    } catch (err) {
      this.tables = backupSnapshot;
      throw err;
    }
  }

  async close(): Promise<void> {
    this.tables.clear();
  }
}
