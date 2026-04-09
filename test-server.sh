#!/bin/bash
# Quick smoke test for cclm MCP server

export EMBEDDING_BASE_URL="http://localhost:11434/v1"
export EMBEDDING_MODEL="qwen3-embedding:4b"
export EMBEDDING_API_KEY="ollama"
export EMBEDDING_DIMENSION="2560"
export CCLM_DB_PATH="/tmp/cclm-test-db"

echo "Starting cclm server..."
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node /home/mi/code/cclm/dist/index.js 2>&1 | head -50
