import { existsSync, readFileSync } from 'node:fs';
import { runBenchmark } from './bench.js';
import { checkEndpoints, type EndpointTarget } from './health.js';
import {
  formatBenchmarkMarkdown,
  formatBenchmarkReport,
  formatHealthMarkdown,
  formatHealthReport,
} from './reporter.js';

export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const DEFAULT_IO: CliIO = {
  stdout: (text) => process.stdout.write(`${text}\n`),
  stderr: (text) => process.stderr.write(`${text}\n`),
};

const VERSION = '1.0.0';

const HELP_TEXT = `
PortPulse v${VERSION} — Zero-dependency HTTP/API benchmarker & endpoint health checker

Usage:
  portpulse bench <url> [options]
  portpulse check <url...> [options]

Commands:
  bench      Run a concurrent latency benchmark with p50/p95/p99 stats & histogram
  check      Verify HTTP status, latency SLA, and response body for one or more endpoints

Benchmark Options:
  -n, --requests <num>      Total requests to send (default: 50)
  -c, --concurrency <num>   Concurrent workers (default: 10)
  -X, --method <verb>       HTTP method (default: GET)
  -H, --header <k:v>        Add request header (repeatable)
  -d, --body <string>       Request body payload
  --timeout <ms>            Per-request timeout in ms (default: 10000)
  --max-p95 <ms>            Fail (exit 1) if p95 latency exceeds threshold

Health Check Options:
  --config <path>           JSON file with array of endpoint targets
  --expect-status <code>    Expected HTTP status code (default: 200)
  --max-latency <ms>        Fail if endpoint latency exceeds threshold
  --contains <text>         Require response body to include substring

Output Options:
  --json                    Emit machine-readable JSON
  --markdown                Emit Markdown summary table
  --no-color                Disable ANSI colors
  -v, --version             Show version
  -h, --help                Show this help
`.trim();

interface ParsedCli {
  command: string | undefined;
  positionals: string[];
  flags: Record<string, string | boolean>;
  headers: Record<string, string>;
}

function parseArgs(argv: string[]): ParsedCli {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  const headers: Record<string, string> = {};
  let command: string | undefined;

  const valueFlags = new Set([
    'requests',
    'concurrency',
    'method',
    'body',
    'timeout',
    'max-p95',
    'config',
    'expect-status',
    'max-latency',
    'contains',
  ]);

  const shortMap: Record<string, string> = {
    n: 'requests',
    c: 'concurrency',
    X: 'method',
    d: 'body',
    h: 'help',
    v: 'version',
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token) continue;

    if (token === '-H' || token === '--header') {
      const headerVal = argv[++i];
      if (headerVal) {
        const sep = headerVal.indexOf(':');
        if (sep !== -1) {
          headers[headerVal.slice(0, sep).trim()] = headerVal.slice(sep + 1).trim();
        }
      }
      continue;
    }

    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const name = token.slice(2);
        if (valueFlags.has(name) && argv[i + 1] !== undefined) {
          flags[name] = argv[++i] as string;
        } else {
          flags[name] = true;
        }
      }
    } else if (token.startsWith('-') && token.length === 2) {
      const mapped = shortMap[token[1] ?? ''];
      if (mapped) {
        if (valueFlags.has(mapped) && argv[i + 1] !== undefined) {
          flags[mapped] = argv[++i] as string;
        } else {
          flags[mapped] = true;
        }
      }
    } else if (!command) {
      command = token;
    } else {
      positionals.push(token);
    }
  }

  return { command, positionals, flags, headers };
}

function numFlag(flags: Record<string, string | boolean>, key: string): number | undefined {
  const raw = flags[key];
  if (typeof raw !== 'string') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function runCli(argv: string[], io: CliIO = DEFAULT_IO): Promise<number> {
  const { command, positionals, flags, headers } = parseArgs(argv);

  if (flags.version) {
    io.stdout(VERSION);
    return 0;
  }

  if (flags.help || !command) {
    io.stdout(HELP_TEXT);
    return 0;
  }

  const asJson = Boolean(flags.json);
  const asMarkdown = Boolean(flags.markdown);
  const useColor = !flags['no-color'] && !process.env.NO_COLOR;

  switch (command) {
    case 'bench': {
      const url = positionals[0];
      if (!url) {
        io.stderr('Error: Missing target URL. Example: portpulse bench https://api.example.com/health');
        return 1;
      }

      const benchOpts: Parameters<typeof runBenchmark>[0] = {
        url,
        headers,
      };
      const reqs = numFlag(flags, 'requests');
      const conc = numFlag(flags, 'concurrency');
      const timeout = numFlag(flags, 'timeout');
      const maxP95 = numFlag(flags, 'max-p95');
      if (reqs !== undefined) benchOpts.requests = reqs;
      if (conc !== undefined) benchOpts.concurrency = conc;
      if (timeout !== undefined) benchOpts.timeoutMs = timeout;
      if (maxP95 !== undefined) benchOpts.maxP95Ms = maxP95;
      if (typeof flags.method === 'string') benchOpts.method = flags.method;
      if (typeof flags.body === 'string') benchOpts.body = flags.body;

      const result = await runBenchmark(benchOpts);

      if (asJson) {
        io.stdout(JSON.stringify(result, null, 2));
      } else if (asMarkdown) {
        io.stdout(formatBenchmarkMarkdown(result));
      } else {
        io.stdout(formatBenchmarkReport(result, { color: useColor }));
      }

      return result.slaPassed ? 0 : 1;
    }

    case 'check': {
      let targets: EndpointTarget[] = [];

      if (typeof flags.config === 'string') {
        if (!existsSync(flags.config)) {
          io.stderr(`Error: Config file not found: ${flags.config}`);
          return 1;
        }
        try {
          targets = JSON.parse(readFileSync(flags.config, 'utf8')) as EndpointTarget[];
        } catch (err) {
          io.stderr(`Error: Invalid JSON in config file: ${(err as Error).message}`);
          return 1;
        }
      } else {
        const expectedStatus = numFlag(flags, 'expect-status');
        const maxLatencyMs = numFlag(flags, 'max-latency');
        const timeoutMs = numFlag(flags, 'timeout');
        const bodyContains = typeof flags.contains === 'string' ? flags.contains : undefined;

        targets = positionals.map((url) => {
          const t: EndpointTarget = { url, headers };
          if (expectedStatus !== undefined) t.expectedStatus = expectedStatus;
          if (maxLatencyMs !== undefined) t.maxLatencyMs = maxLatencyMs;
          if (timeoutMs !== undefined) t.timeoutMs = timeoutMs;
          if (bodyContains !== undefined) t.bodyContains = bodyContains;
          return t;
        });
      }

      if (targets.length === 0) {
        io.stderr('Error: Provide at least one URL or --config <path>.');
        return 1;
      }

      const report = await checkEndpoints(targets);

      if (asJson) {
        io.stdout(JSON.stringify(report, null, 2));
      } else if (asMarkdown) {
        io.stdout(formatHealthMarkdown(report));
      } else {
        io.stdout(formatHealthReport(report, { color: useColor }));
      }

      return report.ok ? 0 : 1;
    }

    default: {
      io.stderr(`Unknown command: "${command}". Run "portpulse --help" for usage.`);
      return 1;
    }
  }
}
