/**
 * V2 category catalog. Legacy storage labels are kept intact until users
 * actively choose a different category; reports display friendly labels.
 */
export const CATEGORY_LIBRARY = Object.freeze([
  {key:'Food',icon:'🍜',color:'#D98C6A'},
  {key:'Drinks',icon:'☕',color:'#D9A0A7'},
  {key:'Groceries',icon:'🧺',color:'#A9BA84'},
  {key:'Transportation',icon:'🚗',color:'#86A8B5'},
  {key:'Bills',icon:'🧾',color:'#D3AC62'},
  {key:'Education',icon:'🎓',color:'#6F9D96'},
  {key:'Shopping',icon:'🛍️',color:'#AA9CC5'},
  {key:'Health',icon:'💗',color:'#7FA083'},
  {key:'Hangout',icon:'👥',color:'#D8A789'},
  {key:'Entertainment',icon:'🎟️',color:'#B59BC7'},
  {key:'Subscriptions',icon:'🔁',color:'#8DB6B2'},
  {key:'Hobbies',icon:'🎨',color:'#B7AA91'},
  {key:'Other',icon:'⋯',color:'#B5A89A'}
]);
export const LEGACY_CATEGORIES = Object.freeze({Transport:'Transportation', Learning:'Education'});
export function canonicalCategory(key) { return LEGACY_CATEGORIES[key] || key; }
export function categoryInfo(key) {
  return CATEGORY_LIBRARY.find(item => item.key === canonicalCategory(key)) || {key:String(key), icon:'•', color:'#B5A89A'};
}
export function defaultVisibleCategories() {
  return ['Food','Drinks','Transportation','Shopping','Bills','Health','Education','Other'];
}
export function validateCategoryPreferences(value) {
  if (!Array.isArray(value) || !value.length) throw new Error('Select at least one category.');
  if (value.some(key => !CATEGORY_LIBRARY.some(c => c.key === key))) throw new Error('Unknown category.');
  if (new Set(value).size !== value.length) throw new Error('Duplicate category.');
  return CATEGORY_LIBRARY.filter(item => value.includes(item.key)).map(item => item.key);
}
export function monthCategoryTotals(expenses, year, zeroBasedMonth) {
  const prefix=String(year)+'-'+String(zeroBasedMonth+1).padStart(2,'0')+'-';
  const totals=new Map();
  for (const item of expenses) {
    if (!item.date.startsWith(prefix)) continue;
    const key=canonicalCategory(item.category);
    totals.set(key,(totals.get(key)||0)+item.amount);
  }
  return [...totals].filter(([,amount])=>amount>0)
    .sort((a,b)=>b[1]-a[1]).map(([key,amount])=>({key,amount,...categoryInfo(key)}));
}
export function weekRecords(expenses, year, month, weekNumber) {
  const prefix=String(year)+'-'+String(month+1).padStart(2,'0')+'-';
  const first=(weekNumber-1)*7+1,last=Math.min(first+6,new Date(year,month+1,0).getDate());
  if (weekNumber<1||weekNumber>5||first>last) return [];
  return expenses.map((expense,index)=>({expense,index}))
    .filter(item=>item.expense.date.startsWith(prefix) && Number(item.expense.date.slice(8))>=first && Number(item.expense.date.slice(8))<=last)
    .sort((a,b)=>b.expense.date.localeCompare(a.expense.date)||b.index-a.index);
}
