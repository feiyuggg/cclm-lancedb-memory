import type { MemoryDB } from './db.js';
import type { Memory } from './types.js';

interface ListOptions {
  limit?: number;
  offset?: number;
  category?: string;
  scope?: string;
  project_path?: string;
  sortBy?: 'created_at' | 'updated_at' | 'importance' | 'access_count';
  sortOrder?: 'asc' | 'desc';
}

export async function memoryList(
  options: ListOptions,
  db: MemoryDB
): Promise<{ memories: Memory[]; total: number }> {
  const {
    limit = 20,
    offset = 0,
    category,
    scope,
    project_path,
    sortBy = 'updated_at',
    sortOrder = 'desc',
  } = options;

  const table = db.getTable();

  // Build filter
  const filters: string[] = [];
  if (category) filters.push(`category = "${category}"`);
  if (scope) filters.push(`scope = "${scope}"`);
  const filter = filters.length > 0 ? filters.join(' AND ') : undefined;

  // Query with filter
  let query = table.query();
  if (filter) {
    query = query.where(filter);
  }

  // Get total count
  let allResults = await query.toArray();

  // Cross-project filtering
  if (project_path) {
    allResults = allResults.filter((m: any) => {
      if (m.scope === 'global') return true;
      if (m.project_path === project_path) return true;
      if (m.shared_projects) {
        try {
          const shared: string[] = JSON.parse(m.shared_projects);
          return shared.includes(project_path);
        } catch {
          return false;
        }
      }
      return false;
    });
  }

  const total = allResults.length;

  // Sort
  const sorted = allResults.sort((a: any, b: any) => {
    const aVal = a[sortBy];
    const bVal = b[sortBy];

    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
    }

    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return sortOrder === 'asc'
        ? aVal.localeCompare(bVal)
        : bVal.localeCompare(aVal);
    }

    return 0;
  });

  // Paginate
  const memories = sorted.slice(offset, offset + limit);

  console.error(`[memory-list] Listed ${memories.length}/${total} memories (offset: ${offset}, limit: ${limit})`);

  return { memories, total };
}
