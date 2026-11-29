import test from 'node:test';
import assert from 'node:assert/strict';
import {parseV1ExpenseCSV,prepareCSVImport,buildMergedExpenses} from './csv-import.mjs';

const header='LUY NOTE - November 2026\n\nMONTHLY TOTAL\n29.50\n\nCATEGORY SUMMARY\nCategory,Amount\nFood,5.00\nTransport,12.00\nLearning,12.50\n\nEXPENSES\nDate,Category,Amount,Note\n';
const lines='2026-11-02,Food,5.00,"Lunch"\n2026-11-04,Transport,12.00,"Bus"\n2026-11-08,Learning,12.50,"Korean, class"\n';
const fixture=header+lines;
const record=(date,category,amount,note)=>({date,category,amount,note});
test('parses actual V1 monthly CSV structure without importing totals or summaries',()=>{
 const entries=parseV1ExpenseCSV(fixture);
 assert.deepEqual(entries,[
  record('2026-11-02','Food',5,'Lunch'),
  record('2026-11-04','Transport',12,'Bus'),
  record('2026-11-08','Learning',12.5,'Korean, class')
 ]);
});
test('supports V1 quoted commas, double quotes, and Khmer text',()=>{
 const csv=header+'2026-11-12,Food,7.00,"ស៊ុប, ""special"""\n';
 assert.deepEqual(parseV1ExpenseCSV(csv),[record('2026-11-12','Food',7,'ស៊ុប, "special"')]);
});
test('rejects malformed, unrelated, invalid-date and incomplete V1 reports',()=>{
 assert.throws(()=>parseV1ExpenseCSV('Date,Category,Amount,Note\n2026-11-01,Food,5,Hello'),/EXPENSES/);
 assert.throws(()=>parseV1ExpenseCSV(header+'2026-02-30,Food,5.00,"No"\n'),/Invalid/);
 assert.throws(()=>parseV1ExpenseCSV(header+'2026-11-01,Food,5,"missing'),/unclosed/);
 assert.throws(()=>parseV1ExpenseCSV(header+'2026-11-01,Food,5.00\n'),/Malformed/);
 assert.throws(()=>parseV1ExpenseCSV(header+'2026-11-01,Food,-5,"bad"\n'),/Invalid/);
});
test('reimport of the same CSV does not duplicate existing expenses',()=>{
 const existing=parseV1ExpenseCSV(fixture);
 const prepared=prepareCSVImport(fixture,existing);
 assert.equal(prepared.incomingCount,3);
 assert.equal(prepared.matchedCount,3);
 assert.equal(prepared.newCount,0);
 assert.deepEqual(buildMergedExpenses(existing,prepared),existing);
});
test('multiple identical source transactions reconcile by count rather than deleting legitimate duplicates',()=>{
 const duplicates=header+'2026-11-02,Food,5.00,"Lunch"\n2026-11-02,Food,5.00,"Lunch"\n';
 const existing=[record('2026-11-02','Food',5,'Lunch')];
 const prepared=prepareCSVImport(duplicates,existing);
 assert.equal(prepared.matchedCount,1);
 assert.equal(prepared.newCount,1);
 const merged=buildMergedExpenses(existing,prepared,()=> 'unique-test-id');
 assert.equal(merged.length,2);
 assert.equal(merged[1].id,'unique-test-id');
 assert.deepEqual(existing,[record('2026-11-02','Food',5,'Lunch')]);
});
test('merges with old and new transactions without deleting V2-only category data',()=>{
 const existing=[
  {id:'v2-1',date:'2026-11-02',category:'Food',amount:5,note:'Lunch'},
  {id:'v2-2',date:'2026-11-15',category:'Hobbies',amount:9,note:'Painting'}
 ];
 const prepared=prepareCSVImport(fixture,existing);
 assert.equal(prepared.matchedCount,1);
 assert.equal(prepared.newCount,2);
 let n=0;
 const merged=buildMergedExpenses(existing,prepared,()=> 'import-'+(++n));
 assert.equal(merged.length,4);
 assert.deepEqual(merged.slice(0,2),existing);
 assert.equal(merged[2].category,'Transport');
 assert.equal(merged[3].category,'Learning');
 assert.ok(merged.slice(2).every(x=>x.id.startsWith('import-')));
});
