#!/usr/bin/env bash
# PhishDrill 停止（针对 start.sh 后台运行场景）
pkill -f "node --experimental-sqlite src/index.js" 2>/dev/null && echo "已停止 PhishDrill" || echo "PhishDrill 未在运行"
