#!/usr/bin/env bash
# PhishDrill Linux 一键部署脚本（Ubuntu/Debian/CentOS 等）
set -e
cd "$(dirname "$0")/../.."
ROOT="$(pwd)"

echo "================ PhishDrill Linux 一键部署 ================"

# 1) 检测 Node.js 22+
if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js，请先安装 Node.js 22+："
  echo "  Ubuntu/Debian:  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
  exit 1
fi
NODE_MAJOR=$(node -v | sed 's/v\([0-9]*\).*/\1/')
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "[错误] Node 版本过低：$(node -v)，需要 22+"
  exit 1
fi
echo "[1/4] Node.js $(node -v) / npm $(npm -v)  ✓"

# 2) 安装服务端依赖（首次）
if [ ! -d "$ROOT/server/node_modules" ]; then
  echo "[2/4] 安装服务端依赖..."
  (cd "$ROOT/server" && npm install --omit=dev)
else
  echo "[2/4] 服务端依赖已就绪，跳过"
fi

# 3) 生成 .env（自动探测本机 IP + 随机 JWT_SECRET）
if [ ! -f "$ROOT/.env" ]; then
  LAN=$(ip route get 1 2>/dev/null | awk '{print $7; exit}' || hostname -I 2>/dev/null | awk '{print $1}' || echo 127.0.0.1)
  JWT=$(openssl rand -hex 32 2>/dev/null || echo phishdrill-change-me-please-32chars)
  cp "$ROOT/.env.example" "$ROOT/.env"
  sed -i "s|^PUBLIC_BASE_URL=.*|PUBLIC_BASE_URL=http://${LAN}:4000|; s|^API_BASE_URL=.*|API_BASE_URL=http://${LAN}:4000|; s|^JWT_SECRET=.*|JWT_SECRET=${JWT}|" "$ROOT/.env"
  echo "[3/4] 已生成 .env（外部访问地址 http://${LAN}:4000）"
else
  echo "[3/4] .env 已存在，跳过"
fi

# 4) 初始化演示数据（首次）
if [ ! -f "$ROOT/server/data/platform.db" ]; then
  echo "[4/4] 初始化数据库与演示账号（admin / Admin@123）..."
  (cd "$ROOT/server" && node --experimental-sqlite src/seed.js)
else
  echo "[4/4] 数据库已存在，跳过"
fi

echo ""
echo "================ 部署完成 ================"
echo "  前台启动:      ./scripts/linux/start.sh"
echo "  常驻后台(systemd): sudo ./scripts/linux/install-systemd.sh"
echo "  访问地址:      http://127.0.0.1:4000（或局域网 ${LAN:-127.0.0.1}:4000）"
echo "  演示账号:      admin / Admin@123"
echo "  健康检查:      curl http://127.0.0.1:4000/healthz"
