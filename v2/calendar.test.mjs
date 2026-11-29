import test from 'node:test';
import assert from 'node:assert/strict';
import { dateKey, calendarDays, dayExpenses, dayTotal } from './calendar.mjs';

const expenses = [
  {amount:5,category:'Food',note:'Lunch',date:'2026-11-28'},
  {amount:3.5,category:'Drinks',note:'Coffee',date:'2026-11-28'},
  {amount:12,category:'Learning',note:'Book',date:'2026-10-01'}
];
test('date keys use local calendar dates without UTC shifts', () => {
  assert.equal(dateKey(2026,10,28),'2026-11-28');
  assert.equal(dateKey(2027,0,1),'2027-01-01');
});
test('month grid has correctly placed first day and dates', () => {
  const days=calendarDays(2026,10,expenses);
  assert.equal(days.length, 30);
  assert.equal(days[0].key,'2026-11-01');
  assert.equal(days[27].key,'2026-11-28');
});
test('February leap year is handled', () => {
  const a=calendarDays(2028,1,[]);
  assert.equal(a.filter(Boolean).length,29);
  assert.equal(a.at(-1).key,'2028-02-29');
});
test('missing days have no total and no expense indicator', () => {
  const day=calendarDays(2026,10,expenses)[13];
  assert.equal(day.key,'2026-11-14');
  assert.equal(day.total,0);
  assert.equal(day.hasExpenses,false);
});
test('multiple same-day purchases are summed without rounding or deletion', () => {
  const day=calendarDays(2026,10,expenses)[27];
  assert.equal(day.total,8.5);
  assert.equal(day.hasExpenses,true);
});
test('daily details contain original indexes for safe edit/delete', () => {
  const day=dayExpenses(expenses,'2026-11-28');
  assert.deepEqual(day.map(item=>item.index),[1,0]);
  assert.equal(dayTotal(expenses,'2026-11-28'),8.5);
});
test('empty day returns empty list and zero', () => {
  assert.deepEqual(dayExpenses(expenses,'2026-11-29'),[]);
  assert.equal(dayTotal(expenses,'2026-11-29'),0);
});
test('calendar calculation does not mutate expense list', () => {
  const before=JSON.stringify(expenses);
  calendarDays(2026,10,expenses);
  dayExpenses(expenses,'2026-11-28');
  assert.equal(JSON.stringify(expenses),before);
});
