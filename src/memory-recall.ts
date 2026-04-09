import type { EmbeddingClient } from './embedding.js';
import type { MemoryDB } from './db.js';
import type { Memory, SearchResult } from './types.js';

interface RecallOptions {
  query: string;
  limit?: number;
  category?: string;
  scope?: string;
  project_path?: string;
  rerank?: boolean;
}

// Reciprocal Rank Fusion
function rrfMerge(
  vectorResults: Array<{ memory: Memory; _distance: number }>,
  ftsResults: Array<{ memory: Memory; score: number }>,
  k = 60
): SearchResult[] {
  const scores = new Map<string, { memory: Memory; score: number }>();

  // Vector results (lower distance = better)
  vectorResults.forEach((result, rank) => {
    const rrfScore = 1 / (k + rank + 1);
    scores.set(result.memory.id, {
      memory: result.memory,
      score: rrfScore * 0.7, // vector weight
    });
  });

  // FTS results (higher score = better)
  ftsResults.forEach((result, rank) => {
    const rrfScore = 1 / (k + rank + 1);
    const existing = scores.get(result.memory.id);
    if (existing) {
      existing.score += rrfScore * 0.3; // BM25 weight
    } else {
      scores.set(result.memory.id, {
        memory: result.memory,
        score: rrfScore * 0.3,
      });
    }
  });

  return Array.from(scores.values()).sort((a, b) => b.score - a.score);
}

export async function memoryRecall(
  options: RecallOptions,
  embeddingClient: EmbeddingClient,
  db: MemoryDB
): Promise<SearchResult[]> {
  const { query, limit = 5, category, scope, project_path, rerank = false } = options;

  if (!query || query.trim().length === 0) {
    throw new Error('Query cannot be empty');
  }

  const table = db.getTable();

  // Generate query embedding
  const queryVector = await embeddingClient.embed(query);

  // Build filter (exclude project_path — handled post-query for cross-project)
  let filter = '';
  const filters: string[] = [];
  if (category) filters.push(`category = "${category}"`);
  if (scope) filters.push(`scope = "${scope}"`);
  if (filters.length > 0) filter = filters.join(' AND ');

  // Fetch more results to allow post-query filtering
  const fetchLimit = project_path ? limit * 4 : limit * 2;

  // Vector search
  let vectorQuery = table.search(queryVector).limit(fetchLimit);
  if (filter) vectorQuery = vectorQuery.where(filter);
  const vectorResults = await vectorQuery.toArray();

  // FTS search
  let ftsQuery = table.search(query, 'fts').limit(fetchLimit);
  if (filter) ftsQuery = ftsQuery.where(filter);
  const ftsResults = await ftsQuery.toArray();

  // Merge with RRF
  let merged = rrfMerge(
    vectorResults.map((r: any) => ({ memory: r as Memory, _distance: r._distance as number })),
    ftsResults.map((r: any) => ({ memory: r as Memory, score: (r as any).score || 0 }))
  );

  // Cross-project filtering: keep memories visible to the given project_path
  if (project_path) {
    merged = merged.filter(({ memory }) => {
      // Global memories are always visible
      if (memory.scope === 'global') return true;
      // Same project
      if (memory.project_path === project_path) return true;
      // Shared to this project
      if (memory.shared_projects) {
        try {
          const shared: string[] = JSON.parse(memory.shared_projects as string);
          return shared.includes(project_path);
        } catch {
          return false;
        }
      }
      return false;
    });
  }

  // Reranker (Feature 2 integration point)
  if (rerank && merged.length > 0) {
    const { rerankResults } = await import('./reranker.js');
    merged = rerankResults({ results: merged, queryVector });
  }

  // Update access stats
  const topResults = merged.slice(0, limit);
  const now = new Date().toISOString();
  for (const result of topResults) {
    await table.update({
      where: `id = "${result.memory.id}"`,
      values: {
        access_count: result.memory.access_count + 1,
        last_accessed: now,
      },
    });
  }

  console.error(`[memory-recall] Found ${topResults.length} results for query: ${query.slice(0, 50)}`);

  return topResults;
}
