import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateExpenseIds } from './expense-migration.mjs';

const old = [
  {amount: 5, category: 'Food', note: 'Lunch', date: '2026-11-28'},
  {amount: 3.5, category: 'Drinks', note: 'Coffee', date: '2026-11-27'},
  {amount: 12, category: 'Learning', note: 'សៀវភៅ', date: '2026-10-01'}
];
let counter = 0;
const generate = () => `test-${++counter}`;

test('adds IDs without altering V1 records or the input', () => {
  const before = JSON.stringify(old);
  const converted = migrateExpenseIds(old, generate);
  assert.equal(JSON.stringify(old), before);
  assert.equal(converted.length, old.length);
  assert.equal(new Set(converted.map(x => x.id)).size, converted.length);
  for (let i = 0; i < old.length; i++) {
    for (const key of ['amount', 'category', 'note', 'date']) assert.equal(converted[i][key], old[i][key]);
  }
});
test('second migration preserves IDs and does not duplicate records', () => {
  const once = migrateExpenseIds(old, generate);
  const twice = migrateExpenseIds(once, generate);
  assert.deepEqual(twice, once);
});
test('handles empty list', () => assert.deepEqual(migrateExpenseIds([]), []));
test('retains V2 IDs and preserves extra fields', () => {
  const once = migrateExpenseIds([{ ...old[0], id: 'keep-me', extra: 'future' }, old[1]], generate);
  assert.equal(once[0].id, 'keep-me');
  assert.equal(once[0].extra, 'future');
});
test('rejects duplicate IDs rather than silently changing them', () => {
  assert.throws(() => migrateExpenseIds([{...old[0], id: 'dup'}, {...old[1], id:'dup'}]), /duplicated/);
});
test('rejects corrupt records rather than discarding them', () => {
  assert.throws(() => migrateExpenseIds([{...old[0], amount: NaN}]), /invalid/);
  assert.throws(() => migrateExpenseIds('not an array'), /array/);
});
test('handles generated ID collisions', () => {
  const result = migrateExpenseIds([{...old[0], id:'existing'}, old[1]], (() => {const v=['existing','new-id'];return () => v.shift();})());
  assert.equal(result[1].id, 'new-id');
});
