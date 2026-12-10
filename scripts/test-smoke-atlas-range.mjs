import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { checkArchiveRange } from './smoke-atlas.mjs';

const attempts = new Map();
const expected = Buffer.alloc(128);
expected.write('PMTiles');
expected[7] = 3;
const server = createServer((request, response) => {
  const route = request.url;
  const attempt = (attempts.get(route) ?? 0) + 1;
  attempts.set(route, attempt);
  if (request.headers.range !== 'bytes=0-127') return response.writeHead(400).end();
  if (route === '/down') return request.socket.destroy();
  if (route === '/wrong-status') return response.writeHead(200).end(expected);
  response.writeHead(206, {
    'Content-Range': route === '/wrong-range' ? 'bytes 1-128/256' : 'bytes 0-127/256',
    'Content-Length': 128,
  });
  if (route === '/recovers' && attempt === 1) {
    response.write(expected.subarray(0, 16), () => response.destroy());
    return;
  }
  response.end(route === '/wrong-signature' ? Buffer.alloc(128) : expected);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
try {
  await checkArchiveRange(base + '/recovers');
  assert.equal(attempts.get('/recovers'), 2);
  await assert.rejects(checkArchiveRange(base + '/down'), /fetch failed/);
  assert.equal(attempts.get('/down'), 3);
  for (const [route, message] of [
    ['/wrong-range', /invalid Content-Range/],
    ['/wrong-signature', /invalid archive signature/],
    ['/wrong-status', /206 Partial Content/],
  ]) {
    await assert.rejects(checkArchiveRange(base + route), message);
    assert.equal(attempts.get(route), 1);
  }
} finally {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
console.log('PASS atlas archive smoke retries socket interruptions and rejects invalid responses immediately');
