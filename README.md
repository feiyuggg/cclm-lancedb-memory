# CCLM - Claude Code LanceDB Memory

> English | [中文](README.zh-CN.md)

Lightweight stdio MCP server providing persistent memory for Claude Code using LanceDB + embedding models. Supports both **local Ollama** and **external embedding APIs** (OpenAI, Azure, etc.) via OpenAI-compatible interface.

## Features

- **8 MCP Tools**: store, recall, forget, update, list, stats, decay, extract
- **Hybrid Search**: Vector (cosine) + BM25 full-text with Reciprocal Rank Fusion
- **Reranker**: Optional refined scoring (cosine + RRF + importance weighted blend)
- **Memory Decay**: Weibull survival function for auto-cleanup of stale memories
- **Smart Extraction**: Auto-extract memorable segments from conversations via embedding density
- **Cross-Project Sharing**: Share memories across projects with `shared_projects`
- **Flexible Embeddings**: Local Ollama or any OpenAI-compatible embedding API
- **Multi-Scope**: Global and project-scoped memories
- **Access Tracking**: Automatic access count and last accessed timestamps

## Prerequisites

- Node.js 22+ (24 recommended)
- **Option A**: Ollama (local, free, privacy-safe)
- **Option B**: Any OpenAI-compatible embedding API (OpenAI, Azure OpenAI, etc.)

## Installation

1. Clone and build:
```bash
git clone https://github.com/feiyuggg/cclm-lancedb-memory.git
cd cclm-lancedb-memory
npm install
npm run build
```

2. Configure in `~/.claude.json` (choose one option):

**Option A: Local Ollama (default)**

```bash
# Install Ollama first
curl -fsSL https://ollama.ai/install.sh | sh
ollama pull qwen3-embedding:4b
```

```json
{
  "mcpServers": {
    "cclm": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/cclm-lancedb-memory/dist/index.js"],
      "env": {
        "EMBEDDING_BASE_URL": "http://localhost:11434/v1",
        "EMBEDDING_MODEL": "qwen3-embedding:4b",
        "EMBEDDING_API_KEY": "ollama",
        "EMBEDDING_DIMENSION": "2560"
      }
    }
  }
}
```

**Option B: OpenAI API**

```json
{
  "mcpServers": {
    "cclm": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/cclm-lancedb-memory/dist/index.js"],
      "env": {
        "EMBEDDING_BASE_URL": "https://api.openai.com/v1",
        "EMBEDDING_MODEL": "text-embedding-3-small",
        "EMBEDDING_API_KEY": "sk-your-api-key",
        "EMBEDDING_DIMENSION": "1536"
      }
    }
  }
}
```

**Option C: Azure OpenAI**

```json
{
  "mcpServers": {
    "cclm": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/cclm-lancedb-memory/dist/index.js"],
      "env": {
        "EMBEDDING_BASE_URL": "https://your-resource.openai.azure.com/openai/deployments/your-deployment",
        "EMBEDDING_MODEL": "text-embedding-3-small",
        "EMBEDDING_API_KEY": "your-azure-api-key",
        "EMBEDDING_DIMENSION": "1536"
      }
    }
  }
}
```

> Replace `/path/to/cclm-lancedb-memory` with your actual project path.

3. Restart Claude Code to load the server

## Tools

### memory_store
Store a new memory.

**Parameters:**
- `text` (required): Memory content
- `category` (optional): Memory category
- `importance` (optional): 1-10, default 5
- `scope` (optional): "global" or "project", default "project"
- `shared_projects` (optional): Array of project paths to share this memory with

**Example:**
```json
{
  "text": "User prefers TypeScript strict mode",
  "category": "preference",
  "importance": 8,
  "scope": "project",
  "shared_projects": ["/home/user/project-b", "/home/user/project-c"]
}
```

### memory_recall
Search memories using hybrid vector + BM25 search.

**Parameters:**
- `query` (required): Search query
- `limit` (optional): Max results, default 5
- `category` (optional): Filter by category
- `scope` (optional): Filter by scope
- `project_path` (optional): Current project path for cross-project filtering
- `rerank` (optional): Enable reranking for improved precision (default: false)

**Example:**
```json
{
  "query": "TypeScript preferences",
  "limit": 3,
  "rerank": true
}
```

### memory_forget
Delete memories by ID or search query.

**Parameters:**
- `id` (optional): Memory ID to delete
- `query` (optional): Search query to find memories to delete
- `confirm` (required): Must be true

**Example:**
```json
{
  "id": "abc123...",
  "confirm": true
}
```

### memory_update
Update memory fields by ID.

**Parameters:**
- `id` (required): Memory ID
- `text` (optional): New text (triggers re-embedding)
- `importance` (optional): New importance 1-10
- `category` (optional): New category
- `shared_projects` (optional): Update shared project paths

**Example:**
```json
{
  "id": "abc123...",
  "importance": 9,
  "shared_projects": ["/home/user/project-b"]
}
```

### memory_list
List memories with filtering, sorting, and pagination.

**Parameters:**
- `limit` (optional): Results per page, default 20
- `offset` (optional): Pagination offset, default 0
- `category` (optional): Filter by category
- `scope` (optional): Filter by scope
- `project_path` (optional): Filter by project path (includes shared memories)
- `sortBy` (optional): "created_at", "updated_at", "importance", "access_count"
- `sortOrder` (optional): "asc" or "desc", default "desc"

**Example:**
```json
{
  "limit": 10,
  "sortBy": "importance",
  "sortOrder": "desc"
}
```

### memory_stats
Get memory statistics.

**Parameters:** None

**Returns:**
- Total count
- Counts by category
- Counts by scope
- Total access count
- Most accessed memories (top 5)

### memory_decay
Analyze or purge decayed memories using Weibull survival function.

**Parameters:**
- `action` (required): "analyze" (preview) or "purge" (delete)
- `threshold` (optional): Decay score threshold 0-1, default 0.1
- `halfLifeDays` (optional): Half-life in days, default 30
- `shapeK` (optional): Weibull shape parameter, default 2
- `dryRun` (optional): Preview mode for purge, default false

**Example:**
```json
{
  "action": "analyze",
  "threshold": 0.2,
  "halfLifeDays": 14
}
```

### memory_extract
Auto-extract memorable segments from conversation text using embedding density analysis.

**Parameters:**
- `conversation` (required): Conversation text to extract from
- `autoStore` (optional): Automatically store extracted memories, default false
- `minSegmentLength` (optional): Minimum segment length in chars, default 50
- `topK` (optional): Max memories to extract, default 5

**Example:**
```json
{
  "conversation": "User: I always use dark mode.\n\nAssistant: Noted.\n\nUser: We decided to use PostgreSQL for the new service.",
  "autoStore": true,
  "topK": 3
}
```

## Configuration

Environment variables (set in `~/.claude.json`):

| Variable | Default | Description |
|----------|---------|-------------|
| `EMBEDDING_API_KEY` | `ollama` | API key (`ollama` for local, real key for external APIs) |
| `EMBEDDING_BASE_URL` | `http://localhost:11434/v1` | Embedding endpoint (Ollama, OpenAI, Azure, or any compatible API) |
| `EMBEDDING_MODEL` | `qwen3-embedding:4b` | Embedding model name |
| `EMBEDDING_DIMENSION` | `2560` | Vector dimension (must match the model) |
| `CCLM_DB_PATH` | `~/.claude/memory/lancedb` | LanceDB data directory |

### Supported Embedding Providers

| Provider | BASE_URL | MODEL | DIMENSION | API_KEY |
|----------|----------|-------|-----------|---------|
| Ollama (local) | `http://localhost:11434/v1` | `qwen3-embedding:4b` | `2560` | `ollama` |
| Ollama (local) | `http://localhost:11434/v1` | `nomic-embed-text:v1.5` | `768` | `ollama` |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-small` | `1536` | `sk-...` |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-large` | `3072` | `sk-...` |
| Azure OpenAI | `https://{resource}.openai.azure.com/openai/deployments/{deployment}` | `text-embedding-3-small` | `1536` | Azure key |

> **Note:** Any service with an OpenAI-compatible `/v1/embeddings` endpoint works. Switching models requires deleting `~/.claude/memory/lancedb/` and rebuilding, as vector dimensions may differ.

## Database Schema

Table: `memories`

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID |
| `text` | string | Memory content |
| `vector` | float32[] | Embedding vector (2560-dim) |
| `category` | string | Optional category |
| `importance` | int32 | 1-10 |
| `scope` | string | "global" or "project" |
| `project_path` | string | Project path for project-scoped memories |
| `shared_projects` | string | JSON-encoded array of shared project paths |
| `created_at` | string | ISO timestamp |
| `updated_at` | string | ISO timestamp |
| `access_count` | int32 | Number of times recalled |
| `last_accessed` | string | ISO timestamp |

FTS index on `text` column for full-text search.

## Hybrid Search

1. **Vector Search**: Cosine similarity on embeddings
2. **BM25 Search**: Full-text search on text field
3. **RRF Fusion**: Reciprocal Rank Fusion (k=60) merges results
   - Vector weight: 0.7
   - BM25 weight: 0.3

## Development

```bash
# Watch mode
npm run dev

# Build
npm run build

# Test server
./test-server.sh
```

## Data Location

Default: `~/.claude/memory/lancedb/`

LanceDB stores data in multiple files:
- `memories.lance/` - Main data directory
- Vector indices
- FTS indices

## CCLM SessionStart Hook

Add a SessionStart Hook to Claude Code so every new session automatically displays memory system status.

### Hook Script

`hooks/cclm-session-start.sh` — Runs on new session start, shows CCLM Memory System ready prompt and available commands.

### Installation

**Step 1: Copy Hook script and Skill**

```bash
# Copy skill to Claude Code skills directory
cp -r skills/cclm-memory/ ~/.claude/skills/

# Copy hook script to Claude Code hooks directory
cp hooks/cclm-session-start.sh ~/.claude/hooks/

# IMPORTANT: Grant execute permission
chmod +x ~/.claude/hooks/cclm-session-start.sh
```

**Step 2: Register hook in settings.json**

Add a `SessionStart` hook in `~/.claude/settings.json` (use absolute path, not `$HOME` or `~`):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "/home/YOUR_USER/.claude/hooks/cclm-session-start.sh"
          }
        ]
      }
    ]
  }
}
```

> **Note:** Replace `/home/YOUR_USER` with your actual home directory path.

### Troubleshooting

| Issue | Cause | Fix |
|-------|-------|-----|
| `Permission denied` | Script missing execute permission | `chmod +x ~/.claude/hooks/cclm-session-start.sh` |
| Hook not triggered | Not registered in `settings.json` | Add `SessionStart` hook config as shown above |
| Prompt not showing | Using `$HOME` or `~` in command path | Use absolute path (e.g., `/home/user/.claude/hooks/...`) |

### Hook Output

On new session start:

```
========================================
CCLM Memory System Ready
========================================

Available commands:

  Store:   mcp__cclm__memory_store(...)
  Recall:  mcp__cclm__memory_recall(...)
  List:    mcp__cclm__memory_list(...)
  Update:  mcp__cclm__memory_update(...)
  Forget:  mcp__cclm__memory_forget(...)
  Stats:   mcp__cclm__memory_stats()

========================================
```

If working directory is detected, it also recalls recent memories for that project.

### Quick Start

1. Follow the installation steps above
2. Restart Claude Code
3. New session should show the CCLM Memory System ready prompt
4. Try storing your first memory

## License

MIT
