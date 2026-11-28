/** Luy Note V2 isolated data safety utilities; not connected to app.js yet. */
export const STORAGE_KEYS = Object.freeze(['expenses', 'treeProgress', 'treePosition', 'categoryPreferencesV2']);
export const BACKUP_FORMAT = 'luy-note-backup';
export const BACKUP_VERSION = 1;

export function validateExpenseRecords(records) {
  if (!Array.isArray(records)) throw new Error('Expenses must be a list.');
  const ids = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record) ||
        typeof record.amount !== 'number' || !Number.isFinite(record.amount) || record.amount <= 0 ||
        typeof record.category !== 'string' || !record.category.trim() ||
        typeof record.note !== 'string' ||
        typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
      throw new Error('Backup contains an invalid expense record.');
    }
    if (Object.hasOwn(record, 'id')) {
      if (typeof record.id !== 'string' || !record.id.trim() || ids.has(record.id)) {
        throw new Error('Backup contains a duplicate or invalid expense ID.');
      }
      ids.add(record.id);
    }
  }
}

/** Never mistake malformed saved JSON for an empty expense list. */
export function readExpensesSafely(storage) {
  const raw = storage.getItem('expenses');
  if (raw === null) return [];
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error('Stored expenses are damaged. No changes were made.'); }
  validateExpenseRecords(parsed);
  return parsed;
}

function validateBackupEntries(entries) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    throw new Error('Backup storage contents are missing.');
  }
  if (!Object.hasOwn(entries, 'expenses') || typeof entries.expenses !== 'string') {
    throw new Error('Backup must include expense data.');
  }
  for (const key of Object.keys(entries)) {
    if (!STORAGE_KEYS.includes(key)) throw new Error('Backup includes an unsupported storage key.');
    if (entries[key] !== null && typeof entries[key] !== 'string') {
      throw new Error('Backup contains invalid storage values.');
    }
  }
  let parsed;
  try { parsed = JSON.parse(entries.expenses); }
  catch { throw new Error('Backup expense data is not valid JSON.'); }
  validateExpenseRecords(parsed);
  if (Object.hasOwn(entries, 'categoryPreferencesV2') && entries.categoryPreferencesV2 !== null) {
    let prefs;
    try { prefs = JSON.parse(entries.categoryPreferencesV2); }
    catch { throw new Error('Backup category preferences are invalid JSON.'); }
    if (!Array.isArray(prefs) || !prefs.length ||
        prefs.some(key => typeof key !== 'string' || !key.trim()) ||
        new Set(prefs).size !== prefs.length) {
      throw new Error('Backup category preferences are invalid.');
    }
  }
  if (Object.hasOwn(entries, 'treeProgress') && entries.treeProgress !== null) {
    let progress;
    try { progress = JSON.parse(entries.treeProgress); }
    catch { throw new Error('Backup tree progress is invalid JSON.'); }
    if (!progress || typeof progress !== 'object' || Array.isArray(progress)) {
      throw new Error('Backup tree progress is not an object.');
    }
  }
  return parsed.length;
}

/** Creates downloadable JSON without modifying any browser values. */
export function createBackup(storage, exportedAt = new Date().toISOString()) {
  const entries = {};
  for (const key of STORAGE_KEYS) entries[key] = storage.getItem(key);
  if (entries.expenses === null) entries.expenses = '[]';
  validateBackupEntries(entries);
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, entries }, null, 2);
}

/** Parse and validate before changing browser storage. */
export function prepareRestore(backupText) {
  let data;
  try { data = JSON.parse(backupText); }
  catch { throw new Error('The selected file is not valid JSON.'); }
  if (!data || data.format !== BACKUP_FORMAT || data.version !== BACKUP_VERSION) {
    throw new Error('This is not a supported Luy Note backup.');
  }
  const expenseCount = validateBackupEntries(data.entries);
  const entries = {};
  for (const key of STORAGE_KEYS) entries[key] = Object.hasOwn(data.entries, key) ? data.entries[key] : null;
  return { entries, expenseCount };
}

/** Only call after user confirmation and a downloaded safety copy. */
export function applyRestore(storage, prepared, { confirmed = false, safetyCopySaved = false } = {}) {
  if (!confirmed || !safetyCopySaved) throw new Error('Confirmation and a saved safety copy are required.');
  if (!prepared || !prepared.entries) throw new Error('No validated restore was provided.');
  validateBackupEntries(prepared.entries);
  const old = {};
  for (const key of STORAGE_KEYS) old[key] = storage.getItem(key);
  try {
    for (const key of STORAGE_KEYS) {
      if (prepared.entries[key] === null || prepared.entries[key] === undefined) storage.removeItem(key);
      else storage.setItem(key, prepared.entries[key]);
    }
  } catch (cause) {
    let rollbackFailed = false;
    for (const key of STORAGE_KEYS) {
      try {
        if (old[key] === null) storage.removeItem(key);
        else storage.setItem(key, old[key]);
      } catch { rollbackFailed = true; }
    }
    if (rollbackFailed) throw new Error('Restore failed and automatic rollback was incomplete. Use the saved safety copy.', { cause });
    throw new Error('Restore failed. Original saved data was reinstated.', { cause });
  }
  return prepared.expenseCount;
}
