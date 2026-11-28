# ⚡ PortPulse

**Zero-dependency HTTP/API latency benchmarker, p50/p95/p99 percentile analyzer, and endpoint health checker CLI for Node.js & TypeScript.**

[![CI](https://github.com/kaankimyager/portpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/kaankimyager/portpulse/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#-features)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## ✨ Features

- **Concurrent HTTP Benchmarking (`bench`)** — Send concurrent requests with native Node.js `fetch`, measure throughput (`req/s`), status code breakdown, transferred bytes, and **min / mean / p50 / p90 / p95 / p99 / max** latency.
- **ASCII Latency Histogram** — Visualize latency distribution directly in your terminal.
- **Multi-Endpoint Health Checks (`check`)** — Assert expected HTTP status codes, latency SLA limits, and response body substrings across one or many endpoints (via CLI flags or JSON config).
- **CI Performance Gates** — Fail builds automatically when p95 latency exceeds `--max-p95 <ms>` or any endpoint fails health checks.
- **Flexible Reporters** — Human-readable ANSI terminal output, `--markdown` tables for PR comments, and `--json` for scripts & pipelines.

---

## 🚀 Quick Start

```bash
npm install portpulse
```

Or run via CLI:

```bash
# Benchmark an endpoint with 100 requests across 20 concurrent workers
npx portpulse bench https://api.example.com/health -n 100 -c 20 --max-p95 250

# Check multiple endpoints with status & body assertions
npx portpulse check https://api.example.com/health --expect-status 200 --contains "ok" --max-latency 500

# Export benchmark summary as a Markdown table (great for GitHub PRs)
npx portpulse bench https://api.example.com/health -n 50 -c 10 --markdown
```

### Example Terminal Output

```text
PortPulse Benchmark — GET https://api.example.com/health
100 requests | concurrency 20 | duration 412.6ms

Summary:
  Throughput:   242.37 req/s
  Success/Err:  100 ok / 0 errors
  Transferred:  14.8 KB

Latency (ms):
  min 12.4  |  mean 41.2  |  p50 38.9  |  p95 79.4  |  p99 94.1  |  max 101.2

Latency Distribution:
  12.4–27.2ms        ████████████                 18
  27.2–42.0ms        ████████████████████████████ 42
  42.0–56.8ms        ████████████████             24
  56.8–71.6ms        ██████                       9
  71.6–86.4ms        ███                          5
  86.4–101.2ms       █                            2

Status Codes: 200: 100
```

---

## 📦 Programmatic TypeScript API

```ts
import { runBenchmark, checkEndpoints } from 'portpulse';

// 1. Run a benchmark
const bench = await runBenchmark({
  url: 'https://api.example.com/health',
  requests: 100,
  concurrency: 15,
  maxP95Ms: 250,
});

console.log(`p95: ${bench.latency.p95}ms | throughput: ${bench.requestsPerSecond} req/s`);

// 2. Run a multi-endpoint health suite
const health = await checkEndpoints([
  { name: 'API', url: 'https://api.example.com/health', expectedStatus: 200, maxLatencyMs: 300 },
  { name: 'Auth', url: 'https://auth.example.com/ready', bodyContains: 'ready' },
]);

if (!health.ok) {
  process.exit(1);
}
```

---

## 🏗️ Project Structure

```text
portpulse/
├── bin/portpulse.mjs          # Executable CLI entrypoint
├── src/
│   ├── stats.ts               # Percentiles (p50/p90/p95/p99), stdDev & histogram binning
│   ├── bench.ts               # Concurrent HTTP benchmarker & SLA evaluator
│   ├── health.ts              # Multi-endpoint health check engine
│   ├── reporter.ts            # ANSI terminal, Markdown table & JSON formatters
│   ├── cli.ts                 # Zero-dependency CLI argument parser & router
│   └── index.ts               # Public TypeScript library exports
├── test/                      # Local HTTP server integration & unit tests (node:test)
└── .github/workflows/ci.yml   # GitHub Actions CI matrix (Node 20 & 22)
```

---

## 🧪 Development

```bash
npm install
npm run typecheck
npm test
```

## 📄 License

MIT © 2026 kaankimyager
