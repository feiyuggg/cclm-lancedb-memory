# CCLM Memory System

CCLM (Claude Code Long-Term Memory) 是一个基于文件的记忆系统，为 Claude Code 提供持久化记忆能力。

## 核心能力

### 1. 存储记忆 (store)
```javascript
mcp__cclm__memory_store({
  text: "记忆内容",
  category: "类别",      // 可选: user, feedback, project, reference
  importance: 1-10,      // 可选: 重要性评分
  scope: "global|project"  // 可选: 记忆范围
})
```

### 2. 查询记忆 (recall)
```javascript
mcp__cclm__memory_recall({
  query: "搜索关键词",
  limit: 5,             // 可选: 返回数量
  category: "类别"       // 可选: 按类别筛选
})
```

### 3. 列出记忆 (list)
```javascript
mcp__cclm__memory_list({
  limit: 20,
  offset: 0,
  category: "类别",     // 可选
  scope: "project"     // 可选
})
```

### 4. 更新记忆 (update)
```javascript
mcp__cclm__memory_update({
  id: "记忆ID",
  text: "新内容",       // 可选
  importance: 9,         // 可选
  category: "新类别"     // 可选
})
```

### 5. 删除记忆 (forget)
```javascript
mcp__cclm__memory_forget({
  id: "记忆ID",         // 可选
  query: "搜索条件",     // 可选
  confirm: true         // 必须为 true
})
```

### 6. 记忆统计 (stats)
```javascript
mcp__cclm__memory_stats()
```

## SessionStart Hook

当新 session 启动时，hook 会自动：
1. 显示 CCLM 记忆系统已就绪
2. 展示所有可用记忆命令
3. 提示可用的记忆查询操作

## 使用场景

- **用户偏好**: 记住用户的编程风格、偏好工具等
- **项目上下文**: 记住项目架构、关键决策、技术债务
- **反馈积累**: 记住用户对代码质量的反馈
- **参考信息**: 记住外部系统位置、API 地址等
- **NOC Case**: 记录问题分析案例
