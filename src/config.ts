export interface Config {
  embeddingApiKey: string;
  embeddingBaseURL: string;
  embeddingModel: string;
  embeddingDimension: number;
  dbPath: string;
}

export function loadConfig(): Config {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '~';

  return {
    embeddingApiKey: process.env.EMBEDDING_API_KEY || 'ollama',
    embeddingBaseURL: process.env.EMBEDDING_BASE_URL || 'http://localhost:11434/v1',
    embeddingModel: process.env.EMBEDDING_MODEL || 'qwen3-embedding:4b',
    embeddingDimension: parseInt(process.env.EMBEDDING_DIMENSION || '2560', 10),
    dbPath: process.env.CCLM_DB_PATH || `${homeDir}/.claude/memory/lancedb`,
  };
}
