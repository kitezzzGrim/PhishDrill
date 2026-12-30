# Contributing to PhishDrill

Thanks for your interest in PhishDrill. Contributions of code, documentation, templates, bug reports, and deployment notes are welcome.

## Code of conduct

By participating, you agree to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Before you contribute

- Use PhishDrill only for authorized security awareness training and authorized testing.
- Do not submit real customer data, real credentials, internal domains, or phishing templates that target an organization without permission.
- Do not include secrets, tokens, `.env` files, databases, or production logs in an issue or pull request.
- For security vulnerabilities, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Development setup

Requirements: Node.js 22+ and npm.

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

The project does not yet have a complete automated test suite. Please add tests when you can, and at minimum run `npm run build` and verify the affected flows manually.

## Pull requests

1. Fork the repository and create a focused branch.
2. Keep changes small and describe the use case.
3. Update documentation, screenshots, or the changelog when behavior changes.
4. Make sure the client build succeeds and the server starts.
5. Confirm that no real data, credentials, or secrets are included.
6. Link related issues and include testing notes.

## Commit messages

Use clear, imperative messages. Examples:

- `feat: add campaign clone API`
- `fix: escape landing page template variables`
- `docs: add Docker troubleshooting notes`
- `chore: update dependencies`

## License

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
