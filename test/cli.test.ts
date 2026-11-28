import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runCli } from '../src/cli.js';

function createBufferIO() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    io: {
      stdout: (text: string) => out.push(text),
      stderr: (text: string) => err.push(text),
    },
    out,
    err,
  };
}

describe('CLI integration', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('pong');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it('executes bench and check commands in JSON and Markdown formats', async () => {
    const benchBuf = createBufferIO();
    const benchCode = await runCli(['bench', baseUrl, '-n', '10', '-c', '5', '--json'], benchBuf.io);
    assert.equal(benchCode, 0);
    const benchJson = JSON.parse(benchBuf.out.join('\n')) as { totalRequests: number; slaPassed: boolean };
    assert.equal(benchJson.totalRequests, 10);
    assert.equal(benchJson.slaPassed, true);

    const checkBuf = createBufferIO();
    const checkCode = await runCli(['check', baseUrl, '--contains', 'pong', '--markdown'], checkBuf.io);
    assert.equal(checkCode, 0);
    assert.match(checkBuf.out.join('\n'), /\| PASS \|/);
  });
});
