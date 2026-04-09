import type { MemoryDB } from './db.js';

interface DecayOptions {
  action: 'analyze' | 'purge';
  threshold?: number;
  halfLifeDays?: number;
  shapeK?: number;
  dryRun?: boolean;
}

interface DecayedMemory {
  id: string;
  text: string;
  decay_score: number;
  access_count: number;
  days_since_access: number;
  importance: number;
}

interface DecayResult {
  analyzed: number;
  decayed: DecayedMemory[];
  purged: number;
  message: string;
}

// Weibull survival function: S(t) = exp(-(t/λ)^k)
function weibullSurvival(t: number, lambda: number, k: number): number {
  if (t <= 0) return 1;
  return Math.exp(-Math.pow(t / lambda, k));
}

// Calculate decay score: higher = more relevant, lower = decayed
function calculateDecayScore(
  importance: number,
  accessCount: number,
  daysSinceAccess: number,
  lambda: number,
  k: number
): number {
  const timeFactor = weibullSurvival(daysSinceAccess, lambda, k);
  const accessBoost = Math.log2(accessCount + 1) / 10; // diminishing returns
  const importanceWeight = importance / 10;
  return Math.min(1, timeFactor * importanceWeight + accessBoost);
}

export async function memoryDecay(
  options: DecayOptions,
  db: MemoryDB
): Promise<DecayResult> {
  const {
    action,
    threshold = 0.1,
    halfLifeDays = 30,
    shapeK = 2,
    dryRun = false,
  } = options;

  const table = db.getTable();
  const allMemories = await table.query().toArray();
  const now = Date.now();

  const decayed: DecayedMemory[] = [];

  for (const memory of allMemories) {
    const lastAccessed = new Date(memory.last_accessed).getTime();
    const daysSinceAccess = Math.max(0, (now - lastAccessed) / (1000 * 60 * 60 * 24));
    const decayScore = calculateDecayScore(
      memory.importance,
      memory.access_count,
      daysSinceAccess,
      halfLifeDays,
      shapeK
    );

    if (decayScore < threshold) {
      decayed.push({
        id: memory.id,
        text: memory.text.slice(0, 100),
        decay_score: Math.round(decayScore * 1000) / 1000,
        access_count: memory.access_count,
        days_since_access: Math.round(daysSinceAccess * 10) / 10,
        importance: memory.importance,
      });
    }
  }

  // Sort by decay score ascending (most decayed first)
  decayed.sort((a, b) => a.decay_score - b.decay_score);

  let purged = 0;
  if (action === 'purge' && !dryRun) {
    for (const item of decayed) {
      await table.delete(`id = "${item.id}"`);
      purged++;
    }
  }

  const actionLabel = action === 'purge' && !dryRun ? 'purged' : 'identified';
  console.error(`[memory-decay] Analyzed ${allMemories.length}, ${actionLabel} ${decayed.length} decayed memories`);

  return {
    analyzed: allMemories.length,
    decayed,
    purged,
    message: action === 'analyze'
      ? `Analyzed ${allMemories.length} memories, ${decayed.length} below threshold ${threshold}`
      : dryRun
        ? `[DRY RUN] Would purge ${decayed.length} of ${allMemories.length} memories`
        : `Purged ${purged} of ${allMemories.length} memories`,
  };
}
