#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { loadConfig } from './config.js';
import { EmbeddingClient } from './embedding.js';
import { MemoryDB } from './db.js';
import { memoryStore } from './memory-store.js';
import { memoryRecall } from './memory-recall.js';
import { memoryForget } from './memory-forget.js';
import { memoryUpdate } from './memory-update.js';
import { memoryList } from './memory-list.js';
import { memoryStats } from './memory-stats.js';
import { memoryDecay } from './memory-decay.js';
import { memoryExtract } from './memory-extract.js';

const config = loadConfig();
const embeddingClient = new EmbeddingClient(config);
const db = new MemoryDB(config);

// Tool schemas
const storeSchema = z.object({
  text: z.string(),
  category: z.string().optional(),
  importance: z.number().min(1).max(10).optional(),
  scope: z.enum(['global', 'project']).optional(),
  shared_projects: z.array(z.string()).optional(),
});

const recallSchema = z.object({
  query: z.string(),
  limit: z.number().optional(),
  category: z.string().optional(),
  scope: z.string().optional(),
  project_path: z.string().optional(),
  rerank: z.boolean().optional(),
});

const forgetSchema = z.object({
  id: z.string().optional(),
  query: z.string().optional(),
  confirm: z.boolean().optional(),
});

const updateSchema = z.object({
  id: z.string(),
  text: z.string().optional(),
  importance: z.number().min(1).max(10).optional(),
  category: z.string().optional(),
  shared_projects: z.array(z.string()).optional(),
});

const listSchema = z.object({
  limit: z.number().optional(),
  offset: z.number().optional(),
  category: z.string().optional(),
  scope: z.string().optional(),
  project_path: z.string().optional(),
  sortBy: z.enum(['created_at', 'updated_at', 'importance', 'access_count']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

const decaySchema = z.object({
  action: z.enum(['analyze', 'purge']),
  threshold: z.number().min(0).max(1).optional(),
  halfLifeDays: z.number().positive().optional(),
  shapeK: z.number().positive().optional(),
  dryRun: z.boolean().optional(),
});

const extractSchema = z.object({
  conversation: z.string(),
  autoStore: z.boolean().optional(),
  minSegmentLength: z.number().optional(),
  topK: z.number().optional(),
});

const server = new Server(
  {
    name: 'cclm',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'memory_store',
        description: 'Store a new memory with optional category, importance (1-10), and scope (global/project)',
        inputSchema: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'Memory content' },
            category: { type: 'string', description: 'Memory category (optional)' },
            importance: { type: 'number', description: 'Importance 1-10 (optional, default: 5)' },
            scope: { type: 'string', enum: ['global', 'project'], description: 'Memory scope (optional, default: project)' },
            shared_projects: { type: 'array', items: { type: 'string' }, description: 'Project paths to share this memory with (optional)' },
          },
          required: ['text'],
        },
      },
      {
        name: 'memory_recall',
        description: 'Search memories using hybrid vector + BM25 search with RRF fusion',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query' },
            limit: { type: 'number', description: 'Max results (optional, default: 5)' },
            category: { type: 'string', description: 'Filter by category (optional)' },
            scope: { type: 'string', description: 'Filter by scope (optional)' },
            project_path: { type: 'string', description: 'Current project path for cross-project filtering (optional)' },
            rerank: { type: 'boolean', description: 'Enable reranking for improved precision (optional, default: false)' },
          },
          required: ['query'],
        },
      },
      {
        name: 'memory_forget',
        description: 'Delete memories by ID or search query (requires confirm=true)',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Memory ID to delete (optional)' },
            query: { type: 'string', description: 'Search query to find memories to delete (optional)' },
            confirm: { type: 'boolean', description: 'Must be true to confirm deletion' },
          },
        },
      },
      {
        name: 'memory_update',
        description: 'Update memory text, importance, or category by ID',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Memory ID' },
            text: { type: 'string', description: 'New text (optional, triggers re-embedding)' },
            importance: { type: 'number', description: 'New importance 1-10 (optional)' },
            category: { type: 'string', description: 'New category (optional)' },
            shared_projects: { type: 'array', items: { type: 'string' }, description: 'Update shared project paths (optional)' },
          },
          required: ['id'],
        },
      },
      {
        name: 'memory_list',
        description: 'List memories with filtering, sorting, and pagination',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', description: 'Results per page (optional, default: 20)' },
            offset: { type: 'number', description: 'Offset for pagination (optional, default: 0)' },
            category: { type: 'string', description: 'Filter by category (optional)' },
            scope: { type: 'string', description: 'Filter by scope (optional)' },
            project_path: { type: 'string', description: 'Filter by project path, includes shared memories (optional)' },
            sortBy: { type: 'string', enum: ['created_at', 'updated_at', 'importance', 'access_count'], description: 'Sort field (optional, default: updated_at)' },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], description: 'Sort order (optional, default: desc)' },
          },
        },
      },
      {
        name: 'memory_stats',
        description: 'Get memory statistics (total count, by category, by scope, most accessed)',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'memory_decay',
        description: 'Analyze or purge decayed memories using Weibull survival function',
        inputSchema: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['analyze', 'purge'], description: 'analyze=preview, purge=delete decayed memories' },
            threshold: { type: 'number', description: 'Decay score threshold 0-1 (optional, default: 0.1)' },
            halfLifeDays: { type: 'number', description: 'Half-life in days (optional, default: 30)' },
            shapeK: { type: 'number', description: 'Weibull shape parameter (optional, default: 2)' },
            dryRun: { type: 'boolean', description: 'Preview mode for purge (optional, default: false)' },
          },
          required: ['action'],
        },
      },
      {
        name: 'memory_extract',
        description: 'Auto-extract memorable segments from conversation text using embedding density analysis',
        inputSchema: {
          type: 'object',
          properties: {
            conversation: { type: 'string', description: 'Conversation text to extract memories from' },
            autoStore: { type: 'boolean', description: 'Automatically store extracted memories (optional, default: false)' },
            minSegmentLength: { type: 'number', description: 'Minimum segment length in chars (optional, default: 50)' },
            topK: { type: 'number', description: 'Max memories to extract (optional, default: 5)' },
          },
          required: ['conversation'],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'memory_store': {
        const parsed = storeSchema.parse(args);
        const result = await memoryStore(parsed, embeddingClient, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'memory_recall': {
        const parsed = recallSchema.parse(args);
        const results = await memoryRecall(parsed, embeddingClient, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(stripVector(results), null, 2) }],
        };
      }

      case 'memory_forget': {
        const parsed = forgetSchema.parse(args);
        const result = await memoryForget(parsed, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'memory_update': {
        const parsed = updateSchema.parse(args);
        const result = await memoryUpdate(parsed, embeddingClient, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'memory_list': {
        const parsed = listSchema.parse(args);
        const result = await memoryList(parsed, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(stripVector(result), null, 2) }],
        };
      }

      case 'memory_stats': {
        const result = await memoryStats(db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'memory_decay': {
        const parsed = decaySchema.parse(args);
        const result = await memoryDecay(parsed, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'memory_extract': {
        const parsed = extractSchema.parse(args);
        const result = await memoryExtract(parsed, embeddingClient, db);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: message }, null, 2) }],
      isError: true,
    };
  }
});

// Strip vector field from memory objects to reduce response size
function stripVector(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(stripVector);
  }
  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'vector') continue;
      result[key] = stripVector(value);
    }
    return result;
  }
  return obj;
}

async function main() {
  await db.connect();
  await db.initTable();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[cclm] Server started');
}

main().catch((error) => {
  console.error('[cclm] Fatal error:', error);
  process.exit(1);
});
