export interface Memory {
  id: string;
  text: string;
  vector: number[];
  category?: string;
  importance: number;
  scope: string;
  project_path?: string;
  shared_projects?: string;   // JSON-encoded string[] for cross-project sharing
  created_at: string;
  updated_at: string;
  access_count: number;
  last_accessed: string;
  [key: string]: unknown;
}

export interface MemoryInput {
  text: string;
  category?: string;
  importance?: number;
  scope?: string;
  shared_projects?: string[];
}

export interface SearchResult {
  memory: Memory;
  score: number;
  _distance?: number;
}

export interface MemoryStats {
  total: number;
  byCategory: Record<string, number>;
  byScope: Record<string, number>;
  totalAccessCount: number;
  mostAccessed: Array<{
    id: string;
    text: string;
    access_count: number;
  }>;
}
