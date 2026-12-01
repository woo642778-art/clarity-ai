/* Local reading history; no network, no extra permissions. */
var ClarityReader41=(()=>{'use strict';
 const api=()=>globalThis.browser||globalThis.chrome;
 function storage(method,arg){return new Promise((resolve,reject)=>{let done=false;const end=(err,val)=>{if(done)return;done=true;clearTimeout(t);err?reject(err):resolve(val);};const t=setTimeout(()=>end(Error('reading storage timeout')),3500);try{const a=api(),s=a.storage.local,cb=v=>{const e=a.runtime?.lastError;end(e?Error(e.message):null,v);};const r=globalThis.browser?s[method](arg):s[method](arg,cb);if(r?.then)r.then(v=>end(null,v),e=>end(e));}catch(e){end(e);}});}
 const key=origin=>'clarityReader41:'+origin;
 function url(value){try{const u=new URL(value);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;return u;}catch{return null;}}
 function page(value){const u=url(value);if(!u)return '';u.hash='';return u.href;}
 function reader(value){const u=url(value);return !!u&&(/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|marumaru|copytoon|toonsarang|funbe|wfwf|jmana|toki\d+(?=\.)|webtoon|webtoons|toontoki|toonily|mangadex|mangatoon|mangakakalot|manganato|mangafire|mangareader)[a-z0-9-]*\./i.test(u.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics|chapter|episode)(?:\/|$)/i.test(u.pathname));}
 function landing(value){const u=url(value);return !!u&&!u.search&&!u.hash&&/^\/(?:index\.(?:html?|php))?$/i.test(u.pathname);}
 function valid(row,origin){const u=url(row?.url);return !!u&&u.origin===origin&&page(u.href)===row.url&&reader(u.href)&&!landing(u.href)&&Number.isFinite(row.y)&&row.y>=0&&Number.isFinite(row.at)&&row.at<=Date.now()+60000;}
 async function load(origin){const k=key(origin),r=(await storage('get',[k]))?.[k]||{};return {auto:r.auto!==false,home:r.home===true,pending:r.pending&&typeof r.pending.url==='string'&&url(r.pending.url)?.origin===origin&&Number.isFinite(r.pending.at)&&Math.abs(Date.now()-r.pending.at)<60000?r.pending:null,rows:(Array.isArray(r.rows)?r.rows:[]).filter(q=>valid(q,origin)).slice(0,30)};}
 async function write(origin,r){await storage('set',{[key(origin)]:r});await remember(origin,r.rows?.[0]?.at||0);return r;}
 /* 5.6.0: sites that change address (blacktoon511 -> blacktoon512, .com -> .net) are one "family": the main domain label
    without digits. History from the family's other addresses is carried over when the user opens a new address. */
 const SECOND=new Set(['co','or','ne','go','ac','re','pe','com','net','org','edu','gov']);
 function family(value){const u=url(value);if(!u||!reader(u.href))return null;const l=u.hostname.toLowerCase().replace(/\.$/,'').split('.');if(l.length<2||/^\d+$/.test(l[l.length-1]))return null;let i=l.length-2;if(l.length>=3&&SECOND.has(l[i])&&l[l.length-1].length===2)i--;const f=l[i].replace(/\d+/g,'').replace(/^-+|-+$/g,'');/* 5.9.3: newtoki now uses toki<number> addresses */const alias={toki:'newtoki'};return f.length>=3||alias[f]?(alias[f]||f):null;}
 const fkey=f=>'clarityFamily56:'+f;
 async function index(f){const k=fkey(f);let rec=(await storage('get',[k]))?.[k];if(rec)return rec;/* one-time scan for history saved before 5.6.0, which has no family index yet */const all=(await storage('get',null))||{},origins={};for(const [n,v] of Object.entries(all)){if(!n.startsWith('clarityReader41:'))continue;const o=n.slice(16);if(family(o+'/')!==f)continue;origins[o]=Array.isArray(v?.rows)?Math.max(0,...v.rows.map(q=>+q?.at||0)):0;}rec={origins};await storage('set',{[k]:rec});return rec;}
 async function remember(origin,at){const f=family(origin+'/');if(!f)return;const k=fkey(f),cur=await index(f),list={...cur.origins};/* 5.7.0: the index only orders addresses, so it is rewritten when an address is new or its time moved by 10 minutes */if(origin in list&&at-(list[origin]||0)<600000)return;list[origin]=Math.max(list[origin]||0,at||0);const keep=Object.entries(list).sort((a,b)=>b[1]-a[1]).slice(0,12);await storage('set',{[k]:{origins:Object.fromEntries(keep)}});}
 function rebase(row,origin){const u=url(row?.url);if(!u)return null;const v=origin+u.pathname+u.search;return {...row,url:v,movedFrom:row.movedFrom||u.origin};}
 // Returns {fresh,row,from}: fresh is true when another address of the family has newer history than this one.
 async function migrate(origin){const f=family(origin+'/');if(!f)return {fresh:false};const idx=(await index(f)).origins||{};const others=Object.keys(idx).filter(o=>o!==origin&&url(o+'/'));
  const mine=await load(origin),mineAt=mine.rows[0]?.at||0;if(!others.length){await remember(origin,mineAt);return {fresh:false};}
  const keys=others.map(key),got=(await storage('get',keys))||{};let merged=[...mine.rows],newest=null,from=null;
  for(const o of others){const r=got[key(o)];if(!r||!Array.isArray(r.rows))continue;for(const q of r.rows){if(!valid(q,o))continue;const m=rebase(q,origin);if(!m||!valid(m,origin))continue;merged.push(m);if(q.at>mineAt&&(!newest||q.at>newest.at)){newest=m;from=o;}}}
  if(!newest){await remember(origin,mineAt);return {fresh:false};}
  const byUrl=new Map();for(const q of merged){const p=byUrl.get(q.url);if(!p||q.at>p.at)byUrl.set(q.url,q);}
  mine.rows=[...byUrl.values()].sort((a,b)=>b.at-a.at).slice(0,30);const rec=(await storage('get',[key(origin)]))?.[key(origin)]||{};
  await write(origin,{...rec,auto:mine.auto,home:mine.home,pending:mine.pending,rows:mine.rows});return {fresh:true,row:mine.rows.find(q=>q.url===newest.url)||newest,from};}
 return {storage,key,page,url,reader,landing,valid,load,write,family,migrate};
})();
