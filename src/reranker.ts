import type { SearchResult } from './types.js';

interface RerankOptions {
  results: SearchResult[];
  queryVector: number[];
  rrfWeight?: number;
  cosineWeight?: number;
  importanceWeight?: number;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dotProduct / denom;
}

export function rerankResults(options: RerankOptions): SearchResult[] {
  const {
    results,
    queryVector,
    rrfWeight = 0.5,
    cosineWeight = 0.3,
    importanceWeight = 0.2,
  } = options;

  if (results.length === 0) return results;

  // Normalize RRF scores to [0, 1]
  const maxRrf = Math.max(...results.map(r => r.score));
  const minRrf = Math.min(...results.map(r => r.score));
  const rrfRange = maxRrf - minRrf || 1;

  const reranked = results.map(result => {
    const normalizedRrf = (result.score - minRrf) / rrfRange;
    const cosine = cosineSimilarity(queryVector, result.memory.vector);
    // cosine is [-1, 1], normalize to [0, 1]
    const normalizedCosine = (cosine + 1) / 2;
    const normalizedImportance = result.memory.importance / 10;

    const refinedScore =
      rrfWeight * normalizedRrf +
      cosineWeight * normalizedCosine +
      importanceWeight * normalizedImportance;

    return {
      ...result,
      score: Math.round(refinedScore * 10000) / 10000,
    };
  });

  return reranked.sort((a, b) => b.score - a.score);
}
