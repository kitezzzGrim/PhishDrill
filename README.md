# PhishDrill · 钓鱼邮件安全意识演练平台

[English](README.en.md) | 简体中文

![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D22-3c873a.svg)
![React](https://img.shields.io/badge/React-18-61dafb.svg)
![SQLite](https://img.shields.io/badge/SQLite-3-003b57.svg)
![Docker](https://img.shields.io/badge/Docker-ready-2496ed.svg)
![CI](https://github.com/kitezzzGrim/PhishDrill/actions/workflows/ci.yml/badge.svg)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

> **免责声明：** 本项目仅用于经授权的安全意识演练、教学与安全研究，禁止用于真实钓鱼或未授权凭据收集。请务必阅读文末[使用声明](#使用声明)。

面向企业私有部署的钓鱼邮件安全意识演练平台，覆盖邮件投放、行为追踪、落地页、培训闭环、合规报表与系统集成骨架。当前版本：**v1.0.0**。

**English:** PhishDrill is a self-hosted phishing simulation platform for authorized security awareness training, covering campaign delivery, behavior tracking, landing pages, training closure, and compliance reporting. See [README.en.md](README.en.md) for the English documentation.

## 界面预览

![总览看板](screenshots/02-dashboard.png)

<table>
  <tr>
    <td align="center"><b>登录页</b><br><a href="screenshots/01-login.png"><img src="screenshots/01-login.png" width="430" alt="登录页"></a></td>
    <td align="center"><b>演练投放</b><br><a href="screenshots/03-campaigns.png"><img src="screenshots/03-campaigns.png" width="430" alt="演练投放"></a></td>
  </tr>
  <tr>
    <td align="center"><b>演练详情</b><br><a href="screenshots/04-campaign-detail.png"><img src="screenshots/04-campaign-detail.png" width="430" alt="演练详情"></a></td>
    <td align="center"><b>人员管理</b><br><a href="screenshots/07-persons.png"><img src="screenshots/07-persons.png" width="430" alt="人员管理"></a></td>
  </tr>
  <tr>
    <td align="center"><b>中招凭证</b><br><a href="screenshots/08-credentials.png"><img src="screenshots/08-credentials.png" width="430" alt="中招凭证"></a></td>
    <td align="center"><b>模板库</b><br><a href="screenshots/05-templates.png"><img src="screenshots/05-templates.png" width="430" alt="模板库"></a></td>
  </tr>
  <tr>
    <td align="center"><b>落地页模板</b><br><a href="screenshots/06-landing-pages.png"><img src="screenshots/06-landing-pages.png" width="430" alt="落地页模板"></a></td>
    <td align="center"><b>报告中心</b><br><a href="screenshots/09-reports.png"><img src="screenshots/09-reports.png" width="430" alt="报告中心"></a></td>
  </tr>
  <tr>
    <td align="center"><b>创建演练</b><br><a href="screenshots/10-campaign-new.png"><img src="screenshots/10-campaign-new.png" width="430" alt="创建演练"></a></td>
    <td align="center"><b>系统设置</b><br><a href="screenshots/11-settings.png"><img src="screenshots/11-settings.png" width="430" alt="系统设置"></a></td>
  </tr>
  <tr>
    <td align="center"><b>用户端落地页</b><br><a href="screenshots/12-user-landing.png"><img src="screenshots/12-user-landing.png" width="230" alt="用户端落地页"></a></td>
    <td align="center"><b>教育复盘页</b><br><a href="screenshots/13-education.png"><img src="screenshots/13-education.png" width="430" alt="教育复盘页"></a></td>
  </tr>
</table>

> 截图中的姓名、邮箱、账号、密码、手机号、IP 与组织名称均为演示数据；页面中的统计数据为演示实例数据。

## 核心能力

- **邮件投放**：SMTP 真实发送 / 模拟发送、定时与分批投放、速率限制、冷却期检测、暂停与紧急回收。
- **行为追踪**：送达、打开、点击、下载、提交、举报、培训全链路事件；记录设备、浏览器、操作系统、内外网与来源 IP。
- **场景模板**：内置高仿真邮件模板与落地页模板，支持自定义 HTML、变量替换与二维码载体。
- **受众管理**：按单位、部门、岗位、职级筛选；支持 CSV / Excel 批量导入与去重。
- **培训闭环**：员工提交后进入即时教育页，完成课程与测验，成绩自动回传演练后台。
- **报告与导出**：合规风格报告、CSV / Excel 导出、Word / PDF 打印，支持部门风险与人员画像分析。
- **权限体系**：系统管理员、业务操作员、部门安全员、报告阅读者四类角色。
- **系统集成**：身份源同步、SIEM Webhook、审计日志与邮件网关白名单配置（部分为接口预留）。

## 为什么选择 PhishDrill

| 维度 | 说明 |
| --- | --- |
| **私有部署** | 数据不出内网；支持 Docker Compose、Linux 脚本与 systemd 常驻 |
| **全链路追踪** | 送达 → 打开 → 点击 → 下载 → 提交 → 举报 → 教育 |
| **培训闭环** | 即时教育页、课程、测验、成绩回传与培训任务跟进 |
| **合规报表** | 演练报告、部门/岗位/职级风险分析、CSV/Excel/Word/PDF 导出 |
| **本地化** | 中文界面与面向国内企业场景的演练模板 |
| **权限与审计** | 四类角色、部门数据隔离、审计日志 |
| **可扩展** | 身份源、SIEM、邮件网关白名单等集成接口 |

## 技术栈

- **前端**：React 18、TypeScript、Vite、Tailwind CSS、Recharts、Zustand
- **后端**：Node.js 22+、Express、`node:sqlite`、Nodemailer、JWT
- **数据库**：SQLite（默认 `server/data/platform.db`，可通过 `DATA_DIR` 指定持久化目录）

## 快速启动

### 环境要求

- Node.js **22+**（后端使用 `node:sqlite`，需要 `--experimental-sqlite`）
- npm

### 本地运行

```bash
git clone https://github.com/kitezzzGrim/PhishDrill.git
cd PhishDrill

npm install
npm run install:all
npm run seed --prefix server
npm run dev
```

- 前端：<http://localhost:5173>
- API：<http://localhost:4000>

### 演示账号

| 用户 | 密码 | 角色 |
| --- | --- | --- |
| admin | Admin@123 | 系统管理员 |
| operator | Oper@123 | 业务操作员 |
| auditor | Audit@123 | 报告阅读者 |
| sec | Sec@123 | 部门安全员 |

> 以上仅为本地演示账号。生产部署前请修改全部默认密码，并确保后台仅对授权人员开放。

### 体验路径

1. 登录后进入 **演练投放 → 创建演练**。
2. 选择邮件模板、落地页模板与目标部门。
3. 启动投放（可先用“模拟发送”验证流程）。
4. 在演练详情中查看人员的打开、点击、提交等行为。
5. 员工在落地页提交后进入即时教育页，完成后可在报告中心生成演练报告。

### 生产部署

请先阅读 [DEPLOY.md](DEPLOY.md) 与 [Linux部署说明.txt](Linux部署说明.txt)。生产环境至少需要：

- 设置强随机 `JWT_SECRET` 与员工可访问的 `PUBLIC_BASE_URL` / `API_BASE_URL`；
- 通过 HTTPS 暴露服务，并限制管理端与“中招凭证”页面的访问范围；
- 绑定真实 SMTP 前先使用模拟发送完成联调；
- 使用 systemd、Docker 或进程守护方案常驻运行，避免演练期间服务中断。

Docker Compose 启动示例：

```bash
cp .env.example .env
# 编辑 .env，至少修改 JWT_SECRET、PUBLIC_BASE_URL、API_BASE_URL
docker compose up -d --build
```

Linux 一键部署：

```bash
./scripts/linux/start.sh                # 前台启动
sudo ./scripts/linux/install-systemd.sh # 注册为 systemd 常驻服务
```

## 目录结构

```text
.
├── client/            # React 管理端 + 员工端页面
├── server/            # Express API、追踪、发信、SQLite 数据层
├── scripts/linux/     # Linux 启动与 systemd 部署脚本
├── screenshots/       # 界面截图
├── docs/              # 社交预览图与 GitHub 配置说明
├── .github/           # Issue / PR 模板与 CI
├── DEPLOY.md          # 云端 / Docker 部署说明
├── Linux部署说明.txt   # Linux 部署说明
├── README.en.md       # English documentation
├── ROADMAP.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── CHANGELOG.md
├── LICENSE
├── NOTICE
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
└── README.md
```

## 数据与隐私说明

- 截图使用本地演示实例生成；人员、邮箱、账号、密码、手机号、IP 与组织名称均为演示数据。
- 平台在 `credential_submit` 事件中会保存落地页提交字段，管理端“中招凭证”页面可查看，用于授权演练取证。该数据属于**高敏感数据**：请限制访问、按组织要求加密存储，并在演练结束后及时归档或删除。
- 请勿将演练中获取的凭据、个人信息用于绩效考核、公开羞辱或任何与演练目的无关的用途。

## Roadmap

当前版本 **v1.0.0**。详细计划见 [ROADMAP.md](ROADMAP.md)。

- **v1.0（当前）**：核心平台、模板库、落地页、培训闭环、报告、RBAC、Docker/Linux 部署、GitHub Actions CI。
- **v1.1**：自动化测试、English UI、SSO/LDAP、SIEM 增强。
- **v1.2**：更多报告模板、API 文档、插件机制。
- **长期**：多租户、进阶分析、更多集成。

> Roadmap 是规划，可能随社区反馈调整；欢迎在 Issues / Discussions 中提出需求。

## 贡献

欢迎 Issue、PR、模板和文档改进。开始前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

- 提交前请确认不包含真实客户数据、真实凭据、内部域名或未授权的钓鱼模板。
- 新功能请附上使用场景、截图或测试说明。
- 适合新手的任务会在 Issues 中标记 `good first issue`。

## 安全

请通过 GitHub Security Advisories 私下报告漏洞，不要公开提交可利用细节。详见 [SECURITY.md](SECURITY.md)。

## License

本项目采用 [Apache License 2.0](LICENSE)。

## Star

如果 PhishDrill 对你有帮助，欢迎 Star、分享给做企业安全意识培训的同事，或直接提 Issue / PR。

## 使用声明

本项目仅用于**经授权的钓鱼邮件安全意识演练、教学与安全研究**。

- 禁止用于真实钓鱼、未授权的凭据收集、账号接管或其他违法用途。
- 使用前应获得资产所有者与相关管理部门的明确授权，并遵守所在地法律法规及组织内部制度。
- 演练邮件的标题、发件人、落地页和发送范围应保持在授权范围内；发现异常应立即暂停。
- 因未授权使用、配置不当或数据保管不当造成的后果由使用者自行承担。
