#!/usr/bin/env bash
# CCLM Memory System - SessionStart Hook
# 当新session启动时，自动激活CCLM记忆系统能力

# 读取 session start 信息
INPUT=$(cat)

# 检查是否有工作目录信息
WORKDIR=$(echo "$INPUT" | jq -r '.session_start?.working_directory // empty' 2>/dev/null)

# 输出 CCLM 记忆系统就绪信息
cat << 'EOF'

========================================
🔮 CCLM Memory System 已就绪
========================================

可用的记忆命令：

  存储记忆:
    mcp__cclm__memory_store({
      text: "记忆内容",
      category: "类别",      // user|feedback|project|reference
      importance: 1-10
    })

  查询记忆:
    mcp__cclm__memory_recall({
      query: "搜索关键词",
      limit: 5
    })

  列出记忆:
    mcp__cclm__memory_list({ limit: 20 })

  更新记忆:
    mcp__cclm__memory_update({ id: "ID", text: "新内容" })

  删除记忆:
    mcp__cclm__memory_forget({ id: "ID", confirm: true })

  记忆统计:
    mcp__cclm__memory_stats()

========================================

EOF

# 如果有工作目录，尝试召回该项目相关的最近记忆
if [ -n "$WORKDIR" ] && [ "$WORKDIR" != "null" ]; then
  # 获取项目名
  PROJECT_NAME=$(basename "$WORKDIR" 2>/dev/null)
  if [ -n "$PROJECT_NAME" ]; then
    echo "📋 召回项目 '$PROJECT_NAME' 相关的最近记忆..."
    echo ""
  fi
fi

# 原样输出，不修改任何内容
echo "$INPUT"
