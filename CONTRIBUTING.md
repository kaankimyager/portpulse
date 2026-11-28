# Contributing to PortPulse

Contributions are welcome!

## Development

```bash
npm install
npm run typecheck
npm test
```

## Guidelines

- Keep **zero runtime dependencies** in `package.json`.
- Maintain strict TypeScript settings (`strict: true`, `noUncheckedIndexedAccess: true`).
- Add tests in `test/` using local `node:http` test servers so CI stays fast and deterministic.
