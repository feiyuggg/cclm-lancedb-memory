import { randomUUID } from 'crypto';
import type { EmbeddingClient } from './embedding.js';
import type { MemoryDB } from './db.js';
import type { Memory, MemoryInput } from './types.js';

export async function memoryStore(
  input: MemoryInput,
  embeddingClient: EmbeddingClient,
  db: MemoryDB
): Promise<{ id: string; message: string }> {
  const { text, category, importance = 5, scope = 'project', shared_projects } = input;

  if (!text || text.trim().length === 0) {
    throw new Error('Memory text cannot be empty');
  }

  if (importance < 1 || importance > 10) {
    throw new Error('Importance must be between 1 and 10');
  }

  // Generate embedding
  const vector = await embeddingClient.embed(text);

  // Create memory record
  const now = new Date().toISOString();
  const memory: Memory = {
    id: randomUUID(),
    text: text.trim(),
    vector,
    category: category?.trim() || undefined,
    importance,
    scope,
    project_path: scope === 'project' ? process.cwd() : undefined,
    shared_projects: shared_projects?.length ? JSON.stringify(shared_projects) : undefined,
    created_at: now,
    updated_at: now,
    access_count: 0,
    last_accessed: now,
  };

  // Insert into DB
  const table = db.getTable();
  await table.add([memory]);

  console.error(`[memory-store] Stored memory ${memory.id.slice(0, 8)}`);

  return {
    id: memory.id,
    message: `Memory stored successfully (ID: ${memory.id.slice(0, 8)}...)`,
  };
}
