#!/usr/bin/env bash
# PhishDrill 注册为 systemd 常驻服务（云服务器推荐，开机自启 + 崩溃自动重启）
set -e
cd "$(dirname "$0")/../.."
ROOT="$(pwd)"
NODE_BIN=$(command -v node)
[ -z "$NODE_BIN" ] && echo "[错误] 未找到 node" && exit 1

LAN=$(ip route get 1 2>/dev/null | awk '{print $7; exit}' || hostname -I 2>/dev/null | awk '{print $1}' || echo 127.0.0.1)
JWT=$(openssl rand -hex 32 2>/dev/null || echo phishdrill-change-me-please-32chars)

cat > /etc/systemd/system/phishdrill.service <<EOF
[Unit]
Description=PhishDrill 钓鱼演练平台
After=network.target

[Service]
WorkingDirectory=$ROOT/server
ExecStart=$NODE_BIN --experimental-sqlite src/index.js
Restart=always
RestartSec=3
Environment=NODE_ENV=production
Environment=HOST=0.0.0.0
Environment=PORT=4000
Environment=PUBLIC_BASE_URL=http://$LAN:4000
Environment=API_BASE_URL=http://$LAN:4000
Environment=JWT_SECRET=$JWT
Environment=DATA_DIR=$ROOT/server/data
Environment=TRUST_PROXY=true
Environment=CORS_ORIGIN=*
Environment=SIMULATE_SEND=false
Environment=SEED_ON_BOOT=false

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable phishdrill
systemctl restart phishdrill
echo "已注册并启动：systemctl status phishdrill"
echo "查看日志：journalctl -u phishdrill -f"
