/** Pure calendar calculations: no browser storage, no UI side effects. */
export function dateKey(year, monthIndex, day) {
  const month = String(monthIndex + 1).padStart(2, '0');
  return String(year).padStart(4, '0') + '-' + month + '-' + String(day).padStart(2, '0');
}
export function calendarDays(year, monthIndex, expenses) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startOffset = new Date(year, monthIndex, 1).getDay(); // Sunday first
  const totals = Object.create(null);
  for (const item of expenses) {
    if (typeof item.date !== 'string' || typeof item.amount !== 'number') continue;
    totals[item.date] = (totals[item.date] || 0) + item.amount;
  }
  const days = Array.from({ length: startOffset }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    const key = dateKey(year, monthIndex, day);
    days.push({day, key, total: totals[key] || 0, hasExpenses: Object.hasOwn(totals,key)});
  }
  return days;
}
export function dayExpenses(expenses, key) {
  return expenses.map((expense, index) => ({expense,index}))
    .filter(item => item.expense.date === key)
    .reverse();
}
export function dayTotal(expenses, key) {
  return dayExpenses(expenses,key).reduce((sum,item) => sum + item.expense.amount, 0);
}
