export interface LatencyStats {
  count: number;
  min: number;
  max: number;
  mean: number;
  stdDev: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
}

export interface HistogramBucket {
  fromMs: number;
  toMs: number;
  count: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Compute linear-interpolated percentile from a pre-sorted numeric array.
 */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0] ?? 0;

  const clamped = Math.min(100, Math.max(0, p));
  const index = (clamped / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const lowerVal = sorted[lower] ?? 0;
  const upperVal = sorted[upper] ?? lowerVal;

  if (lower === upper) return lowerVal;
  return lowerVal + (upperVal - lowerVal) * (index - lower);
}

/**
 * Summarize an array of latency measurements (in milliseconds).
 */
export function computeLatencyStats(samples: readonly number[]): LatencyStats {
  if (samples.length === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      mean: 0,
      stdDev: 0,
      p50: 0,
      p90: 0,
      p95: 0,
      p99: 0,
    };
  }

  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / sorted.length;
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / sorted.length;

  return {
    count: sorted.length,
    min: round2(sorted[0] ?? 0),
    max: round2(sorted[sorted.length - 1] ?? 0),
    mean: round2(mean),
    stdDev: round2(Math.sqrt(variance)),
    p50: round2(percentile(sorted, 50)),
    p90: round2(percentile(sorted, 90)),
    p95: round2(percentile(sorted, 95)),
    p99: round2(percentile(sorted, 99)),
  };
}

/**
 * Bucket latency samples into evenly spaced histogram bins.
 */
export function buildHistogram(samples: readonly number[], bins = 6): HistogramBucket[] {
  if (samples.length === 0 || bins <= 0) return [];

  const min = Math.min(...samples);
  const max = Math.max(...samples);

  if (min === max) {
    return [{ fromMs: round2(min), toMs: round2(max), count: samples.length }];
  }

  const step = (max - min) / bins;
  const buckets: HistogramBucket[] = Array.from({ length: bins }, (_, i) => ({
    fromMs: round2(min + i * step),
    toMs: round2(i === bins - 1 ? max : min + (i + 1) * step),
    count: 0,
  }));

  for (const sample of samples) {
    const rawIdx = Math.floor((sample - min) / step);
    const idx = Math.min(bins - 1, Math.max(0, rawIdx));
    const bucket = buckets[idx];
    if (bucket) {
      bucket.count++;
    }
  }

  return buckets;
}
