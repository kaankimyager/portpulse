import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runBenchmark } from '../src/bench.js';

describe('runBenchmark', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    server = createServer((req, res) => {
      if (req.url === '/ok') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }
      res.writeHead(500);
      res.end('fail');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it('measures latency, throughput, and status codes against a live HTTP endpoint', async () => {
    const result = await runBenchmark({
      url: `${baseUrl}/ok`,
      requests: 20,
      concurrency: 5,
      maxP95Ms: 5000,
    });

    assert.equal(result.totalRequests, 20);
    assert.equal(result.successCount, 20);
    assert.equal(result.errorCount, 0);
    assert.equal(result.statusCodes['200'], 20);
    assert.equal(result.slaPassed, true);
    assert.ok(result.requestsPerSecond > 0);
    assert.ok(result.latency.p95 >= result.latency.p50);
  });

  it('marks slaPassed false when endpoint returns HTTP 500', async () => {
    const result = await runBenchmark({
      url: `${baseUrl}/error`,
      requests: 4,
      concurrency: 2,
    });

    assert.equal(result.successCount, 0);
    assert.equal(result.errorCount, 4);
    assert.equal(result.slaPassed, false);
  });
});
