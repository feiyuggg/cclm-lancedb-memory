export interface Config {
  embeddingApiKey: string;
  embeddingBaseURL: string;
  embeddingModel: string;
  embeddingDimension: number;
  dbPath: string;
  transport: 'stdio' | 'http';
  httpPort: number;
  httpHost: string;
}

export function loadConfig(): Config {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '~';
  const transport = process.env.CCLM_TRANSPORT === 'http' ? 'http' : 'stdio';

  return {
    embeddingApiKey: process.env.EMBEDDING_API_KEY || 'ollama',
    embeddingBaseURL: process.env.EMBEDDING_BASE_URL || 'http://localhost:11434/v1',
    embeddingModel: process.env.EMBEDDING_MODEL || 'qwen3-embedding:4b',
    embeddingDimension: parseInt(process.env.EMBEDDING_DIMENSION || '2560', 10),
    dbPath: process.env.CCLM_DB_PATH || `${homeDir}/.claude/memory/lancedb`,
    transport,
    httpPort: parseInt(process.env.CCLM_PORT || '3100', 10),
    httpHost: process.env.CCLM_HOST || '0.0.0.0',
  };
}
