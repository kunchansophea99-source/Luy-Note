import test from 'node:test';
import assert from 'node:assert/strict';
import { readExpensesSafely, createBackup, prepareRestore, applyRestore } from './data-safety.mjs';
import { monthCategoryTotals } from './categories.mjs';
import { migrateExpenseIds } from './expense-migration.mjs';
import { readFileSync } from 'node:fs';

// Fictional records in the exact field shape used by the V1 app.
const legacy=[
 {amount:4.5,category:'Food',note:'Breakfast',date:'2026-11-02'},
 {amount:8,category:'Transport',note:'Taxi',date:'2026-11-03'},
 {amount:12,category:'Learning',note:'Books',date:'2026-11-04'},
 {amount:2.25,category:'Other',note:'',date:'2026-11-05'}
];
class MemoryStorage {
 constructor(data={}) {this.store=new Map(Object.entries(data));this.writes=[];}
 getItem(k){return this.store.has(k)?this.store.get(k):null;}
 setItem(k,v){this.writes.push(k);this.store.set(k,String(v));}
 removeItem(k){this.writes.push(k);this.store.delete(k);}
}
function legacyStorage(){
 return new MemoryStorage({
  expenses:JSON.stringify(legacy),
  treeProgress:JSON.stringify({lastCheckIn:'2026-11-28',currentStreak:6,longestStreak:6,totalCheckInDays:15}),
  treePosition:'134px'
 });
}
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');

test('V1 expenses load without rewriting storage or changing legacy labels',()=>{
 const storage=legacyStorage(),before=storage.getItem('expenses');
 const records=readExpensesSafely(storage);
 assert.deepEqual(records,legacy);
 assert.equal(storage.getItem('expenses'),before);
 assert.deepEqual(storage.writes,[]);
});
test('V2 reports use friendly category names without modifying original V1 values',()=>{
 const storage=legacyStorage(),records=readExpensesSafely(storage);
 const totals=monthCategoryTotals(records,2026,10);
 assert.ok(totals.some(x=>x.key==='Transportation'&&x.amount===8));
 assert.ok(totals.some(x=>x.key==='Education'&&x.amount===12));
 assert.equal(records[1].category,'Transport');
 assert.equal(records[2].category,'Learning');
 assert.deepEqual(storage.writes,[]);
});
test('ID migration is optional, pure, and preserves expense fields',()=>{
 const source=structuredClone(legacy);
 const migrated=migrateExpenseIds(source,(()=>{let i=0;return ()=> 'v2-test-'+(++i);})());
 assert.equal(migrated.length,source.length);
 assert.deepEqual(source,legacy);
 migrated.forEach((entry,i)=>assert.deepEqual(
  Object.fromEntries(['amount','category','date','note'].map(k=>[k,entry[k]])),source[i]
 ));
});
test('a V1 browser backup and restore preserves records and dormant tree keys',()=>{
 const before=legacyStorage();
 const snapshot=createBackup(before);
 const restore=prepareRestore(snapshot);
 const destination=new MemoryStorage({expenses:'[]'});
 assert.equal(applyRestore(destination,restore,{confirmed:true,safetyCopySaved:true}),legacy.length);
 for(const key of ['expenses','treeProgress','treePosition'])assert.equal(destination.getItem(key),before.getItem(key));
 assert.deepEqual(before.writes,[]);
});
test('V2 does not automatically migrate or alter dormant tree data on load or save',()=>{
 const saveHandler=app.slice(app.indexOf('saveExpenseButton.addEventListener("click"'),app.indexOf('\nfunction updateTotals()'));\n assert.doesNotMatch(saveHandler,/\bcheckInToday\(\);/);
 assert.doesNotMatch(app,/\bmigrateExpenseIds\(/);
 assert.doesNotMatch(app,/localStorage\.removeItem\(["'](?:expenses|treeProgress|treePosition)/);
});
