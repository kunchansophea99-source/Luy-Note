/**
 * V1 CSV importer. V1 exports monthly reports with a category summary followed
 * by EXPENSES / Date,Category,Amount,Note. Summary totals are never imported.
 * Pure and non-mutating: calling code must require user confirmation to persist.
 */
import { validateExpenseRecords } from './data-safety.mjs';

const MAX_RECORDS = 10000;
const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseRows(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_INPUT_BYTES) {
    throw new Error('CSV must be a text file smaller than 2 MB.');
  }
  const rows=[];
  let row=[], cell='', quoted=false, atStart=true;
  const value=text.replace(/^\uFEFF/,'');
  for(let i=0;i<value.length;i++){
    const ch=value[i];
    if(quoted){
      if(ch==='"' && value[i+1]==='"'){cell+='"';i++;}
      else if(ch==='"'){quoted=false;}
      else cell+=ch;
    } else if(ch==='"'){
      if(!atStart)throw new Error('Unexpected quote in CSV.');
      quoted=true;atStart=false;
    } else if(ch===','){
      row.push(cell);cell='';atStart=true;
    } else if(ch==='\n'||ch==='\r'){
      if(ch==='\r'&&value[i+1]==='\n')i++;
      row.push(cell);rows.push(row);
      row=[];cell='';atStart=true;
    } else {
      cell+=ch;atStart=false;
    }
  }
  if(quoted)throw new Error('CSV contains an unclosed quoted field.');
  if(cell!==''||row.length){row.push(cell);rows.push(row);}
  return rows;
}

function validDate(value){
 if(!DATE_PATTERN.test(value))return false;
 const [y,m,d]=value.split('-').map(Number);
 const test=new Date(Date.UTC(y,m-1,d));
 return test.getUTCFullYear()===y&&test.getUTCMonth()+1===m&&test.getUTCDate()===d;
}

function fingerprint(item){
 return JSON.stringify([item.date,item.category,Math.round(item.amount*100),item.note]);
}

/** Extract only the dated expense rows from a genuine V1 monthly CSV export. */
export function parseV1ExpenseCSV(text){
 const rows=parseRows(text);
 const marker=rows.findIndex(row=>row.length===1&&row[0].trim()==='EXPENSES');
 if(marker<0)throw new Error('This is not a Luy Note V1 monthly CSV (EXPENSES section missing).');
 const heading=rows[marker+1];
 if(!heading || heading.length!==4 || heading.map(x=>x.trim()).join(',')!=='Date,Category,Amount,Note'){
  throw new Error('The V1 expense columns must be Date,Category,Amount,Note.');
 }
 const records=[];
 for(let index=marker+2;index<rows.length;index++){
  const row=rows[index];
  if(row.length===1&&row[0].trim()==='')continue;
  if(row.length!==4)throw new Error('Malformed CSV transaction on row '+(index+1)+'.');
  const [dateRaw,categoryRaw,amountRaw,note]=row;
  const date=dateRaw.trim(),category=categoryRaw.trim(),amountText=amountRaw.trim();
  const amount=Number(amountText);
  if(!validDate(date)||!category||!/^\d+(?:\.\d{1,2})?$/.test(amountText)||!Number.isFinite(amount)||amount<=0){
    throw new Error('Invalid expense on CSV row '+(index+1)+'. No records were imported.');
  }
  records.push({date,category,amount,note});
  if(records.length>MAX_RECORDS)throw new Error('CSV has too many transactions.');
 }
 if(!records.length)throw new Error('The CSV has no expense transactions to import.');
 validateExpenseRecords(records);
 return records;
}

/**
 * Count-based reconciliation prevents accidental re-import of the same export.
 * Existing exact-match transactions are retained, not overwritten.
 * Two distinct real transactions sharing every field are indistinguishable
 * from duplicates; show the limitation to the user before import.
 */
export function prepareCSVImport(csvText,existing){
 validateExpenseRecords(existing);
 const incoming=parseV1ExpenseCSV(csvText);
 const existingCounts=new Map();
 for(const item of existing){
  const key=fingerprint(item);
  existingCounts.set(key,(existingCounts.get(key)||0)+1);
 }
 const incomingCounts=new Map(), toAdd=[];
 for(const item of incoming){
  const key=fingerprint(item);
  const seen=(incomingCounts.get(key)||0)+1;
  incomingCounts.set(key,seen);
  if(seen>(existingCounts.get(key)||0))toAdd.push(item);
 }
 return {
  incomingCount:incoming.length,
  matchedCount:incoming.length-toAdd.length,
  newCount:toAdd.length,
  newRecords:toAdd,
 };
}

/** Builds one combined array only after the caller confirms and backups succeed. */
export function buildMergedExpenses(existing,prepared,generateId=()=>crypto.randomUUID()){
 validateExpenseRecords(existing);
 if(!prepared||!Array.isArray(prepared.newRecords))throw new Error('No prepared CSV import.');
 const candidate=existing.map(record=>({...record}));
 const ids=new Set(existing.filter(r=>r.id).map(r=>r.id));
 for(const record of prepared.newRecords){
   let id=null;
   for(let attempt=0;attempt<20;attempt++){
     const next=generateId();
     if(typeof next==='string'&&next.trim()&&!ids.has(next)){id=next;break;}
   }
   if(!id)throw new Error('Unable to generate a unique expense ID.');
   ids.add(id);
   candidate.push({...record,id});
 }
 validateExpenseRecords(candidate);
 return candidate;
}
