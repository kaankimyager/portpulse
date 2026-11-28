import type { BenchmarkResult } from './bench.js';
import type { HealthSuiteReport } from './health.js';

export interface ReportFormatOptions {
  color?: boolean;
}

function makePalette(useColor: boolean) {
  const wrap = (code: string) => (text: string) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
  return {
    bold: wrap('1'),
    dim: wrap('2'),
    red: wrap('31'),
    green: wrap('32'),
    yellow: wrap('33'),
    cyan: wrap('36'),
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatBenchmarkReport(result: BenchmarkResult, options: ReportFormatOptions = {}): string {
  const c = makePalette(options.color ?? true);
  const lines: string[] = [];

  lines.push(c.bold(c.cyan(`PortPulse Benchmark — ${result.method} ${result.url}`)));
  lines.push(
    c.dim(
      `${result.totalRequests} requests | concurrency ${result.concurrency} | duration ${result.durationMs}ms`
    )
  );
  lines.push('');

  lines.push(c.bold('Summary:'));
  lines.push(`  Throughput:   ${c.bold(`${result.requestsPerSecond} req/s`)}`);
  lines.push(
    `  Success/Err:  ${c.green(String(result.successCount))} ok / ${
      result.errorCount > 0 ? c.red(String(result.errorCount)) : '0'
    } errors`
  );
  lines.push(`  Transferred:  ${formatBytes(result.totalBytes)}`);
  lines.push('');

  lines.push(c.bold('Latency (ms):'));
  lines.push(
    `  min ${result.latency.min}  |  mean ${result.latency.mean}  |  p50 ${c.bold(String(result.latency.p50))}  |  p95 ${c.yellow(String(result.latency.p95))}  |  p99 ${c.red(String(result.latency.p99))}  |  max ${result.latency.max}`
  );
  lines.push('');

  if (result.histogram.length > 0) {
    const maxCount = Math.max(...result.histogram.map((b) => b.count), 1);
    lines.push(c.bold('Latency Distribution:'));
    for (const bucket of result.histogram) {
      const barLen = Math.max(bucket.count > 0 ? 1 : 0, Math.round((bucket.count / maxCount) * 28));
      const bar = '█'.repeat(barLen);
      const range = `${bucket.fromMs.toFixed(1)}–${bucket.toMs.toFixed(1)}ms`.padEnd(18);
      lines.push(`  ${c.dim(range)} ${c.cyan(bar.padEnd(28))} ${bucket.count}`);
    }
    lines.push('');
  }

  const codes = Object.entries(result.statusCodes)
    .map(([code, count]) => `${code}: ${count}`)
    .join(', ');
  if (codes) {
    lines.push(`${c.bold('Status Codes:')} ${codes}`);
  }

  if (Object.keys(result.errors).length > 0) {
    lines.push(c.bold(c.red('Errors:')));
    for (const [err, count] of Object.entries(result.errors)) {
      lines.push(`  ${c.red('✖')} (${count}x) ${err}`);
    }
  }

  return lines.join('\n').trimEnd();
}

export function formatBenchmarkMarkdown(result: BenchmarkResult): string {
  return [
    `### PortPulse Benchmark — \`${result.method} ${result.url}\``,
    '',
    '| Metric | Value |',
    '| --- | --- |',
    `| Requests | ${result.totalRequests} (concurrency: ${result.concurrency}) |`,
    `| Throughput | ${result.requestsPerSecond} req/s |`,
    `| Success / Errors | ${result.successCount} / ${result.errorCount} |`,
    `| Latency (min / mean / max) | ${result.latency.min}ms / ${result.latency.mean}ms / ${result.latency.max}ms |`,
    `| Percentiles (p50 / p95 / p99) | ${result.latency.p50}ms / ${result.latency.p95}ms / ${result.latency.p99}ms |`,
    `| Transferred | ${formatBytes(result.totalBytes)} |`,
  ].join('\n');
}

export function formatHealthReport(report: HealthSuiteReport, options: ReportFormatOptions = {}): string {
  const c = makePalette(options.color ?? true);
  const lines: string[] = [];

  lines.push(c.bold(c.cyan('PortPulse Health Check')));
  lines.push(c.dim(`Checked ${report.results.length} endpoint(s) at ${report.checkedAt}`));
  lines.push('');

  for (const item of report.results) {
    const icon = item.ok ? c.green('✔') : c.red('✖');
    const statusText = item.status !== null ? `HTTP ${item.status}` : 'ERR';
    lines.push(`  ${icon} ${c.bold(item.name)} — ${statusText} (${item.latencyMs}ms)`);
    for (const failure of item.failures) {
      lines.push(`      ${c.red('↳')} ${failure}`);
    }
  }

  lines.push('');
  lines.push(
    report.ok
      ? c.bold(c.green(`All ${report.passed} endpoint(s) healthy.`))
      : c.bold(c.red(`${report.failed} of ${report.results.length} endpoint(s) failed.`))
  );

  return lines.join('\n');
}

export function formatHealthMarkdown(report: HealthSuiteReport): string {
  const rows = report.results.map(
    (r) =>
      `| ${r.ok ? 'PASS' : 'FAIL'} | ${r.name} | ${r.status ?? 'ERR'} | ${r.latencyMs}ms | ${
        r.failures.join('; ') || 'OK'
      } |`
  );
  return [
    '### PortPulse Health Report',
    '',
    '| Status | Endpoint | HTTP | Latency | Notes |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}
