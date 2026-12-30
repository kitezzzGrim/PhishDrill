# PhishDrill · Phishing Simulation & Security Awareness Platform

English | [简体中文](README.md)

![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D22-3c873a.svg)
![React](https://img.shields.io/badge/React-18-61dafb.svg)
![SQLite](https://img.shields.io/badge/SQLite-3-003b57.svg)
![Docker](https://img.shields.io/badge/Docker-ready-2496ed.svg)
![CI](https://github.com/kitezzzGrim/PhishDrill/actions/workflows/ci.yml/badge.svg)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

> **Disclaimer:** PhishDrill is intended only for authorized security awareness training, education, and security research. Do not use it for real phishing, unauthorized credential collection, account takeover, or any illegal activity. Read the full [Usage Statement](README.md#使用声明) before use.

PhishDrill is a self-hosted phishing simulation platform for enterprises. It covers campaign delivery, behavior tracking, landing pages, training closure, compliance reporting, and integration hooks. Current version: **v1.0.0**.

The current UI and built-in templates are Chinese-first; an English UI is on the roadmap.

## Screenshots

![Dashboard](screenshots/02-dashboard.png)

| Campaigns | Credentials |
|:---:|:---:|
| [![Campaigns](screenshots/03-campaigns.png)](screenshots/03-campaigns.png) | [![Credentials](screenshots/08-credentials.png)](screenshots/08-credentials.png) |
| **Personnel** | **Reports** |
| [![Personnel](screenshots/07-persons.png)](screenshots/07-persons.png) | [![Reports](screenshots/09-reports.png)](screenshots/09-reports.png) |

See the [full screenshot gallery](README.md#界面预览). All names, emails, accounts, phone numbers, IP addresses, and organization names shown are demo data.

## Features

- **Campaign delivery**: real SMTP or simulated sending, scheduling, batching, rate limiting, cooldown detection, pause and emergency recall.
- **Behavior tracking**: delivery, open, click, download, submit, report, and training events with device, browser, OS, network, and source IP metadata.
- **Templates**: built-in email and landing-page templates, custom HTML, variables, and QR-code carriers.
- **Audience management**: filter by company, department, position, and rank; CSV / Excel import with deduplication.
- **Training loop**: immediate education page after submission, courses, quizzes, and score reporting.
- **Reporting**: compliance-style reports, CSV / Excel export, Word / PDF printing, department and personnel risk analysis.
- **RBAC & audit**: admin, operator, department security officer, and report reader roles; audit logs.
- **Integrations**: identity source, SIEM webhook, and mail-gateway allowlist interfaces (partially scaffolded).

## Why PhishDrill

| Area | What you get |
| --- | --- |
| **Self-hosted** | Data stays inside your network; Docker Compose, Linux scripts, and systemd deployment |
| **End-to-end tracking** | Delivery → open → click → download → submit → report → education |
| **Training closure** | Instant education, courses, quizzes, score feedback, and training follow-up |
| **Compliance reporting** | Exercise reports, department/position/rank risk analysis, CSV/Excel/Word/PDF export |
| **Localization** | Chinese-first UI and templates for real enterprise scenarios |
| **RBAC & audit** | Four roles, department isolation, and audit logs |
| **Extensible** | Identity source, SIEM, and mail-gateway allowlist hooks |

## Tech stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, Zustand
- **Backend**: Node.js 22+, Express, `node:sqlite`, Nodemailer, JWT
- **Database**: SQLite (`server/data/platform.db` by default; override with `DATA_DIR`)

## Quick start

### Requirements

- Node.js **22+** (`node:sqlite` requires `--experimental-sqlite`)
- npm

### Run locally

```bash
git clone https://github.com/kitezzzGrim/PhishDrill.git
cd PhishDrill

npm install
npm run install:all
npm run seed --prefix server
npm run dev
```

- Frontend: <http://localhost:5173>
- API: <http://localhost:4000>

### Demo accounts

| User | Password | Role |
| --- | --- | --- |
| admin | Admin@123 | System administrator |
| operator | Oper@123 | Business operator |
| auditor | Audit@123 | Report reader |
| sec | Sec@123 | Department security officer |

> These are local demo accounts only. Change all default passwords before production use and restrict access to authorized personnel.

### Production deployment

Read [DEPLOY.md](DEPLOY.md) and [Linux部署说明.txt](Linux部署说明.txt) first. A production deployment should at least:

- set a strong random `JWT_SECRET` and employee-reachable `PUBLIC_BASE_URL` / `API_BASE_URL`;
- expose the service over HTTPS and restrict access to the admin and credential-evidence pages;
- validate the flow with simulated sending before binding a real SMTP account;
- keep the service running with systemd, Docker, or another process supervisor during an exercise.

Docker Compose:

```bash
cp .env.example .env
# edit .env: at minimum JWT_SECRET, PUBLIC_BASE_URL, API_BASE_URL
docker compose up -d --build
```

Linux scripts:

```bash
./scripts/linux/start.sh                # foreground
sudo ./scripts/linux/install-systemd.sh # register as a systemd service
```

## Data & privacy

- Screenshots use a local demo instance; all names, emails, accounts, passwords, phone numbers, IP addresses, and organization names are demo data.
- The platform stores submitted landing-page fields in `credential_submit` events, viewable in the admin "Credentials" page for authorized exercise evidence. Treat this as **highly sensitive data**: restrict access, encrypt at rest as required, and archive or delete it after the exercise.
- Do not use credentials or personal information collected during an exercise for performance reviews, public shaming, or any purpose unrelated to the exercise.

## Roadmap

Current version: **v1.0.0**. See [ROADMAP.md](ROADMAP.md).

- **v1.0 (current)**: core platform, templates, landing pages, training loop, reports, RBAC, Docker/Linux deployment, GitHub Actions CI.
- **v1.1**: automated tests, English UI, SSO/LDAP, SIEM enhancements.
- **v1.2**: more report templates, API docs, plugin mechanism.
- **Long term**: multi-tenancy, advanced analytics, and more integrations.

> The roadmap is a plan and may change with community feedback. Open an issue or discussion with your use case.

## Contributing

Issues, PRs, templates, and documentation improvements are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first.

- Do not include real customer data, real credentials, internal domains, or unauthorized phishing templates.
- Include the use case, screenshots, or test notes for new features.
- Beginner-friendly tasks are labeled `good first issue`.

## Security

Please report vulnerabilities privately through GitHub Security Advisories instead of opening a public issue with exploit details. See [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [Apache License 2.0](LICENSE).

## Star

If PhishDrill helps you, please star the repository, share it with colleagues working on security awareness, or open an issue / PR.
