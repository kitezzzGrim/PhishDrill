#!/usr/bin/env bash
# PhishDrill 前台启动（保持本窗口打开；关闭即停止）
cd "$(dirname "$0")/../.."
ROOT="$(pwd)"

if [ -f "$ROOT/.env" ]; then set -a; . "$ROOT/.env"; set +a; fi
export NODE_ENV="${NODE_ENV:-production}"
export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-4000}"
export SEED_ON_BOOT="${SEED_ON_BOOT:-false}"

echo "========================================"
echo "  PhishDrill 钓鱼演练平台（生产模式）"
echo "  访问: http://127.0.0.1:${PORT}"
echo "  外部: ${PUBLIC_BASE_URL:-http://127.0.0.1:${PORT}}"
echo "  健康检查: http://127.0.0.1:${PORT}/healthz"
echo "  请保持本窗口打开；演练期间勿关闭"
echo "========================================"
cd "$ROOT/server"
exec node --experimental-sqlite src/index.js
