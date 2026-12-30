# Security Policy

PhishDrill is a security awareness platform that intentionally simulates phishing flows. We take the security of the software and the data it processes seriously.

## Supported versions

| Version | Supported |
| --- | --- |
| v1.0.x | Yes |
| Older versions | Best effort |

## Reporting a vulnerability

Please report security vulnerabilities privately through GitHub Security Advisories:

<https://github.com/kitezzzGrim/PhishDrill/security/advisories/new>

Do not open a public issue containing exploit details, credentials, personal data, or a working proof of concept.

Please include:

- affected version and deployment mode;
- a clear description of the impact;
- steps to reproduce, if possible;
- relevant logs or screenshots without secrets or personal data;
- any proposed fix or mitigation.

## Scope

Examples of in-scope issues:

- authentication or authorization bypass;
- role and department isolation failures;
- SQL injection, XSS, CSRF, SSRF, path traversal, or unsafe file handling;
- exposure of `credential_submit` fields, tokens, audit logs, or other sensitive data;
- privilege escalation, insecure JWT handling, or unsafe redirects;
- template injection or other code execution risks;
- security issues in the deployment scripts or default configuration.

## Out of scope

- The intended phishing templates, landing pages, and simulated credential capture flows;
- demo data, demo accounts, and documented default credentials;
- self-XSS or issues requiring an administrator to paste attacker-controlled content into their own browser;
- missing security headers without a demonstrated impact;
- denial of service caused by an authorized administrator;
- vulnerabilities in third-party dependencies without a demonstrated exploit path (report those upstream as well).

## Safe research

Good-faith research is welcome. Do not access, modify, or exfiltrate data that you do not own or have explicit permission to test. Do not use PhishDrill against people or organizations without authorization.

## Sensitive data

The `credential_submit` event stores submitted landing-page fields for authorized exercise evidence. Treat the database and the "Credentials" page as highly sensitive: restrict access, encrypt at rest as required, and archive or delete the data after the exercise.
