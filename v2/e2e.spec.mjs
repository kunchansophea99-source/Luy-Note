import { test, expect } from '@playwright/test';

const fixtures = [
  {amount:5,category:'Food',note:'Lunch',date:'2026-11-28'},
  {amount:3.5,category:'Drinks',note:'Coffee',date:'2026-11-28'},
  {amount:12,category:'Transport',note:'Bus',date:'2026-11-04'},
  {amount:7,category:'Hangout',note:'Friends',date:'2026-11-29'}
];

test.beforeEach(async ({page}) => {
  // Deterministic clock prevents test results changing when the calendar month changes.
  await page.clock.install({ time: new Date('2026-11-29T12:00:00') });
  // New isolated browser context for every test. Never touches public app storage.
  await page.addInitScript((records) => {
    // A browser reload must retain restored records. Initialize once per test context.
    if (!sessionStorage.getItem('__v2_e2e_initialized')) {
      localStorage.clear();
      localStorage.setItem('expenses',JSON.stringify(records));
      localStorage.setItem('treeProgress',JSON.stringify({
        lastCheckIn:null,currentStreak:0,longestStreak:0,totalCheckInDays:0
      }));
      sessionStorage.setItem('__v2_e2e_initialized', 'yes');
    }
  },fixtures);
  await page.goto('http://127.0.0.1:4173/');
});

test('dashboard displays categories, calendar and weekly sections in approved order',async ({page})=>{
  await expect(page.locator('#spending-bars .category-detail-button')).toHaveCount(4);
  await expect(page.locator('#monthly-total')).toContainText('$27.50');
  const ids=['spending-visual','daily-calendar-preview','weekly-list'];
  const ys=await Promise.all(ids.map(id=>page.locator('#'+id).evaluate(el=>el.getBoundingClientRect().top)));
  expect(ys[0]).toBeLessThan(ys[1]);
  expect(ys[1]).toBeLessThan(ys[2]);
  await expect(page.locator('#recent-expenses-title')).toBeVisible();
  await expect(page.locator('#expense-history > div')).toHaveCount(3);
});

test('clicking a category opens its matching transaction, edit and delete controls',async ({page})=>{
  await page.locator('.category-detail-button',{hasText:'Transportation'}).click();
  await expect(page.locator('#category-detail-overlay')).toBeVisible();
  await expect(page.locator('#category-detail-total')).toContainText('$12.00');
  await expect(page.locator('#category-detail-transactions .detail-transaction')).toHaveCount(1);
  await page.locator('#category-detail-transactions button',{hasText:'Edit'}).click();
  await expect(page.locator('#amount')).toHaveValue('12');
  await expect(page.locator('#category-picker-button')).toContainText('Transportation');
});

test('weekly detail groups records by day and shows subtotals',async ({page})=>{
  await page.locator('.week-row[data-week="5"]').click();
  await expect(page.locator('#week-detail-overlay')).toBeVisible();
  await expect(page.locator('#week-detail-total')).toContainText('7.00');
  await expect(page.locator('.week-day-group')).toContainText('$7.00');
  await page.locator('#close-week-detail').click();
  await expect(page.locator('#week-detail-overlay')).toBeHidden();
});

test('history calendar selects a day and prefills its date for adding expense',async ({page})=>{
  await page.locator('#open-history-button').click();
  await expect(page.locator('#full-history-view')).toBeVisible();
  await page.locator('#full-calendar-grid .calendar-day[aria-label^="2026-11-28"]').click();
  await expect(page.locator('#selected-day-total')).toContainText('$8.50');
  await page.locator('#add-selected-day-expense').click();
  await expect(page.locator('#date')).toHaveValue('2026-11-28');
  await page.locator('#amount').fill('5+3');
  await page.locator('#save-expense-button').click();
  await expect(page.locator('#selected-day-total')).toContainText('$16.50');
});

test('icon-based picker supports all 13 categories and saves an expense',async ({page})=>{
  await page.locator('#add-expense-button').click();
  await page.locator('#category-picker-button').click();
  await expect(page.locator('#category-picker-list .category-picker-option')).toHaveCount(13);
  await page.locator('#category-picker-list button',{hasText:'Groceries'}).click();
  await page.locator('#amount').fill('2*4');
  await page.locator('#date').fill('2026-11-29');
  await page.locator('#save-expense-button').click();
  await expect(page.locator('#total-amount')).toContainText('35.50');
});

test('a new expense starts at the first enabled category, even after another selection',async ({page})=>{
  await page.locator('#add-expense-button').click();
  await page.locator('#category-picker-button').click();
  await page.locator('#category-picker-list button',{hasText:'Hobbies'}).click();
  await page.locator('#add-expense-button').click();
  await expect(page.locator('#category-picker-button')).toContainText('Food');
});

test('category preferences hide picker entries but not transaction reports',async ({page})=>{
  await page.locator('#open-settings').click();
  await expect(page.locator('#v2-settings-panel')).toBeVisible();
  const label=page.locator('.category-preference-row',{hasText:'Hangout'});
  await label.locator('input').uncheck();
  await page.locator('#save-category-preferences').click();
  await page.locator('#close-settings').click();
  await expect(page.locator('#spending-bars')).toContainText('Hangout');
  await page.locator('#add-expense-button').click();
  await page.locator('#category-picker-button').click();
  await expect(page.locator('#category-picker-list')).not.toContainText('Hangout');
});

test('JSON backup downloads and restore replaces only after safeguards',async ({page})=>{
  await page.locator('#open-settings').click();
  const before=await page.evaluate(()=>localStorage.getItem('expenses'));
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#backup-json-button').click();
  const download=await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^Luy-Note-Backup-.*\.json$/);
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);

  const backup={
    format:'luy-note-backup',version:1,exportedAt:'2026-11-29T12:00:00Z',
    entries:{expenses:JSON.stringify([{amount:2,category:'Groceries',note:'Market',date:'2026-11-29'}]),
      treeProgress:JSON.stringify({lastCheckIn:null,currentStreak:0,longestStreak:0,totalCheckInDays:0}),
      treePosition:null,categoryPreferencesV2:null}
  };
  await page.locator('#restore-json-file').setInputFiles({
    name:'demo-restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))
  });
  await expect(page.locator('#restore-json-status')).toContainText('Validated backup: 1 expenses');
  await page.locator('#restore-json-button').click();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
  await page.locator('#restore-safety-confirmed').check();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#restore-json-button').click();
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')).length)).toBe(1);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses'))[0].category)).toBe('Groceries');
});

test('damaged storage fails closed without overwriting records', async ({browser})=>{
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.addInitScript(()=>{localStorage.setItem('expenses','{broken-json');});
  await page.goto('http://127.0.0.1:4173/');
  await expect(page.locator('#data-safety-warning')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe('{broken-json');
  await context.close();
});


test('V1 CSV import adds missing expenses to the same history without duplicates',async ({page})=>{
  await page.locator('#open-settings').click();
  const csv='LUY NOTE - November 2026\n\nMONTHLY TOTAL\n21.00\n\nCATEGORY SUMMARY\nCategory,Amount\nFood,9.00\nTransport,12.00\n\nEXPENSES\nDate,Category,Amount,Note\n2026-11-28,Food,5.00,"Lunch"\n2026-11-12,Food,4.00,"Old lunch"\n2026-11-04,Transport,12.00,"Bus"\n';
  await page.locator('#import-csv-file').setInputFiles({name:'Luy-Note-November-2026.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await expect(page.locator('#import-csv-preview')).toContainText('2 already match');
  await expect(page.locator('#import-csv-preview')).toContainText('1 new transaction');
  const backupPromise=page.waitForEvent('download');
  await page.locator('#import-csv-backup').click();
  const backup=await backupPromise;
  expect(backup.suggestedFilename()).toMatch(/Backup/);
  await page.locator('#import-csv-merge').click();
  await expect(page.locator('#import-csv-result')).toContainText('check the confirmation box');
  await page.locator('#import-csv-backup-confirmed').check();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#import-csv-merge').click();
  await expect(page.locator('#import-csv-result')).toContainText('Import complete');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')).length)).toBe(5);
  await page.locator('#close-settings').click();
  await expect(page.locator('#monthly-total')).toContainText('$31.50');
  await page.locator('#open-settings').click();
  await page.locator('#import-csv-file').setInputFiles({name:'Luy-Note-November-2026.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await expect(page.locator('#import-csv-preview')).toContainText('0 new transaction');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')).length)).toBe(5);
});


test('accidentally opened Add Expense closes without saving and can be reopened',async ({page})=>{
  const before=await page.evaluate(()=>localStorage.getItem('expenses'));
  const treeBefore=await page.evaluate(()=>localStorage.getItem('treeProgress'));
  await page.locator('#add-expense-button').click();
  await expect(page.locator('#expense-form')).toBeVisible();
  await page.locator('#amount').fill('99');
  await page.locator('#close-expense-form').click();
  await expect(page.locator('#expense-form')).toBeHidden();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
  expect(await page.evaluate(()=>localStorage.getItem('treeProgress'))).toBe(treeBefore);
  await page.locator('#add-expense-button').click();
  await expect(page.locator('#amount')).toHaveValue('');
  await expect(page.locator('#save-expense-button')).toHaveText('Save Expense');
  await page.locator('#cancel-expense-button').click();
  await expect(page.locator('#expense-form')).toBeHidden();
});

test('cancel editing does not change original expense and calendar history stays open',async ({page})=>{
  const before=await page.evaluate(()=>localStorage.getItem('expenses'));
  await page.locator('#open-history-button').click();
  await page.locator('#full-calendar-grid .calendar-day[aria-label^="2026-11-28"]').click();
  await page.locator('#selected-day-expenses .daily-expense-item').first().locator('button',{hasText:'Edit'}).click();
  await expect(page.locator('#save-expense-button')).toHaveText('Update Expense');
  await page.locator('#amount').fill('5000');
  await page.locator('#cancel-expense-button').click();
  await expect(page.locator('#expense-form')).toBeHidden();
  await expect(page.locator('#full-history-view')).toBeVisible();
  await expect(page.locator('#selected-day-total')).toContainText('$8.50');
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
});


test('iPhone-size calculator toolbar supports all operators, caret entry and preserves saved data until Save',async ({page})=>{
  const before=await page.evaluate(()=>localStorage.getItem('expenses'));
  await page.locator('#add-expense-button').click();
  await expect(page.locator('#amount')).toHaveAttribute('inputmode','decimal');
  const operators=page.locator('.calculator-operator');
  await expect(operators).toHaveCount(4);
  for(const button of await operators.all()){
    const dimensions=await button.evaluate(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width}));
    expect(dimensions.height).toBeGreaterThanOrEqual(44);
    expect(dimensions.width).toBeGreaterThanOrEqual(44);
  }
  await page.locator('#amount').fill('10');
  await page.locator('[data-operator="+"]').click();
  await expect(page.locator('#amount')).toHaveValue('10+');
  await expect(page.locator('#amount')).toBeFocused();
  await page.locator('#amount').press('2');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('12');
  await page.locator('[data-operator="−"]').click();
  await page.locator('#amount').press('3');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('9');
  await page.locator('[data-operator="×"]').click();
  await page.locator('#amount').press('2');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('18');
  await page.locator('[data-operator="÷"]').click();
  await page.locator('#amount').press('3');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('6');
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
  await page.locator('#cancel-expense-button').click();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
});

test('toolbar replaces double operators, handles caret insertion, and saves only valid calculation',async ({page})=>{
  await page.locator('#add-expense-button').click();
  await page.locator('#amount').fill('12');
  await page.locator('[data-operator="+"]').click();
  await page.locator('[data-operator="×"]').click();
  await expect(page.locator('#amount')).toHaveValue('12×');
  await page.locator('#amount').press('3');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('36');
  await page.locator('#amount').evaluate(el=>el.setSelectionRange(1,1));
  await page.locator('[data-operator="+"]').click();
  await expect(page.locator('#amount')).toHaveValue('3+6');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('9');
  await page.locator('#save-expense-button').click();
  await expect(page.locator('#expense-form')).toBeHidden();
  const values=await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')));
  expect(values.at(-1).amount).toBe(9);
  expect(values).toHaveLength(5);
});


for(const width of [320,375,390,430]){
  test('expense form fits iPhone-sized '+width+'px viewport without clipped controls or data changes',async ({page})=>{
    await page.setViewportSize({width,height:700});
    const before=await page.evaluate(()=>({
      expenses:localStorage.getItem('expenses'),
      treeProgress:localStorage.getItem('treeProgress'),
      treePosition:localStorage.getItem('treePosition')
    }));
    await page.locator('#add-expense-button').click();
    await expect(page.locator('#expense-form')).toBeVisible();
    const geometry=await page.evaluate(()=>{
      const selectors=['#expense-form','#amount','.calculator-toolbar','#calculate-amount',
        '#category-picker-button','#date','#note','#save-expense-button','#cancel-expense-button','#close-expense-form'];
      const nodes=selectors.map(selector=>{
        const el=document.querySelector(selector), r=el.getBoundingClientRect();
        return {selector,left:r.left,right:r.right,width:r.width,height:r.height};
      });
      const operators=[...document.querySelectorAll('.calculator-toolbar button')].map(el=>{
        const r=el.getBoundingClientRect();
        return {left:r.left,right:r.right,width:r.width,height:r.height};
      });
      return {screen:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,nodes,operators};
    });
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.screen);
    for(const item of [...geometry.nodes,...geometry.operators]){
      expect(item.left).toBeGreaterThanOrEqual(0);
      expect(item.right).toBeLessThanOrEqual(width+0.5);
    }
    for(const item of geometry.operators){
      expect(item.height).toBeGreaterThanOrEqual(44);
      expect(item.width).toBeGreaterThanOrEqual(44);
    }
    await page.locator('#amount').fill('12');
    await page.locator('[data-operator="+"]').click();
    await page.locator('#amount').press('3');
    await page.locator('#calculate-amount').click();
    await expect(page.locator('#amount')).toHaveValue('15');
    await page.locator('#cancel-expense-button').click();
    expect(await page.evaluate(()=>({
      expenses:localStorage.getItem('expenses'),
      treeProgress:localStorage.getItem('treeProgress'),
      treePosition:localStorage.getItem('treePosition')
    }))).toEqual(before);
  });
}
test('touch-capable iPhone-sized controls remain tappable in compact visible area',async ({browser})=>{
  const context=await browser.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  try {
    const page=await context.newPage();
    await page.clock.install({time:new Date('2026-11-29T12:00:00')});
    await page.goto('http://127.0.0.1:4173/');
    await page.locator('#add-expense-button').tap();
    await page.locator('#amount').fill('8');
    await page.locator('[data-operator="×"]').tap();
    await expect(page.locator('#amount')).toHaveValue('8×');
    await page.locator('#amount').press('2');
    await page.locator('#calculate-amount').tap();
    await expect(page.locator('#amount')).toHaveValue('16');
    await page.locator('#close-expense-form').tap();
    await expect(page.locator('#expense-form')).toBeHidden();
  } finally { await context.close(); }
});


test('iPhone decimal-comma keyboard saves correct numeric amount without touching earlier expenses',async ({page})=>{
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')));
  const oldTree=await page.evaluate(()=>localStorage.getItem('treeProgress'));
  await page.locator('#add-expense-button').click();
  await page.locator('#amount').fill('12,50');
  await page.locator('#save-expense-button').click();
  await expect(page.locator('#expense-form')).toBeHidden();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('expenses')));
  expect(after.slice(0,before.length)).toEqual(before);
  expect(after).toHaveLength(before.length+1);
  expect(after.at(-1).amount).toBe(12.5);
  expect(await page.evaluate(()=>localStorage.getItem('treeProgress'))).toBe(oldTree);
});

test('comma decimals work with calculator operators and invalid commas never overwrite expenses',async ({page})=>{
  const before=await page.evaluate(()=>localStorage.getItem('expenses'));
  await page.locator('#add-expense-button').click();
  await page.locator('#amount').fill('5,25');
  await page.locator('[data-operator="+"]').click();
  await page.locator('#amount').press('2');
  await page.locator('#calculate-amount').click();
  await expect(page.locator('#amount')).toHaveValue('7.25');
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
  await page.locator('#amount').fill('12,3,4');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#save-expense-button').click();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
  await page.locator('#cancel-expense-button').click();
  expect(await page.evaluate(()=>localStorage.getItem('expenses'))).toBe(before);
});
