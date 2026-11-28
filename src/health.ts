import { performance } from 'node:perf_hooks';

export interface EndpointTarget {
  name?: string;
  url: string;
  method?: string;
  headers?: Record<string, string>;
  expectedStatus?: number;
  maxLatencyMs?: number;
  bodyContains?: string;
  timeoutMs?: number;
}

export interface HealthCheckResult {
  name: string;
  url: string;
  ok: boolean;
  status: number | null;
  latencyMs: number;
  failures: string[];
}

export interface HealthSuiteReport {
  ok: boolean;
  checkedAt: string;
  passed: number;
  failed: number;
  results: HealthCheckResult[];
}

/**
 * Check a single HTTP endpoint against status, latency, and body assertions.
 */
export async function checkEndpoint(target: EndpointTarget): Promise<HealthCheckResult> {
  const name = target.name ?? target.url;
  const method = (target.method ?? 'GET').toUpperCase();
  const expectedStatus = target.expectedStatus ?? 200;
  const timeoutMs = target.timeoutMs ?? 8_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  const failures: string[] = [];

  try {
    const res = await fetch(target.url, {
      method,
      headers: target.headers ?? {},
      signal: controller.signal,
    });
    const text = await res.text();
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;

    if (res.status !== expectedStatus) {
      failures.push(`Expected HTTP ${expectedStatus}, received ${res.status}`);
    }
    if (target.maxLatencyMs !== undefined && latencyMs > target.maxLatencyMs) {
      failures.push(`Latency ${latencyMs}ms exceeded SLA limit of ${target.maxLatencyMs}ms`);
    }
    if (target.bodyContains !== undefined && !text.includes(target.bodyContains)) {
      failures.push(`Response body did not contain "${target.bodyContains}"`);
    }

    return {
      name,
      url: target.url,
      ok: failures.length === 0,
      status: res.status,
      latencyMs,
      failures,
    };
  } catch (err) {
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;
    const reason =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Request timed out after ${timeoutMs}ms`
          : err.message
        : String(err);
    failures.push(reason);

    return {
      name,
      url: target.url,
      ok: false,
      status: null,
      latencyMs,
      failures,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check multiple endpoints concurrently and summarize overall health.
 */
export async function checkEndpoints(targets: readonly EndpointTarget[]): Promise<HealthSuiteReport> {
  const results = await Promise.all(targets.map((target) => checkEndpoint(target)));
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;

  return {
    ok: failed === 0,
    checkedAt: new Date().toISOString(),
    passed,
    failed,
    results,
  };
}
