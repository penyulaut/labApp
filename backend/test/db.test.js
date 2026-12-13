import test from 'node:test';
import assert from 'node:assert/strict';
import { toPostgresPlaceholders } from '../src/db.js';

test('PostgreSQL parameters are numbered without changing quoted question marks', () => {
  assert.equal(
    toPostgresPlaceholders("SELECT ?, '?' AS literal, \"?\" AS identifier, ?"),
    "SELECT $1, '?' AS literal, \"?\" AS identifier, $2",
  );
});

test('PostgreSQL parameters are not changed inside SQL comments', () => {
  assert.equal(
    toPostgresPlaceholders('SELECT ? -- ?\n/* ? */ WHERE id = ?'),
    'SELECT $1 -- ?\n/* ? */ WHERE id = $2',
  );
});
