import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlers } from '../../src/events/handlers.js';
import { fakeDb } from './fake-db.js';

test('identity.company.created stores the company ID', async () => {
  const db = fakeDb();
  await handlers['identity.company.created'](db, { data: { companyId: 'c1' } });
  assert.deepEqual(db.statements(/INSERT INTO companies/)[0].params, ['c1']);
});
