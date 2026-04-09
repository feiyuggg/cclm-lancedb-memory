import type { MemoryDB } from './db.js';

interface ForgetOptions {
  id?: string;
  query?: string;
  confirm?: boolean;
}

export async function memoryForget(
  options: ForgetOptions,
  db: MemoryDB
): Promise<{ deleted: number; message: string }> {
  const { id, query, confirm = false } = options;

  if (!id && !query) {
    throw new Error('Must provide either id or query');
  }

  if (!confirm) {
    throw new Error('Must set confirm=true to delete memories');
  }

  const table = db.getTable();

  if (id) {
    // Delete by ID
    await table.delete(`id = "${id}"`);
    console.error(`[memory-forget] Deleted memory ${id.slice(0, 8)}`);
    return {
      deleted: 1,
      message: `Memory ${id.slice(0, 8)}... deleted`,
    };
  } else {
    // Delete by query (search first)
    const results = await table.search(query!, 'fts').limit(100).toArray();

    if (results.length === 0) {
      return {
        deleted: 0,
        message: 'No memories found matching query',
      };
    }

    // Delete all matching
    const ids = results.map((r: any) => r.id);
    for (const memId of ids) {
      await table.delete(`id = "${memId}"`);
    }

    console.error(`[memory-forget] Deleted ${ids.length} memories matching: ${query!.slice(0, 50)}`);

    return {
      deleted: ids.length,
      message: `Deleted ${ids.length} memories matching query`,
    };
  }
}
