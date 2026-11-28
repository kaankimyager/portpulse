import { performance } from 'node:perf_hooks';
import { buildHistogram, computeLatencyStats, type HistogramBucket, type LatencyStats } from './stats.js';

export interface BenchmarkOptions {
  url: string;
  /** Total number of HTTP requests to execute. Default: `50`. */
  requests?: number;
  /** Number of concurrent workers. Default: `10`. */
  concurrency?: number;
  /** HTTP method. Default: `"GET"`. */
  method?: string;
  /** Custom HTTP headers. */
  headers?: Record<string, string>;
  /** Optional request body string. */
  body?: string;
  /** Per-request timeout in milliseconds. Default: `10000`. */
  timeoutMs?: number;
  /** Optional SLA threshold: fail if p95 exceeds this value (ms). */
  maxP95Ms?: number;
}

export interface BenchmarkResult {
  url: string;
  method: string;
  totalRequests: number;
  concurrency: number;
  durationMs: number;
  requestsPerSecond: number;
  successCount: number;
  errorCount: number;
  totalBytes: number;
  statusCodes: Record<string, number>;
  errors: Record<string, number>;
  latency: LatencyStats;
  histogram: HistogramBucket[];
  slaPassed: boolean;
}

async function executeRequest(
  url: string,
  method: string,
  headers: Record<string, string>,
  body: string | undefined,
  timeoutMs: number
): Promise<{ ok: boolean; status?: number; bytes: number; latencyMs: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const init: RequestInit = {
      method,
      headers,
      signal: controller.signal,
    };
    if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
      init.body = body;
    }

    const response = await fetch(url, init);
    const buf = await response.arrayBuffer();
    const latencyMs = performance.now() - start;

    return {
      ok: response.status >= 200 && response.status < 400,
      status: response.status,
      bytes: buf.byteLength,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = performance.now() - start;
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Timeout after ${timeoutMs}ms`
          : err.message
        : String(err);
    return {
      ok: false,
      bytes: 0,
      latencyMs,
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run a concurrent HTTP benchmark against a target URL.
 */
export async function runBenchmark(options: BenchmarkOptions): Promise<BenchmarkResult> {
  const totalRequests = Math.max(1, options.requests ?? 50);
  const concurrency = Math.max(1, Math.min(totalRequests, options.concurrency ?? 10));
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = options.headers ?? {};
  const timeoutMs = options.timeoutMs ?? 10_000;

  let nextIndex = 0;
  let successCount = 0;
  let errorCount = 0;
  let totalBytes = 0;
  const latencies: number[] = [];
  const statusCodes: Record<string, number> = {};
  const errors: Record<string, number> = {};

  const wallStart = performance.now();

  const worker = async () => {
    while (true) {
      const current = nextIndex++;
      if (current >= totalRequests) break;

      const res = await executeRequest(options.url, method, headers, options.body, timeoutMs);
      latencies.push(res.latencyMs);
      totalBytes += res.bytes;

      if (res.status !== undefined) {
        const key = String(res.status);
        statusCodes[key] = (statusCodes[key] ?? 0) + 1;
      }

      if (res.ok) {
        successCount++;
      } else {
        errorCount++;
        const errKey = res.error ?? `HTTP ${res.status ?? 'UNKNOWN'}`;
        errors[errKey] = (errors[errKey] ?? 0) + 1;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const durationMs = Math.max(0.01, performance.now() - wallStart);
  const latency = computeLatencyStats(latencies);
  const histogram = buildHistogram(latencies, 6);
  const requestsPerSecond = Math.round((totalRequests / (durationMs / 1000)) * 100) / 100;

  const slaPassed =
    errorCount === 0 && (options.maxP95Ms === undefined || latency.p95 <= options.maxP95Ms);

  return {
    url: options.url,
    method,
    totalRequests,
    concurrency,
    durationMs: Math.round(durationMs * 100) / 100,
    requestsPerSecond,
    successCount,
    errorCount,
    totalBytes,
    statusCodes,
    errors,
    latency,
    histogram,
    slaPassed,
  };
}
