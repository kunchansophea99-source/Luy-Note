import test from 'node:test';
import assert from 'node:assert/strict';
import {CATEGORY_LIBRARY,canonicalCategory,categoryInfo,defaultVisibleCategories,validateCategoryPreferences,monthCategoryTotals,weekRecords} from './categories.mjs';
const records=[
 {amount:5,category:'Transport',date:'2026-11-01'},
 {amount:7,category:'Transportation',date:'2026-11-02'},
 {amount:10,category:'Learning',date:'2026-11-29'},
 {amount:4,category:'Hangout',date:'2026-11-29'},
 {amount:99,category:'Food',date:'2026-10-30'}
];
test('library contains exactly 13 stable categories with icons',()=>{
 assert.equal(CATEGORY_LIBRARY.length,13);
 assert.ok(CATEGORY_LIBRARY.every(c=>c.key&&c.icon&&c.color));
 assert.equal(new Set(CATEGORY_LIBRARY.map(c=>c.key)).size,13);
});
test('legacy labels keep totals and appear under friendly labels',()=>{
 assert.equal(canonicalCategory('Transport'),'Transportation');
 assert.equal(canonicalCategory('Learning'),'Education');
 assert.equal(categoryInfo('Learning').key,'Education');
 const totals=monthCategoryTotals(records,2026,10);
 assert.equal(totals.find(x=>x.key==='Transportation').amount,12);
 assert.equal(totals.find(x=>x.key==='Education').amount,10);
 assert.ok(totals.every(x=>x.key!=='Food'));
});
test('category reports include hidden categories with transactions',()=>{
 const totals=monthCategoryTotals(records,2026,10);
 assert.ok(totals.some(x=>x.key==='Hangout'));
});
test('preferences require one selected and maintain catalog order',()=>{
 assert.throws(()=>validateCategoryPreferences([]),/one/);
 assert.deepEqual(validateCategoryPreferences(['Other','Food']),['Food','Other']);
 assert.throws(()=>validateCategoryPreferences(['Food','Food']),/Duplicate/);
 assert.equal(defaultVisibleCategories().length,8);
});
test('week windows use 1–7 and 29–end within selected month',()=>{
 assert.deepEqual(weekRecords(records,2026,10,1).map(x=>x.index),[1,0]);
 assert.deepEqual(weekRecords(records,2026,10,5).map(x=>x.index),[3,2]);
 assert.deepEqual(weekRecords(records,2026,10,6),[]);
});
