import {CATEGORY_LIBRARY, canonicalCategory, validateCategoryPreferences} from './categories.mjs';
const STORAGE_KEY='categoryPreferencesV2';
export function calculateAmount(value) {
  // Accept decimal commas from iPhone keyboards configured for comma-decimal locales.
  // The amount field uses commas ONLY as decimal separators, never thousands separators.
  // Normalize for calculation, but save the numeric result using the existing data format.
  const expr=String(value).replace(/\s/g,'').replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  if(!/^\d*\.?\d+(?:[+\-*/]\d*\.?\d+)*$/.test(expr))throw new Error('Enter a valid amount such as 5+3 or 12/2.');
  const tokens=expr.match(/\d*\.?\d+|[+\-*/]/g);
  const values=[Number(tokens[0])],ops=[];
  for(let i=1;i<tokens.length;i+=2){
    const op=tokens[i],n=Number(tokens[i+1]);
    if(op==='*'||op==='/'){
      const left=values.pop();
      if(op==='/'&&n===0)throw new Error('Cannot divide by zero.');
      values.push(op==='*'?left*n:left/n);
    }else {ops.push(op);values.push(n);}
  }
  let amount=values[0];
  for(let i=0;i<ops.length;i++)amount+=ops[i]==='+'?values[i+1]:-values[i+1];
  if(!Number.isFinite(amount)||amount<=0)throw new Error('Amount must be greater than zero.');
  return Math.round((amount+Number.EPSILON)*100)/100;
}
export function initializeCategoryControls({storage,categorySelect}) {
  const byId=id=>document.getElementById(id);
  let enabled=CATEGORY_LIBRARY.map(c=>c.key),draft=enabled.slice(),editCategory=null;
  try{
    const raw=storage.getItem(STORAGE_KEY);
    if(raw!==null)enabled=validateCategoryPreferences(JSON.parse(raw));
  }catch(error){console.warn('Category preferences unreadable; stored copy untouched',error);}
  draft=enabled.slice();
  const chooser=byId('category-picker-button'),menu=byId('category-picker-list');
  function closePicker(){menu.classList.add('hidden');chooser.setAttribute('aria-expanded','false');}
  function renderPicker() {
    const selected=canonicalCategory(categorySelect.value);
    categorySelect.replaceChildren();menu.replaceChildren();
    const choices=CATEGORY_LIBRARY.filter(c=>enabled.includes(c.key)||(editCategory&&c.key===canonicalCategory(editCategory)));
    for(const c of choices){
      const option=new Option(c.key,c.key);
      categorySelect.appendChild(option);
      const btn=document.createElement('button');
      btn.type='button';btn.className='category-picker-option';btn.textContent=c.icon+' '+c.key;
      btn.addEventListener('click',()=>{categorySelect.value=c.key;renderChoice();closePicker();});
      menu.appendChild(btn);
    }
    categorySelect.value=choices.some(c=>c.key===selected)?selected:choices[0].key;
    renderChoice();
  }
  function renderChoice(){
    const current=CATEGORY_LIBRARY.find(c=>c.key===categorySelect.value);
    chooser.textContent=(current?.icon||'•')+' '+(current?.key||'Category')+'  ⌄';
  }
  chooser.addEventListener('click',()=>{
    const open=menu.classList.contains('hidden');
    menu.classList.toggle('hidden',!open);
    chooser.setAttribute('aria-expanded',String(open));
  });
  function setEditingCategory(category=null) {
    editCategory=category;
    // Starting a fresh expense always selects the first enabled category.
    // Editing must instead preserve the existing category, including hidden ones.
    if(category===null){
      categorySelect.value='';
    }else{
      categorySelect.value=canonicalCategory(category);
    }
    renderPicker();
    closePicker();
  }
  function drawSettings() {
    const list=byId('category-preferences');list.replaceChildren();
    for(const c of CATEGORY_LIBRARY){
      const label=document.createElement('label');label.className='category-preference-row';
      const checkbox=document.createElement('input');checkbox.type='checkbox';
      checkbox.checked=draft.includes(c.key);
      checkbox.addEventListener('change',()=>{
        draft=draft.filter(key=>key!==c.key);
        if(checkbox.checked)draft.push(c.key);
        byId('category-preferences-message').textContent='Changes not saved yet.';
      });
      const text=document.createElement('span');text.textContent=c.icon+' '+c.key;
      label.append(checkbox,text);list.appendChild(label);
    }
  }
  const same=()=>draft.length===enabled.length&&draft.every(x=>enabled.includes(x));
  function openSettings(){
    draft=enabled.slice();drawSettings();
    byId('category-preferences-message').textContent='';
    document.body.classList.add('settings-open');
    window.scrollTo({top:0});
  }
  function closeSettings(){
    if(!same()&&!window.confirm('Discard unsaved category changes?'))return;
    document.body.classList.remove('settings-open');
    window.scrollTo({top:0});
  }
  byId('open-settings').addEventListener('click',openSettings);
  byId('close-settings').addEventListener('click',closeSettings);
  byId('discard-category-preferences').addEventListener('click',()=>{
    if(!same()&&!window.confirm('Discard unsaved category changes?'))return;
    draft=enabled.slice();drawSettings();
    byId('category-preferences-message').textContent='Changes discarded.';
  });
  byId('save-category-preferences').addEventListener('click',()=>{
    try{
      const approved=validateCategoryPreferences(draft);
      storage.setItem(STORAGE_KEY,JSON.stringify(approved));
      enabled=approved;draft=approved.slice();renderPicker();
      byId('category-preferences-message').textContent='Category choices saved.';
    }catch(error){byId('category-preferences-message').textContent=error.message;}
  });
  byId('export-csv-settings').addEventListener('click',()=>byId('export-button').click());
  renderPicker();
  return {setEditingCategory,renderPicker,closePicker};
}
