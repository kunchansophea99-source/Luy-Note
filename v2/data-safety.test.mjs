import test from 'node:test';
import assert from 'node:assert/strict';
import { readExpensesSafely, createBackup, prepareRestore, applyRestore } from './data-safety.mjs';

const records = [
  { amount: 5, category: 'Food', note: 'Lunch', date: '2026-11-28' },
  { amount: 12, category: 'Learning', note: 'សៀវភៅ', date: '2026-10-01' }
];
class MemoryStorage {
  constructor(entries = {}) { this.values = new Map(Object.entries(entries)); this.failOnceOn = null; }
  getItem(k) { return this.values.has(k) ? this.values.get(k) : null; }
  setItem(k,v) {
    if (this.failOnceOn === k) { this.failOnceOn = null; throw new Error('Disk full'); }
    this.values.set(k, String(v));
  }
  removeItem(k) { this.values.delete(k); }
}
const original = () => new MemoryStorage({ expenses: JSON.stringify(records), treeProgress: '{"totalCheckInDays":4}', treePosition: '120px' });

test('reads existing expenses without changes', () => {
  const storage = original(); const before = storage.getItem('expenses');
  assert.deepEqual(readExpensesSafely(storage), records);
  assert.equal(storage.getItem('expenses'), before);
});
test('missing expenses yield empty list without creating a storage key', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(readExpensesSafely(storage), []);
  assert.equal(storage.getItem('expenses'), null);
});
test('damaged JSON is rejected instead of silently replaced by an empty list', () => {
  const storage = new MemoryStorage({expenses: '{corrupt'});
  assert.throws(() => readExpensesSafely(storage), /damaged/);
  assert.equal(storage.getItem('expenses'), '{corrupt');
});
test('backup includes expenses and invisible tree data, and is readable', () => {
  const storage = original();
  const backup = createBackup(storage, '2026-11-28T00:00:00.000Z');
  const parsed = JSON.parse(backup);
  assert.equal(parsed.entries.treePosition, '120px');
  assert.equal(parsed.entries.treeProgress, '{"totalCheckInDays":4}');
  assert.equal(prepareRestore(backup).expenseCount, 2);
});
test('restore rejects wrong format, malformed data, and duplicate IDs', () => {
  assert.throws(() => prepareRestore('{}'), /supported/);
  const storage = original(); const data = JSON.parse(createBackup(storage));
  data.entries.expenses = '{invalid';
  assert.throws(() => prepareRestore(JSON.stringify(data)), /valid JSON/);
  data.entries.expenses = JSON.stringify([{...records[0], id:'x'}, {...records[1], id:'x'}]);
  assert.throws(() => prepareRestore(JSON.stringify(data)), /duplicate/);
});
test('restore does not proceed without confirmation AND safety copy', () => {
  const target = new MemoryStorage({expenses:'[]'});
  const prepared = prepareRestore(createBackup(original()));
  assert.throws(() => applyRestore(target, prepared), /required/);
  assert.throws(() => applyRestore(target, prepared, {confirmed:true}), /required/);
  assert.equal(target.getItem('expenses'), '[]');
});
test('confirmed restore replaces records and tree progress', () => {
  const target = new MemoryStorage({expenses:'[]', treeProgress:'{"old":true}'});
  const prepared = prepareRestore(createBackup(original()));
  assert.equal(applyRestore(target, prepared, {confirmed:true, safetyCopySaved:true}), 2);
  assert.deepEqual(JSON.parse(target.getItem('expenses')), records);
  assert.equal(target.getItem('treeProgress'), '{"totalCheckInDays":4}');
  assert.equal(target.getItem('treePosition'), '120px');
});
test('restore clears only supported keys missing in imported backup', () => {
  const target = new MemoryStorage({expenses:'[]', treeProgress:'{"old":true}', treePosition:'old', unrelated:'keep'});
  const incoming = prepareRestore(createBackup(new MemoryStorage({expenses:JSON.stringify(records)})));
  applyRestore(target,incoming,{confirmed:true,safetyCopySaved:true});
  assert.equal(target.getItem('treeProgress'),null);
  assert.equal(target.getItem('treePosition'),null);
  assert.equal(target.getItem('unrelated'),'keep');
});
test('failed write rolls back exact original values', () => {
  const target = new MemoryStorage({expenses:'[]', treeProgress:'{"old":true}', treePosition:'1px'});
  const prepared = prepareRestore(createBackup(original()));
  const before = [...target.values.entries()]; target.failOnceOn='treeProgress';
  assert.throws(() => applyRestore(target, prepared,{confirmed:true,safetyCopySaved:true}), /reinstated/);
  assert.deepEqual([...target.values.entries()],before);
});
test('damaged current data blocks backup instead of concealing corruption', () => {
  assert.throws(() => createBackup(new MemoryStorage({expenses:'not json'})), /valid JSON/);
});
