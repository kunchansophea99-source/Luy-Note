import { createBackup, prepareRestore, applyRestore } from './data-safety.mjs';
import { migrateExpenseIds } from './expense-migration.mjs';

// THIS IS A SIMULATOR. It never accesses window.localStorage.
class DemoStorage {
  constructor(entries = {}) { this.values = new Map(Object.entries(entries)); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const samples = [
  { amount: 5, category: 'Food', note: 'Lunch', date: '2026-11-28' },
  { amount: 3.5, category: 'Drinks', note: 'Coffee', date: '2026-11-27' },
  { amount: 12, category: 'Learning', note: 'សៀវភៅ', date: '2026-10-01' }
];

const byId = id => document.getElementById(id);
let demo;
let backupText = '';
let initialCount = samples.length;

function show() {
  const entries = JSON.parse(demo.getItem('expenses'));
  byId('after').textContent = JSON.stringify(entries, null, 2);
  byId('result').textContent = `Fictional records: ${entries.length}. No real user data accessed.`;
}
function report(id, message, error = false) {
  const element = byId(id);
  element.textContent = message;
  element.classList.toggle('err', error);
}
function reset() {
  demo = new DemoStorage({
    expenses: JSON.stringify(samples),
    treeProgress: JSON.stringify({lastCheckIn:'2026-11-27',currentStreak:2,longestStreak:4,totalCheckInDays:4}),
    treePosition: '120px'
  });
  backupText = '';
  byId('before').textContent = JSON.stringify(samples, null, 2);
  report('backup-status', 'Not yet backed up.');
  report('migrate-status', 'Not yet migrated.');
  report('restore-status', 'Not yet restored.');
  show();
}
byId('reset').addEventListener('click', reset);
byId('backup').addEventListener('click', () => {
  try {
    backupText = createBackup(demo);
    report('backup-status', `✓ Fictional backup created (${new Blob([backupText]).size} bytes). Saved in this practice page's memory only.`);
  } catch (error) { report('backup-status', error.message, true); }
});
byId('migrate').addEventListener('click', () => {
  try {
    const before = JSON.parse(demo.getItem('expenses'));
    const migrated = migrateExpenseIds(before);
    if (migrated.length !== initialCount) throw new Error('The count changed unexpectedly.');
    demo.setItem('expenses', JSON.stringify(migrated));
    report('migrate-status', `✓ ${migrated.length} fictional records have unique IDs. Re-running preserves them.`);
    show();
  } catch (error) { report('migrate-status', error.message, true); }
});
byId('restore').addEventListener('click', () => {
  if (!backupText) {
    report('restore-status', 'First create the fictional backup in Step 2.', true);
    return;
  }
  try {
    const prepared = prepareRestore(backupText);
    // This is fictional data. Demonstrate the required flags, without accessing real storage.
    const safetyCopy = createBackup(demo);
    if (!safetyCopy) throw new Error('Could not create the practice safety copy.');
    const count = applyRestore(demo, prepared, {confirmed:true, safetyCopySaved:true});
    report('restore-status', `✓ Restored ${count} original fictional records from backup (without V2 IDs).`);
    show();
  } catch (error) { report('restore-status', error.message, true); }
});
reset();
