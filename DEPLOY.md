# 云端 / 容器部署说明（PhishDrill）

仅用于经授权的安全意识演练。部署前请确认组织合规与授权书流程。

## 架构建议

**推荐：单容器同域**

- 先 `vite build`，由 Express 同时提供 `client/dist` 静态资源与 `/api`
- 对外一个 HTTPS 域名，设置 `PUBLIC_BASE_URL` / `API_BASE_URL` 为同一地址
- 前置 Nginx / 云负载均衡终结 TLS，并开启 `TRUST_PROXY=true`

**可选：前后端分离**

- API 单独域名；前端构建时设置 `VITE_API_BASE=https://api.example.com`
- `CORS_ORIGIN` 设为前端源；邮件追踪链接仍用 `API_BASE_URL`

## 环境变量

见仓库根目录 [`.env.example`](.env.example)。关键项：

| 变量 | 说明 |
| --- | --- |
| `PUBLIC_BASE_URL` | 员工可打开的落地/教育页基址 |
| `API_BASE_URL` | 打开像素与点击追踪基址 |
| `JWT_SECRET` | 生产必须自定义 |
| `DATA_DIR` | SQLite 与附件持久化目录 |
| `TRUST_PROXY` | 反代后建议 `true` |
| `SIMULATE_SEND` | 联调 `true`；真实发信前改 `false` |
| `SEED_ON_BOOT` | 空库首次灌演示数据，生产慎用 |

环境变量会在启动时写入 `settings`（覆盖库内同名项），便于 PaaS 注入而不改 UI。

## 健康检查

| 路径 | 用途 |
| --- | --- |
| `GET /health` | 存活 + 环境信息 JSON |
| `GET /healthz` | 存活纯文本 |
| `GET /readyz` | 就绪（能读 SQLite） |

负载均衡 / K8s 探针可挂 `/healthz` 与 `/readyz`。

## 本地生产模式试跑

```bash
npm run install:all
npm run build
# Windows PowerShell 示例
$env:NODE_ENV="production"
$env:JWT_SECRET="change-me-to-a-long-random-string"
$env:PUBLIC_BASE_URL="http://localhost:4000"
$env:API_BASE_URL="http://localhost:4000"
$env:SIMULATE_SEND="true"
npm start
```

浏览器打开 http://localhost:4000 ，探针：http://localhost:4000/healthz

## 演练期间必须常驻（关闭软件后点击无法落库）

邮件里的打开像素、点击链接、落地页提交都打到 **本机/服务器上的 API**（`/api/track/*`）。  
若只开 `npm run dev` / Cursor，**关掉窗口后进程退出**，员工再点钓鱼链接会出现：

- 页面打不开或连接被拒绝
- 打开/点击/中招数据**无法写入** SQLite

### 推荐方案（按可靠性排序）

| 方案 | 适用 | 做法 |
| --- | --- | --- |
| **A. Windows 常驻脚本（最快）** | 单机内网演练 | 见下方 `scripts/windows` |
| **B. Docker `restart: unless-stopped`** | 一台常开机器 | `docker compose up -d` |
| **C. 云主机 / 内网服务器 7×24** | 正式多场演练 | 见下文「云主机部署」 |

### Windows 常驻（方案 A）

```powershell
# 启动常驻（后台跑生产 API，关 Cursor 也不停）
powershell -ExecutionPolicy Bypass -File "D:\AI编程\钓鱼邮件\scripts\windows\start-always-on.ps1"

# 可选：登录开机自动拉起
powershell -ExecutionPolicy Bypass -File "D:\AI编程\钓鱼邮件\scripts\windows\install-startup-task.ps1"

# 停止
powershell -ExecutionPolicy Bypass -File "D:\AI编程\钓鱼邮件\scripts\windows\stop-always-on.ps1"
```

注意：

1. `PUBLIC_BASE_URL` / `API_BASE_URL` 必须写成**员工电脑能访问的地址**（如 `http://192.168.x.x:4000`），不能只写本机的 `localhost`（员工机器上的 localhost 不是你的服务器）。
2. 防火墙放行 TCP `4000`。
3. 演练结束前不要执行 stop；管理后台可继续用该地址打开（不必再开 Vite）。

### 方案 B（Docker）

```bash
docker compose up -d --build
```

`restart: unless-stopped` 会在机器重启后自动恢复服务。

适用阿里云 / 腾讯云 / 华为云 / AWS 等任意 Linux 云主机。架构：公网 HTTPS → Nginx → 本机 Docker 容器 `:4000`（前端静态 + API 同域）。

### 0. 准备

| 项 | 建议 |
| --- | --- |
| 规格 | 2 核 2G 起；系统盘 ≥ 40G |
| 系统 | Ubuntu 22.04 / 24.04 LTS |
| 安全组 | 放行 **22**（SSH）、**80**、**443**；不必对公网开放 4000 |
| 域名 | 如 `phish.example.com`，A 记录指向云主机公网 IP |
| 代码 | 用 `git` / `scp` 把本仓库拷到服务器，例如 `/opt/phishdrill` |

### 1. 安装 Docker 与 Nginx

```bash
# Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# 重新登录 SSH 后生效

# Nginx + Certbot（HTTPS）
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

### 2. 上传代码并配置环境变量

```bash
sudo mkdir -p /opt/phishdrill
# 在你的 Windows 本机打包上传，或：
# scp -r "D:\AI编程\钓鱼邮件\*" user@你的公网IP:/opt/phishdrill/
cd /opt/phishdrill
cp .env.example .env
nano .env   # 或 vim
```

`.env` 最少改这几项（把域名换成你的）：

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=4000
PUBLIC_BASE_URL=https://phish.example.com
API_BASE_URL=https://phish.example.com
JWT_SECRET=请换成至少32位的随机串
TRUST_PROXY=true
CORS_ORIGIN=*
SIMULATE_SEND=true
SEED_ON_BOOT=true
ORG_NAME=你的组织名称
```

说明：

- 首次空库用 `SEED_ON_BOOT=true` 灌演示账号/模板；上线并改完密码后改为 `false` 再重启。
- 仅联调保持 `SIMULATE_SEND=true`；要对真实邮箱发信时再改为 `false`，并在后台配置 SMTP。
- `PUBLIC_BASE_URL` / `API_BASE_URL` 必须是员工浏览器能打开的 **HTTPS 公网域名**，不要填 `localhost` 或内网 IP。

生成随机 JWT 示例：

```bash
openssl rand -hex 32
```

### 3. 构建并启动容器

```bash
cd /opt/phishdrill
docker compose up -d --build
docker compose ps
curl -sS http://127.0.0.1:4000/healthz
# 期望输出：ok
```

数据保存在 Docker 卷 `phish_data`（容器内 `/data`）。升级时只要不删该卷，SQLite 数据会保留。

### 4. Nginx 反代（先 HTTP，再签证书）

```bash
sudo tee /etc/nginx/sites-available/phishdrill <<'EOF'
server {
  listen 80;
  server_name phish.example.com;

  client_max_body_size 20m;

  location / {
    proxy_pass http://127.0.0.1:4000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
EOF

# 把上面 server_name 改成你的域名后再执行：
sudo ln -sf /etc/nginx/sites-available/phishdrill /etc/nginx/sites-enabled/phishdrill
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

申请 HTTPS（需域名已解析到本机）：

```bash
sudo certbot --nginx -d phish.example.com
```

Certbot 会改 Nginx 配置并自动续期。确认：

```bash
curl -sS https://phish.example.com/healthz
```

### 5. 分享给测试同事

浏览器打开：

`https://phish.example.com`

演示账号（`SEED_ON_BOOT=true` 时）：

| 用户 | 密码 | 角色 |
| --- | --- | --- |
| admin | Admin@123 | 系统管理员 |
| operator | Oper@123 | 业务操作员 |
| auditor | Audit@123 | 报告阅读者 |
| sec | Sec@123 | 部门安全员 |

**务必**：分享后立刻登录改密码；不要把真实 SMTP 授权码写进聊天记录。

### 6. 日常运维

```bash
# 看日志
docker compose -f /opt/phishdrill/docker-compose.yml logs -f --tail=200

# 更新代码后重建
cd /opt/phishdrill
git pull   # 或重新上传
docker compose up -d --build

# 备份数据卷（示例：导出 SQLite）
docker compose exec phishdrill ls -la /data
# 或在宿主机备份 volume
```

真实发信前检查清单：

1. `.env` 中 `SIMULATE_SEND=false`，并 `docker compose up -d`
2. 后台「系统设置」配置可用 SMTP
3. 安全组 / 云厂商放行出站 **465/587**
4. 邮件网关对演练发件域、落地页域名做白名单（可在「系统集成」导出说明；该模块若禁用则按文档手工配置）

## Docker Compose（精简）

```bash
cp .env.example .env
# 编辑 JWT_SECRET、PUBLIC_BASE_URL、API_BASE_URL

docker compose up -d --build
```

数据卷 `phish_data` 挂载到容器内 `/data`。升级时保留该卷即可保留库。

## Nginx 反代示例（已含证书时）

```nginx
server {
  listen 443 ssl http2;
  server_name phish.example.com;
  # ssl_certificate ...;  # 通常由 certbot 写入

  client_max_body_size 20m;

  location / {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

应用侧：`TRUST_PROXY=true`，`PUBLIC_BASE_URL=https://phish.example.com`。

## 云厂商注意点

1. **持久化**：SQLite 必须落在持久卷；无状态多副本会导致数据分裂，当前设计适合 **单实例**。
2. **出站 SMTP**：真实发信需放行 465/587；部分 VPC 默认禁出站邮件端口。
3. **员工可达性**：追踪链接域名须被员工终端与邮件网关放行（见「集成」白名单导出）。
4. **密钥轮换**：更换 `JWT_SECRET` 会使已有会话失效。
5. **首次账号**：`SEED_ON_BOOT=true` 或手动 `npm run seed --prefix server`；上线后立刻改默认密码。

## Node 版本

后端使用 `node:sqlite`（`--experimental-sqlite`），请使用 **Node.js 22+**。Docker 镜像基于 `node:22-bookworm-slim`。
