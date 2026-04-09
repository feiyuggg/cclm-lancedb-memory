import * as lancedb from '@lancedb/lancedb';
import type { Config } from './config.js';
import type { Memory } from './types.js';

export class MemoryDB {
  private db: lancedb.Connection | null = null;
  private table: lancedb.Table | null = null;
  private config: Config;

  constructor(config: Config) {
    this.config = config;
  }

  async connect(): Promise<void> {
    try {
      this.db = await lancedb.connect(this.config.dbPath);
      console.error('[db] Connected to LanceDB at', this.config.dbPath);
    } catch (error) {
      console.error('[db] Failed to connect:', error);
      throw error;
    }
  }

  async initTable(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    const tableNames = await this.db.tableNames();

    if (tableNames.includes('memories')) {
      this.table = await this.db.openTable('memories');
      console.error('[db] Opened existing memories table');
    } else {
      // Create with sentinel row to define schema
      const sentinel: Memory = {
        id: '00000000-0000-0000-0000-000000000000',
        text: '__sentinel__',
        vector: new Array(this.config.embeddingDimension).fill(0),
        category: 'system',
        importance: 1,
        scope: 'global',
        project_path: '',
        shared_projects: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        access_count: 0,
        last_accessed: new Date().toISOString(),
      };

      this.table = await this.db.createTable('memories', [sentinel]);

      // Delete sentinel
      await this.table.delete('id = "00000000-0000-0000-0000-000000000000"');

      // Create FTS index
      await this.table.createIndex('text', { config: lancedb.Index.fts() });

      console.error('[db] Created memories table with FTS index');
    }
  }

  getTable(): lancedb.Table {
    if (!this.table) throw new Error('Table not initialized');
    return this.table;
  }

  async close(): Promise<void> {
    // LanceDB connections auto-close
    this.db = null;
    this.table = null;
  }
}
