import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { v1 } from '../../src/api/v1.js';

// v1 has no routes yet, so a test route stands in for them
const app = Fastify();
app.register(async (api) => {
  await v1(api, { verifyToken: async (token) => { if (token !== 'good') throw new Error('invalid'); return { tid: 't1' }; } });
  api.get('/probe', async (req) => req.claims);
}, { prefix: '/v1' });

test('a request with a valid tenant context reaches the route with its claims', async () => {
  const res = await app.inject({ url: '/v1/probe', headers: { authorization: 'Bearer good' } });
  assert.deepEqual(res.json(), { tid: 't1' });
});

test('a request without a valid tenant context gets 401', async () => {
  for (const headers of [{}, { authorization: 'Bearer forged' }]) {
    const res = await app.inject({ url: '/v1/probe', headers });
    assert.equal(res.statusCode, 401);
    assert.match(res.headers['content-type'], /application\/problem\+json/);
  }
});
