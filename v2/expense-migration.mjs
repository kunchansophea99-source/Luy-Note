/**
 * Luy Note V2 — pure migration utility (NOT wired to the app yet).
 * It accepts V1 expenses and returns a new array with stable unique IDs.
 * This module never reads/writes localStorage or modifies its input.
 */
export function migrateExpenseIds(records, generateId = () => crypto.randomUUID()) {
  if (!Array.isArray(records)) throw new Error('Expense data must be an array.');

  const usedIds = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('Invalid expense record.');
    }
    if (typeof record.amount !== 'number' || !Number.isFinite(record.amount) || record.amount <= 0 ||
        typeof record.category !== 'string' || !record.category.trim() ||
        typeof record.note !== 'string' ||
        typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
      throw new Error('Expense contains invalid or missing V1 fields.');
    }
    if (Object.hasOwn(record, 'id')) {
      if (typeof record.id !== 'string' || !record.id.trim() || usedIds.has(record.id)) {
        throw new Error('An existing expense ID is missing or duplicated.');
      }
      usedIds.add(record.id);
    }
  }

  const migrated = records.map(record => {
    if (Object.hasOwn(record, 'id')) return { ...record };
    let id;
    let attempts = 0;
    do {
      if (++attempts > 20) throw new Error('Could not generate a unique expense ID.');
      id = generateId();
    } while (typeof id !== 'string' || !id.trim() || usedIds.has(id));
    usedIds.add(id);
    return { ...record, id };
  });

  // No expense should disappear, and the original transaction data must not change.
  if (migrated.length !== records.length) throw new Error('Expense count changed.');
  for (let i = 0; i < records.length; i++) {
    for (const field of ['amount', 'category', 'note', 'date']) {
      if (migrated[i][field] !== records[i][field]) throw new Error(`Expense ${i} field ${field} changed.`);
    }
  }
  return migrated;
}
