export {
  percentile,
  computeLatencyStats,
  buildHistogram,
  type LatencyStats,
  type HistogramBucket,
} from './stats.js';

export { runBenchmark, type BenchmarkOptions, type BenchmarkResult } from './bench.js';

export {
  checkEndpoint,
  checkEndpoints,
  type EndpointTarget,
  type HealthCheckResult,
  type HealthSuiteReport,
} from './health.js';

export {
  formatBenchmarkReport,
  formatBenchmarkMarkdown,
  formatHealthReport,
  formatHealthMarkdown,
  type ReportFormatOptions,
} from './reporter.js';

export { runCli, type CliIO } from './cli.js';
