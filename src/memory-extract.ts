import { randomUUID } from 'crypto';
import type { EmbeddingClient } from './embedding.js';
import type { MemoryDB } from './db.js';
import type { Memory } from './types.js';

interface ExtractOptions {
  conversation: string;
  autoStore?: boolean;
  minSegmentLength?: number;
  topK?: number;
}

interface ExtractedMemory {
  text: string;
  category: string;
  importance: number;
  confidence: number;
  reasoning: string;
}

interface ExtractResult {
  extracted: ExtractedMemory[];
  stored_ids: string[];
  message: string;
}

// Category detection rules (order matters — first match wins)
const CATEGORY_RULES: Array<{ category: string; patterns: RegExp[] }> = [
  {
    category: 'preference',
    patterns: [
      /(?:偏好|喜欢|偏爱|习惯|风格|不要|避免|总是|从不|prefer|always|never|don'?t|avoid|like to|hate)/i,
    ],
  },
  {
    category: 'decision',
    patterns: [
      /(?:决定|选择|确认|同意|方案|采用|改为|切换|decided|choose|agreed|switch|adopt|confirm)/i,
    ],
  },
  {
    category: 'action',
    patterns: [
      /(?:TODO|FIXME|需要|待办|下一步|计划|记得|should|need to|plan to|remember to|fix|task)/i,
    ],
  },
  {
    category: 'fact',
    patterns: [
      /(?:版本|配置|路径|端口|模型|框架|地址|密钥|domain|port|version|config|path|url|api|key|model)/i,
    ],
  },
];

function autoClassify(text: string): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some(p => p.test(text))) {
      return rule.category;
    }
  }
  return 'context';
}

function l2Norm(vector: number[]): number {
  let sum = 0;
  for (const v of vector) sum += v * v;
  return Math.sqrt(sum);
}

function segmentConversation(text: string, minLength: number): string[] {
  // Split by double newlines, then by single newlines for long blocks
  const rawSegments = text.split(/\n{2,}/);
  const segments: string[] = [];

  for (const raw of rawSegments) {
    const trimmed = raw.trim();
    if (trimmed.length < minLength) continue;

    // Remove common prefixes like "User:", "Assistant:", "Human:", "AI:"
    const cleaned = trimmed.replace(/^(?:user|assistant|human|ai|system)\s*:\s*/i, '');
    if (cleaned.length >= minLength) {
      segments.push(cleaned);
    }
  }

  return segments;
}

function autoImportance(density: number, length: number, category: string): number {
  // Base score from density (normalized to 0-5)
  let score = Math.min(5, density * 0.5);

  // Length bonus (longer = more substantive, max 2 points)
  score += Math.min(2, length / 200);

  // Category bonus
  const categoryBoost: Record<string, number> = {
    decision: 2,
    action: 1.5,
    preference: 1.5,
    fact: 1,
    context: 0,
  };
  score += categoryBoost[category] ?? 0;

  return Math.max(1, Math.min(10, Math.round(score)));
}

export async function memoryExtract(
  options: ExtractOptions,
  embeddingClient: EmbeddingClient,
  db: MemoryDB
): Promise<ExtractResult> {
  const {
    conversation,
    autoStore = false,
    minSegmentLength = 50,
    topK = 5,
  } = options;

  if (!conversation || conversation.trim().length === 0) {
    throw new Error('Conversation text cannot be empty');
  }

  const segments = segmentConversation(conversation, minSegmentLength);

  if (segments.length === 0) {
    return {
      extracted: [],
      stored_ids: [],
      message: 'No segments long enough to extract',
    };
  }

  // Batch embed all segments
  const vectors = await embeddingClient.embedBatch(segments);

  // Score each segment by information density
  const scored = segments.map((text, i) => ({
    text,
    vector: vectors[i],
    density: l2Norm(vectors[i]),
    category: autoClassify(text),
  }));

  // Sort by density descending, take top K
  scored.sort((a, b) => b.density - a.density);
  const top = scored.slice(0, topK);

  // Normalize density for confidence
  const maxDensity = Math.max(...top.map(s => s.density));
  const minDensity = Math.min(...top.map(s => s.density));
  const densityRange = maxDensity - minDensity || 1;

  const extracted: ExtractedMemory[] = top.map(s => {
    const confidence = Math.round(((s.density - minDensity) / densityRange) * 100) / 100;
    const importance = autoImportance(s.density, s.text.length, s.category);
    return {
      text: s.text.slice(0, 500),
      category: s.category,
      importance,
      confidence: Math.max(0.1, confidence),
      reasoning: `Category: ${s.category}, density: ${s.density.toFixed(2)}, length: ${s.text.length}`,
    };
  });

  // Auto-store if requested
  const stored_ids: string[] = [];
  if (autoStore) {
    const table = db.getTable();
    const now = new Date().toISOString();

    for (let i = 0; i < extracted.length; i++) {
      const mem = extracted[i];
      const id = randomUUID();
      const memory: Memory = {
        id,
        text: mem.text,
        vector: top[i].vector,
        category: mem.category,
        importance: mem.importance,
        scope: 'project',
        project_path: process.cwd(),
        created_at: now,
        updated_at: now,
        access_count: 0,
        last_accessed: now,
      };
      await table.add([memory]);
      stored_ids.push(id);
    }
  }

  console.error(`[memory-extract] Extracted ${extracted.length} from ${segments.length} segments, stored: ${stored_ids.length}`);

  return {
    extracted,
    stored_ids,
    message: autoStore
      ? `Extracted and stored ${stored_ids.length} memories from ${segments.length} segments`
      : `Extracted ${extracted.length} candidate memories from ${segments.length} segments (use autoStore=true to save)`,
  };
}
