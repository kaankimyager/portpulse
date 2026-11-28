import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { checkEndpoints } from '../src/health.js';

describe('checkEndpoints', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    server = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ healthy: true, service: 'api' }));
        return;
      }
      res.writeHead(503);
      res.end('unavailable');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it('passes when status, latency, and body assertions succeed', async () => {
    const report = await checkEndpoints([
      {
        name: 'API Health',
        url: `${baseUrl}/health`,
        expectedStatus: 200,
        maxLatencyMs: 5000,
        bodyContains: '"healthy":true',
      },
    ]);

    assert.equal(report.ok, true);
    assert.equal(report.passed, 1);
    assert.equal(report.failed, 0);
  });

  it('reports failures for mismatched status or missing body substring', async () => {
    const report = await checkEndpoints([
      { name: 'Down Service', url: `${baseUrl}/down`, expectedStatus: 200 },
      { name: 'Body Mismatch', url: `${baseUrl}/health`, bodyContains: 'nonexistent-token' },
    ]);

    assert.equal(report.ok, false);
    assert.equal(report.failed, 2);
  });
});
