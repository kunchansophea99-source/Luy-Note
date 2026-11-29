import { test, expect } from '@playwright/test';

const legacy=[
 {amount:5,category:'Food',note:'Lunch',date:'2026-11-28'},
 {amount:12,category:'Transport',note:'Bus',date:'2026-11-04'},
 {amount:7,category:'Learning',note:'Course',date:'2026-11-29'}
];
const tree=JSON.stringify({lastCheckIn:'2026-11-28',currentStreak:4,longestStreak:6,totalCheckInDays:12});

test.beforeEach(async ({page})=>{
 await page.clock.install({time:new Date('2026-11-29T12:00:00')});
 await page.addInitScript(({legacy,tree})=>{
  if(sessionStorage.getItem('v2-upgrade-preflight-seeded'))return;
  localStorage.clear();
  localStorage.setItem('expenses',JSON.stringify(legacy));
  localStorage.setItem('treeProgress',tree);
  localStorage.setItem('treePosition','154px');
  sessionStorage.setItem('v2-upgrade-preflight-seeded','yes');
 },{legacy,tree});
 await page.goto('http://127.0.0.1:4173/');
});

test('opening V2 retains exact original V1 expense and tree data',async ({page})=>{
 await expect(page.locator('#monthly-total')).toContainText('$24.00');
 await expect(page.locator('#spending-bars')).toContainText('Transportation');
 await expect(page.locator('#spending-bars')).toContainText('Education');
 const stored=await page.evaluate(()=>({
  records:JSON.parse(localStorage.getItem('expenses')),
  treeProgress:localStorage.getItem('treeProgress'),
  treePosition:localStorage.getItem('treePosition')
 }));
 expect(stored.records).toEqual(legacy);
 expect(stored.treeProgress).toBe(tree);
 expect(stored.treePosition).toBe('154px');
 await page.reload();
 expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(JSON.stringify(legacy));
 expect(await page.evaluate(()=>localStorage.getItem('treeProgress'))).toBe(tree);
});

test('editing a V1 Transport expense retains its original legacy category label and hidden tree',async ({page})=>{
 await page.locator('.category-detail-button',{hasText:'Transportation'}).click();
 await page.locator('#category-detail-transactions button',{hasText:'Edit'}).click();
 await expect(page.locator('#category-picker-button')).toContainText('Transportation');
 await page.locator('#note').fill('Bus fare');
 await page.locator('#save-expense-button').click();
 const saved=await page.evaluate(()=>({
  records:JSON.parse(localStorage.getItem('expenses')),
  treeProgress:localStorage.getItem('treeProgress'),
  treePosition:localStorage.getItem('treePosition')
 }));
 expect(saved.records).toHaveLength(3);
 expect(saved.records[1].category).toBe('Transport');
 expect(saved.records[1].note).toBe('Bus fare');
 expect(saved.treeProgress).toBe(tree);
 expect(saved.treePosition).toBe('154px');
});

test('new V2 expense receives ID without rewriting V1 records or tree data',async ({page})=>{
 await page.locator('#add-expense-button').click();
 await page.locator('#amount').fill('3.5');
 await page.locator('#save-expense-button').click();
 const result=await page.evaluate(()=>({
  records:JSON.parse(localStorage.getItem('expenses')),
  treeProgress:localStorage.getItem('treeProgress'),
  treePosition:localStorage.getItem('treePosition')
 }));
 expect(result.records).toHaveLength(4);
 expect(result.records.slice(0,3)).toEqual(legacy);
 expect(result.records[3]).toMatchObject({amount:3.5,category:'Food'});
 expect(result.records[3].id).toMatch(/\S/);
 expect(result.treeProgress).toBe(tree);
 expect(result.treePosition).toBe('154px');
});
