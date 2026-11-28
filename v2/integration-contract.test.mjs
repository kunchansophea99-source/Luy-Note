import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');

test('all directly referenced HTML ids exist',()=>{
  const ids=[...app.matchAll(/getElementById\("([^"]+)"\)/g)].map(match=>match[1]);
  const missing=[...new Set(ids)].filter(id=>!html.includes('id="'+id+'"'));
  assert.deepEqual(missing,[]);
});
test('all HTML ids are unique',()=>{
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length);
});
test('dashboard follows the approved section order',()=>{
  const order=['add-expense-button','month-navigation','monthly-summary','spending-visual',
    'daily-calendar-preview','weekly-list','recent-expenses-title'];
  const positions=order.map(id=>html.indexOf('id="'+id+'"'));
  assert.ok(positions.every(x=>x>=0),'Dashboard element missing');
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
});
test('history, popup and edit controls are present',()=>{
  for(const id of ['full-history-view','full-calendar-grid','selected-day-expenses',
    'add-selected-day-expense','category-detail-overlay','category-detail-transactions',
    'week-detail-transactions','open-history-button']){
    assert.ok(html.includes('id="'+id+'"'),id);
  }
});
test('calculator, icon category picker and save/discard settings are present',()=>{
  for(const id of ['calculate-amount','category-picker-button','category-picker-list',
    'category-preferences','save-category-preferences','discard-category-preferences']){
    assert.ok(html.includes('id="'+id+'"'),id);
  }
});
test('JSON backup and restore require visible confirmation controls',()=>{
  for(const id of ['backup-json-button','restore-json-file','restore-json-button',
    'restore-safety-confirmed','data-safety-warning']){
    assert.ok(html.includes('id="'+id+'"'),id);
  }
  assert.match(app,/applyRestore\(localStorage/);
});
test('tree is hidden, not wiped from storage',()=>{
  assert.match(css,/#tree-companion, #tree-popup-overlay\s*\{display:none/);
  assert.doesNotMatch(app,/localStorage\.removeItem\(["']treeProgress/);
});
test('scripts run as browser modules for imported dependencies',()=>{
  assert.match(html,/<script type="module" src="app\.js"><\/script>/);
});
