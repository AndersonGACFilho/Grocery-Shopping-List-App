/**
 * DatabaseDriver interface providing raw execution, queries, and atomic transaction support.
 */
export interface DatabaseDriver {
  /**
   * Executes a statement without returning rows (INSERT, UPDATE, DELETE, CREATE TABLE, etc.).
   */
  execute(sql: string, params?: unknown[]): Promise<void>;

  /**
   * Executes a query returning typed rows.
   */
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;

  /**
   * Executes an atomic database transaction. Automatically rolls back if an error is thrown.
   */
  transaction<T>(action: (driver: DatabaseDriver) => Promise<T>): Promise<T>;

  /**
   * Closes the database connection.
   */
  close(): Promise<void>;
}
