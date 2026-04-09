import type { MemoryDB } from './db.js';
import type { MemoryStats } from './types.js';

export async function memoryStats(db: MemoryDB): Promise<MemoryStats> {
  const table = db.getTable();

  // Get all memories
  const allMemories = await table.query().toArray();

  // Count by category
  const byCategory: Record<string, number> = {};
  for (const memory of allMemories) {
    const cat = memory.category || 'uncategorized';
    byCategory[cat] = (byCategory[cat] || 0) + 1;
  }

  // Count by scope
  const byScope: Record<string, number> = {};
  for (const memory of allMemories) {
    const scope = memory.scope || 'unknown';
    byScope[scope] = (byScope[scope] || 0) + 1;
  }

  // Calculate total access count
  const totalAccessCount = allMemories.reduce((sum: number, m: any) => sum + m.access_count, 0);

  // Get most accessed
  const sortedByAccess = [...allMemories].sort((a, b) => b.access_count - a.access_count);
  const mostAccessed = sortedByAccess.slice(0, 5).map(m => ({
    id: m.id,
    text: m.text.slice(0, 100),
    access_count: m.access_count,
  }));

  console.error(`[memory-stats] Total: ${allMemories.length}, Categories: ${Object.keys(byCategory).length}, Scopes: ${Object.keys(byScope).length}`);

  return {
    total: allMemories.length,
    byCategory,
    byScope,
    totalAccessCount,
    mostAccessed,
  };
}
