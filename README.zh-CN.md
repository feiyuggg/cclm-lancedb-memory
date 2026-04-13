# CCLM - Claude Code LanceDB Memory

轻量级 MCP (Model Context Protocol) 服务器，为 Claude Code 提供基于 LanceDB + 嵌入模型的持久化记忆能力。同时支持 **Ollama 本地模型** 和 **外部嵌入 API**（OpenAI、Azure OpenAI 等），通过 OpenAI 兼容接口统一调用。

> [English](README.md) | 中文 | [飞书文档](https://mi.feishu.cn/wiki/CcHbwAk5cic0qQkzCB6cpyzcnYP)

## 功能特性

- **8 个 MCP 工具**：存储 (store)、召回 (recall)、遗忘 (forget)、更新 (update)、列表 (list)、统计 (stats)、衰减 (decay)、提取 (extract)
- **混合搜索**：向量搜索 (余弦相似度) + BM25 全文检索，通过 RRF (Reciprocal Rank Fusion) 融合排序
- **重排序 (Reranker)**：可选精细评分（余弦 + RRF + 重要性加权融合）
- **记忆衰减**：基于 Weibull 生存函数的自动清理过期记忆
- **智能提取**：通过嵌入密度分析，从对话中自动提取值得记忆的内容
- **跨项目共享**：通过 `shared_projects` 在项目间共享记忆
- **灵活嵌入**：支持 Ollama 本地模型或任意 OpenAI 兼容的外部嵌入 API
- **多作用域**：支持全局 (global) 和项目级 (project) 记忆隔离
- **访问追踪**：自动记录访问次数和最后访问时间

## 架构概览

```
┌─────────────────────────────────────────────────────────┐
│                     Claude Code                         │
│                   (MCP 客户端)                           │
└──────────────────────┬──────────────────────────────────┘
                       │ stdio (JSON-RPC)
                       ▼
┌─────────────────────────────────────────────────────────┐
│                   CCLM MCP Server                       │
│  ┌────────────────────────────────────────────────────┐ │
│  │              index.ts (工具路由)                    │ │
│  │  memory_store │ memory_recall │ memory_forget      │ │
│  │  memory_update│ memory_list   │ memory_stats       │ │
│  │  memory_decay │ memory_extract│ reranker           │ │
│  └──────┬────────┴───────┬───────┴──────────┬────────┘ │
│         │                │                  │           │
│  ┌──────▼──────┐  ┌──────▼──────┐  ┌───────▼────────┐ │
│  │ embedding.ts│  │   db.ts     │  │  config.ts     │ │
│  │ (向量嵌入)  │  │ (数据库连接) │  │  (环境变量)    │ │
│  └──────┬──────┘  └──────┬──────┘  └────────────────┘ │
│         │                │                              │
└─────────┼────────────────┼──────────────────────────────┘
          │                │
          ▼                ▼
  ┌───────────────┐  ┌─────────────┐
  │ Embedding API │  │   LanceDB   │
  │ ┌───────────┐ │  │ (向量数据库) │
  │ │  Ollama   │ │  │ ~/.claude/  │
  │ │  OpenAI   │ │  │ memory/     │
  │ │  Azure    │ │  │ lancedb/    │
  │ │  其他兼容  │ │  └─────────────┘
  │ └───────────┘ │
  └───────────────┘
```

## 环境要求

- **Node.js** 22+（推荐 24）
- **嵌入模型**（二选一）：
  - **方案 A**：Ollama 本地模型（免费、隐私安全、无需网络）
  - **方案 B**：外部嵌入 API（OpenAI、Azure OpenAI 或任何 OpenAI 兼容服务）

## 安装步骤

### 1. 克隆并构建

```bash
git clone https://git.n.xiaomi.com/gudaiping/cclm-lancedb-memory.git
cd cclm-lancedb-memory
npm install
npm run build
```

### 2. 配置 Claude Code（选择一种嵌入方案）

#### 方案 A：Ollama 本地模型（默认，推荐）

**安装 Ollama：**

```bash
# Linux 一键安装
curl -fsSL https://ollama.ai/install.sh | sh

# macOS (Homebrew)
brew install ollama

# 启动 Ollama 服务
ollama serve

# 拉取嵌入模型
ollama pull qwen3-embedding:4b
```

> 验证 Ollama 是否正常运行：
> ```bash
> curl http://localhost:11434/v1/embeddings \
>   -H "Content-Type: application/json" \
>   -d '{"model": "qwen3-embedding:4b", "input": "测试"}'
> ```
> 应返回包含 2560 维向量的 JSON 响应。

**配置 `~/.claude.json`：**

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

#### 方案 B：OpenAI API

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

#### 方案 C：Azure OpenAI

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

> 请将 `/path/to/cclm-lancedb-memory` 替换为你的实际项目路径。
> 任何提供 OpenAI 兼容 `/v1/embeddings` 接口的服务均可使用。

### 3. 重启 Claude Code 加载服务

```bash
# 在 Claude Code 中输入
/mcp
```

确认 `cclm` 服务器状态为已连接。

## 工具说明

### memory_store - 存储记忆

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `text` | string | 是 | - | 记忆内容 |
| `category` | string | 否 | - | 分类标签 |
| `importance` | number | 否 | 5 | 重要性 (1-10) |
| `scope` | string | 否 | "project" | 作用域："global" 或 "project" |
| `shared_projects` | string[] | 否 | - | 共享到的项目路径列表 |

```json
{
  "text": "用户偏好使用 TypeScript 严格模式",
  "category": "preference",
  "importance": 8,
  "scope": "project",
  "shared_projects": ["/home/user/project-b"]
}
```

### memory_recall - 检索记忆

使用混合搜索（向量 + BM25）进行语义检索，可选重排序提升精度。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `query` | string | 是 | - | 搜索查询 |
| `limit` | number | 否 | 5 | 最大返回数 |
| `category` | string | 否 | - | 按分类过滤 |
| `scope` | string | 否 | - | 按作用域过滤 |
| `project_path` | string | 否 | - | 当前项目路径（启用跨项目过滤） |
| `rerank` | boolean | 否 | false | 启用重排序提升精度 |

```json
{
  "query": "TypeScript 偏好设置",
  "limit": 3,
  "rerank": true
}
```

### memory_forget - 删除记忆

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | string | 否 | 按 ID 删除 |
| `query` | string | 否 | 按搜索匹配删除 |
| `confirm` | boolean | 是 | 必须为 true 确认删除 |

```json
{
  "id": "abc123...",
  "confirm": true
}
```

### memory_update - 更新记忆

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | string | 是 | 记忆 ID |
| `text` | string | 否 | 新内容 (会触发重新嵌入) |
| `importance` | number | 否 | 新重要性 (1-10) |
| `category` | string | 否 | 新分类 |
| `shared_projects` | string[] | 否 | 更新共享项目路径 |

```json
{
  "id": "abc123...",
  "importance": 9,
  "shared_projects": ["/home/user/project-b"]
}
```

### memory_list - 列出记忆

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `limit` | number | 否 | 20 | 每页数量 |
| `offset` | number | 否 | 0 | 分页偏移 |
| `category` | string | 否 | - | 按分类过滤 |
| `scope` | string | 否 | - | 按作用域过滤 |
| `project_path` | string | 否 | - | 按项目路径过滤（含共享记忆） |
| `sortBy` | string | 否 | "updated_at" | 排序字段 |
| `sortOrder` | string | 否 | "desc" | 排序方向 |

排序字段可选：`created_at`、`updated_at`、`importance`、`access_count`

### memory_stats - 记忆统计

无参数。返回：
- 总记忆数
- 按分类统计
- 按作用域统计
- 总访问次数
- 最常访问的记忆 (Top 5)

### memory_decay - 记忆衰减

基于 Weibull 生存函数分析或清理过期记忆。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `action` | string | 是 | - | "analyze"（预览）或 "purge"（删除） |
| `threshold` | number | 否 | 0.1 | 衰减分数阈值 (0-1) |
| `halfLifeDays` | number | 否 | 30 | 半衰期天数 |
| `shapeK` | number | 否 | 2 | Weibull 形状参数 |
| `dryRun` | boolean | 否 | false | purge 的预览模式 |

```json
{
  "action": "analyze",
  "threshold": 0.2,
  "halfLifeDays": 14
}
```

**衰减分数计算：**
- 时间因子：`S(t) = exp(-(t/λ)^k)` (Weibull 生存函数)
- 访问加权：`log2(access_count + 1) / 10`
- 综合分数：`min(1, time_factor * importance/10 + access_boost)`
- 分数低于阈值的记忆被标记为衰减

### memory_extract - 智能提取

从对话文本中自动提取值得记忆的内容。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `conversation` | string | 是 | - | 对话文本 |
| `autoStore` | boolean | 否 | false | 自动存储提取的记忆 |
| `minSegmentLength` | number | 否 | 50 | 最小分段长度（字符） |
| `topK` | number | 否 | 5 | 最多提取条数 |

```json
{
  "conversation": "用户：我总是使用暗色主题\n\n助手：好的\n\n用户：我们决定新服务用 PostgreSQL",
  "autoStore": true,
  "topK": 3
}
```

**提取原理：**
- 对话按段落分割，过滤短段落
- 每段通过嵌入向量的 L2 范数计算信息密度
- 高密度段落 = 值得记忆的内容
- 自动分类：preference / decision / action / fact / context
- 自动评估重要性：基于密度 + 长度 + 分类综合评分

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `EMBEDDING_API_KEY` | `ollama` | API 密钥（Ollama 填 `ollama`，外部 API 填真实密钥） |
| `EMBEDDING_BASE_URL` | `http://localhost:11434/v1` | 嵌入服务端点（Ollama / OpenAI / Azure 等） |
| `EMBEDDING_MODEL` | `qwen3-embedding:4b` | 嵌入模型名称 |
| `EMBEDDING_DIMENSION` | `2560` | 向量维度（必须与模型输出维度一致） |
| `CCLM_DB_PATH` | `~/.claude/memory/lancedb` | LanceDB 数据目录 |

### 支持的嵌入模型

| 提供商 | BASE_URL | MODEL | DIMENSION | API_KEY |
|--------|----------|-------|-----------|---------|
| Ollama (本地) | `http://localhost:11434/v1` | `qwen3-embedding:4b` | `2560` | `ollama` |
| Ollama (本地) | `http://localhost:11434/v1` | `nomic-embed-text:v1.5` | `768` | `ollama` |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-small` | `1536` | `sk-...` |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-large` | `3072` | `sk-...` |
| Azure OpenAI | `https://{resource}.openai.azure.com/openai/deployments/{deployment}` | `text-embedding-3-small` | `1536` | Azure 密钥 |

> **注意：** 任何提供 OpenAI 兼容 `/v1/embeddings` 接口的服务均可使用。切换模型后需删除 `~/.claude/memory/lancedb/` 目录并重建，因为不同模型的向量维度不同。

## 混合搜索原理

CCLM 采用混合搜索策略以提升检索质量：

```
查询文本
  │
  ├──→ Ollama 嵌入 ──→ 向量搜索 (余弦相似度) ──→ 排序结果 A
  │                                                    │
  └──→ BM25 全文检索 ──→ 关键词匹配 ──→ 排序结果 B    │
                                              │        │
                                              ▼        ▼
                                         RRF 融合排序 (k=60)
                                         向量权重: 0.7
                                         BM25 权重: 0.3
                                              │
                                              ▼
                                         最终结果
```

- **向量搜索**：捕捉语义相似性，理解同义词和上下文
- **BM25 搜索**：擅长精确关键词匹配
- **RRF 融合**：结合两者优势，兼顾语义理解和精确匹配

## 数据库 Schema

表名：`memories`

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | string | UUID 唯一标识 |
| `text` | string | 记忆内容 |
| `vector` | float32[] | 嵌入向量 (2560 维) |
| `category` | string | 分类标签 |
| `importance` | int32 | 重要性 (1-10) |
| `scope` | string | "global" 或 "project" |
| `project_path` | string | 项目路径 (project 作用域) |
| `shared_projects` | string | 共享项目路径 (JSON 编码数组) |
| `created_at` | string | 创建时间 (ISO) |
| `updated_at` | string | 更新时间 (ISO) |
| `access_count` | int32 | 访问次数 |
| `last_accessed` | string | 最后访问时间 (ISO) |

`text` 字段建有 FTS 全文索引。

## 开发

```bash
# 监听模式开发
npm run dev

# 构建
npm run build

# 测试服务器连接
./test-server.sh
```

## 项目结构

```
cclm/
├── src/
│   ├── index.ts          # MCP 服务器入口，工具注册与路由
│   ├── config.ts         # 环境变量配置
│   ├── types.ts          # TypeScript 类型定义
│   ├── db.ts             # LanceDB 数据库连接与表管理
│   ├── embedding.ts      # Ollama/OpenAI 嵌入向量生成
│   ├── memory-store.ts   # 存储记忆
│   ├── memory-recall.ts  # 混合搜索召回记忆
│   ├── memory-forget.ts  # 删除记忆
│   ├── memory-update.ts  # 更新记忆
│   ├── memory-list.ts    # 列表查询记忆
│   ├── memory-stats.ts   # 统计信息
│   ├── memory-decay.ts   # Weibull 记忆衰减
│   ├── memory-extract.ts # 智能记忆提取
│   └── reranker.ts       # 重排序模块
├── dist/                 # 编译输出
├── package.json
├── tsconfig.json
└── test-server.sh        # 服务器测试脚本
```

## 数据存储位置

默认路径：`~/.claude/memory/lancedb/`

LanceDB 以多文件形式存储数据：
- `memories.lance/` - 主数据目录
- 向量索引文件
- FTS 全文索引文件

## CCLM SessionStart Hook

为 Claude Code 添加 SessionStart Hook，每次新会话自动显示记忆系统状态。

### Hook 脚本

`hooks/cclm-session-start.sh` — 在新会话启动时运行，显示 CCLM 记忆系统就绪提示和可用命令。

### 安装步骤

**第一步：复制 Hook 脚本和 Skill**

```bash
# 复制 Skill 到 Claude Code skills 目录
cp -r skills/cclm-memory/ ~/.claude/skills/

# 复制 Hook 脚本到 Claude Code hooks 目录
cp hooks/cclm-session-start.sh ~/.claude/hooks/

# 重要：授予执行权限
chmod +x ~/.claude/hooks/cclm-session-start.sh
```

**第二步：在 settings.json 中注册 Hook**

在 `~/.claude/settings.json` 中添加 `SessionStart` Hook（必须使用绝对路径，不能用 `$HOME` 或 `~`）：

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

> **注意：** 将 `/home/YOUR_USER` 替换为你的实际 home 目录路径。

### Hook 输出效果

新会话启动时显示：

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

如果检测到工作目录，还会自动召回该项目的相关记忆。

### 常见问题排查

| 问题 | 原因 | 解决方法 |
|------|------|----------|
| `Permission denied` | 脚本缺少执行权限 | `chmod +x ~/.claude/hooks/cclm-session-start.sh` |
| Hook 未触发 | 未在 `settings.json` 中注册 | 按上述步骤添加 `SessionStart` Hook 配置 |
| 提示不显示 | 命令路径使用了 `$HOME` 或 `~` | 使用绝对路径（如 `/home/user/.claude/hooks/...`） |

### 快速开始

1. 按上述步骤完成安装
2. 重启 Claude Code
3. 新会话应显示 CCLM Memory System 就绪提示
4. 尝试存储你的第一条记忆

## 许可证

MIT
