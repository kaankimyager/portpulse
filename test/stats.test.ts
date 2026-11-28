import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistogram, computeLatencyStats, percentile } from '../src/stats.js';

describe('stats', () => {
  it('computes accurate percentiles and summary statistics', () => {
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    const stats = computeLatencyStats(samples);

    assert.equal(stats.count, 10);
    assert.equal(stats.min, 10);
    assert.equal(stats.max, 100);
    assert.equal(stats.mean, 55);
    assert.equal(stats.p50, 55);
    assert.equal(stats.p90, 91);
    assert.equal(stats.p95, 95.5);
    assert.equal(stats.p99, 99.1);
  });

  it('handles empty and single-item arrays safely', () => {
    assert.equal(percentile([], 95), 0);
    assert.equal(percentile([42], 99), 42);
    assert.equal(computeLatencyStats([]).count, 0);
    assert.deepEqual(buildHistogram([]), []);
  });

  it('builds histogram buckets summing to sample count', () => {
    const samples = [5, 10, 12, 18, 25, 40, 55, 80, 95, 100];
    const buckets = buildHistogram(samples, 5);

    assert.equal(buckets.length, 5);
    const total = buckets.reduce((acc, b) => acc + b.count, 0);
    assert.equal(total, samples.length);
  });
});
