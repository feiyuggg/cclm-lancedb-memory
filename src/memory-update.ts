import type { EmbeddingClient } from './embedding.js';
import type { MemoryDB } from './db.js';

interface UpdateOptions {
  id: string;
  text?: string;
  importance?: number;
  category?: string;
  shared_projects?: string[];
}

export async function memoryUpdate(
  options: UpdateOptions,
  embeddingClient: EmbeddingClient,
  db: MemoryDB
): Promise<{ message: string; updated: string[] }> {
  const { id, text, importance, category, shared_projects } = options;

  if (!id) {
    throw new Error('Memory ID is required');
  }

  if (importance !== undefined && (importance < 1 || importance > 10)) {
    throw new Error('Importance must be between 1 and 10');
  }

  const table = db.getTable();

  // Check if memory exists
  const existing = await table.query().where(`id = "${id}"`).limit(1).toArray();
  if (existing.length === 0) {
    throw new Error(`Memory ${id.slice(0, 8)}... not found`);
  }

  const updates: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  const updatedFields: string[] = [];

  if (text !== undefined) {
    const vector = await embeddingClient.embed(text);
    updates.text = text.trim();
    updates.vector = vector;
    updatedFields.push('text', 'vector');
  }

  if (importance !== undefined) {
    updates.importance = importance;
    updatedFields.push('importance');
  }

  if (category !== undefined) {
    updates.category = category.trim() || undefined;
    updatedFields.push('category');
  }

  if (shared_projects !== undefined) {
    updates.shared_projects = shared_projects.length ? JSON.stringify(shared_projects) : undefined;
    updatedFields.push('shared_projects');
  }

  await table.update({
    where: `id = "${id}"`,
    values: updates,
  });

  console.error(`[memory-update] Updated memory ${id.slice(0, 8)}: ${updatedFields.join(', ')}`);

  return {
    message: `Memory ${id.slice(0, 8)}... updated`,
    updated: updatedFields,
  };
}
