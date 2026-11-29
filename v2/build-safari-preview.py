#!/usr/bin/env python3
"""Build a standalone, synthetic-only Safari preview of the actual V2 source.

This is for manual device testing. Its localStorage variable is an in-memory
Map, so it can never read/write the real V1 site's browser data.
"""
from pathlib import Path
import re
import json

ROOT=Path(__file__).resolve().parent.parent
html=(ROOT/'index.html').read_text(encoding='utf-8')
css=(ROOT/'style.css').read_text(encoding='utf-8')
source_files=[
  ROOT/'v2'/'data-safety.mjs',
  ROOT/'v2'/'calendar.mjs',
  ROOT/'v2'/'categories.mjs',
  ROOT/'v2'/'form-controls.mjs',
  ROOT/'v2'/'csv-import.mjs',
  ROOT/'app.js',
]
js=[]
for source in source_files:
    text=source.read_text(encoding='utf-8')
    text=re.sub(r'^import\s+[^\n]*\s+from\s+[^\n]*;\s*$', '', text, flags=re.MULTILINE)
    text=re.sub(r'^export\s+(?=const\s|function\s|class\s)', '', text, flags=re.MULTILINE)
    if re.search(r'^\s*(import|export)\s',text,re.MULTILINE):
        raise SystemExit(f'Unhandled module syntax in {source}')
    js.append(f'\n/* SOURCE: {source.relative_to(ROOT)} */\n'+text)

bootstrap=r"""
/* This shadows window.localStorage. Real browser data is never accessed. */
const localStorage = (() => {
  const values = new Map();
  const now = new Date();
  const year=now.getFullYear();
  const month=String(now.getMonth()+1).padStart(2,'0');
  const key=day=>year+'-'+month+'-'+String(day).padStart(2,'0');
  const records=[
    {amount:5,category:'Food',note:'Lunch',date:key(2)},
    {amount:3.5,category:'Drinks',note:'Coffee',date:key(2)},
    {amount:12,category:'Transport',note:'Bus',date:key(4)},
    {amount:7,category:'Hangout',note:'Friends',date:key(6)},
    {amount:19,category:'Groceries',note:'Market',date:key(9)},
    {amount:4.5,category:'Subscriptions',note:'Music',date:key(11)}
  ];
  values.set('expenses',JSON.stringify(records));
  values.set('treeProgress',JSON.stringify({
    lastCheckIn:null,currentStreak:0,longestStreak:0,totalCheckInDays:0
  }));
  return {
    getItem(key){return values.has(key)?values.get(key):null;},
    setItem(key,value){values.set(key,String(value));},
    removeItem(key){values.delete(key);},
    clear(){values.clear();}
  };
})();
"""
if '<script type="module" src="app.js"></script>' not in html:
    raise SystemExit('Expected app script is missing')
html=html.replace('<script type="module" src="app.js"></script>','<script>\n'+bootstrap+'\n'+'\n'.join(js)+'\n</script>')
html=html.replace('<link rel="stylesheet" href="style.css">','<style>\n'+css+'\n</style>')
html=html.replace('<link rel="manifest" href="manifest.json">','')
html=html.replace('<link rel="apple-touch-icon" href="icon-512.png">','')
html=html.replace('<title>Luy Note</title>','<title>Luy Note V2 — Safe Safari Preview</title>')
html=html.replace('<h1>Luy Note</h1>','<h1>Luy Note <small style="font-size:12px;font-weight:500">V2 TEST COPY</small></h1>')
# The warning is visible before any JavaScript loads, and never touches real data.
banner=('''<p style="border-radius:12px;background:#E7F0E9;padding:11px;font-size:12px;line-height:1.4">
<strong>Safe test copy:</strong> Uses fictional expenses only, stored temporarily in this page.
Refresh to reset. Your real Luy Note data is not read or changed.</p>''')
html=html.replace('<header id="v2-header">',banner+'\n<header id="v2-header">')
out=ROOT/'v2'/'Luy-Note-V2-Safari-Test.html'
out.write_text(html,encoding='utf-8')
print(f'Generated: {out} ({out.stat().st_size} bytes)')
