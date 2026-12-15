import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { migrate } from '../../src/data/migrate.js';

// Runs as the runtime role; every test is rolled back
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = async (sql, params) => (await db.query(sql, params)).rows;
const tenant = (id = '') => q("SELECT set_config('app.tenant_id', $1, true)", [id]);
const companyIds = async () => (await q('SELECT id FROM companies')).map((r) => r.id);

let a, b;

before(async () => {
  await migrate({ info() {}, warn() {}, error() {}, debug() {} });
  await db.connect();
});
after(() => db.end());

beforeEach(async () => {
  await q('BEGIN');
  [{ a, b }] = await q('SELECT uuidv7() a, uuidv7() b');
  for (const id of [a, b]) {
    await tenant(id);
    await q('INSERT INTO companies (id) VALUES ($1)', [id]);
  }
});
afterEach(() => q('ROLLBACK'));

test('without context no tenant data is visible', async () => {
  await tenant();
  assert.deepEqual(await companyIds(), []);
});

test("tenant A cannot read tenant B's rows", async () => {
  await tenant(a);
  assert.deepEqual(await companyIds(), [a]);
});

test('a tenant cannot insert into another tenant', async () => {
  await tenant(b);
  await assert.rejects(q('INSERT INTO companies (id) VALUES (uuidv7())'), /row-level security/);
});

test('the runtime role cannot delete', async () => {
  await assert.rejects(q('DELETE FROM companies'), /permission denied/);
});
