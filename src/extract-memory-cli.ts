#!/usr/bin/env node
/**
 * CCLM Memory Extract CLI
 * 从文件或 stdin 提取对话记忆
 *
 * 用法:
 *   cat conversation.txt | node extract-memory.js
 *   node extract-memory.js -f conversation.txt
 *   node extract-memory.js "对话内容文本"
 */

import { loadConfig } from './config.js';
import { EmbeddingClient } from './embedding.js';
import { MemoryDB } from './db.js';
import { memoryExtract } from './memory-extract.js';

async function main() {
  const args = process.argv.slice(2);
  let conversation = '';
  let autoStore = true;
  let topK = 5;
  let minSegmentLength = 50;

  // 解析参数
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-f' || arg === '--file') {
      const fs = await import('fs');
      conversation = fs.readFileSync(args[++i], 'utf-8');
    } else if (arg === '--no-store') {
      autoStore = false;
    } else if (arg === '-k' || arg === '--top-k') {
      topK = parseInt(args[++i], 10);
    } else if (arg === '-m' || arg === '--min-length') {
      minSegmentLength = parseInt(args[++i], 10);
    } else if (arg === '-h' || arg === '--help') {
      console.log(`
CCLM Memory Extract CLI

用法:
  cat conversation.txt | node extract-memory.js
  node extract-memory.js -f conversation.txt
  node extract-memory.js "对话内容文本"

选项:
  -f, --file <path>     从文件读取对话内容
  --no-store            仅预览，不存储记忆
  -k, --top-k <n>       最多提取 n 条记忆 (默认: 5)
  -m, --min-length <n>  最小片段长度 (默认: 50)
  -h, --help            显示帮助信息
`);
      process.exit(0);
    } else if (!arg.startsWith('-')) {
      conversation = arg;
    }
  }

  // 如果没有提供内容，从 stdin 读取
  if (!conversation) {
    const { default: readline } = await import('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      terminal: false,
    });

    const lines: string[] = [];
    for await (const line of rl) {
      lines.push(line);
    }
    conversation = lines.join('\n');
  }

  if (!conversation.trim()) {
    console.error('错误: 没有提供对话内容');
    process.exit(1);
  }

  // 初始化
  console.error('[extract-memory] 初始化中...');
  const config = loadConfig();
  const embeddingClient = new EmbeddingClient(config);
  const db = new MemoryDB(config);
  await db.connect();
  await db.initTable();

  // 提取记忆
  console.error(`[extract-memory] 从 ${conversation.length} 字符中提取记忆...`);
  const result = await memoryExtract(
    {
      conversation,
      autoStore,
      topK,
      minSegmentLength,
    },
    embeddingClient,
    db
  );

  // 输出结果
  console.log('\n========================================');
  console.log('📋 记忆提取结果');
  console.log('========================================\n');

  console.log(`提取: ${result.extracted.length} 条记忆`);
  console.log(`存储: ${result.stored_ids.length} 条记忆`);
  console.log(`消息: ${result.message}\n`);

  if (result.extracted.length > 0) {
    console.log('----------------------------------------');
    console.log('提取的记忆预览:');
    console.log('----------------------------------------\n');

    for (let i = 0; i < result.extracted.length; i++) {
      const mem = result.extracted[i];
      console.log(`[${i + 1}] 类别: ${mem.category} | 重要性: ${mem.importance} | 置信度: ${mem.confidence.toFixed(2)}`);
      console.log(`    内容: ${mem.text.slice(0, 100)}${mem.text.length > 100 ? '...' : ''}`);
      console.log(`    原因: ${mem.reasoning}`);
      if (result.stored_ids[i]) {
        console.log(`    ID: ${result.stored_ids[i]}`);
      }
      console.log('');
    }
  }

  // 关闭数据库连接
  db.close();
  console.error('[extract-memory] 完成');
}

main().catch((error) => {
  console.error('[extract-memory] 错误:', error);
  process.exit(1);
});
