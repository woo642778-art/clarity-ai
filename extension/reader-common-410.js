/* Local reading history; no network, no extra permissions. */
var ClarityReader41=(()=>{'use strict';
 const api=()=>globalThis.browser||globalThis.chrome;
 function storage(method,arg){return new Promise((resolve,reject)=>{let done=false;const end=(err,val)=>{if(done)return;done=true;clearTimeout(t);err?reject(err):resolve(val);};const t=setTimeout(()=>end(Error('reading storage timeout')),3500);try{const a=api(),s=a.storage.local,cb=v=>{const e=a.runtime?.lastError;end(e?Error(e.message):null,v);};const r=globalThis.browser?s[method](arg):s[method](arg,cb);if(r?.then)r.then(v=>end(null,v),e=>end(e));}catch(e){end(e);}});}
 const key=origin=>'clarityReader41:'+origin;
 function url(value){try{const u=new URL(value);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;return u;}catch{return null;}}
 function page(value){const u=url(value);if(!u)return '';u.hash='';return u.href;}
 function reader(value){const u=url(value);return !!u&&(/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|webtoon|webtoons|toontoki|toonily|mangadex|mangatoon|mangakakalot|manganato|mangafire|mangareader)[a-z0-9-]*\./i.test(u.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics|chapter|episode)(?:\/|$)/i.test(u.pathname));}
 function landing(value){const u=url(value);return !!u&&!u.search&&!u.hash&&/^\/(?:index\.(?:html?|php))?$/i.test(u.pathname);}
 function valid(row,origin){const u=url(row?.url);return !!u&&u.origin===origin&&page(u.href)===row.url&&reader(u.href)&&!landing(u.href)&&Number.isFinite(row.y)&&row.y>=0&&Number.isFinite(row.at)&&row.at<=Date.now()+60000;}
 async function load(origin){const k=key(origin),r=(await storage('get',[k]))?.[k]||{};return {auto:r.auto!==false,home:r.home===true,pending:r.pending&&typeof r.pending.url==='string'&&url(r.pending.url)?.origin===origin&&Number.isFinite(r.pending.at)&&Math.abs(Date.now()-r.pending.at)<60000?r.pending:null,rows:(Array.isArray(r.rows)?r.rows:[]).filter(q=>valid(q,origin)).slice(0,30)};}
 async function write(origin,r){await storage('set',{[key(origin)]:r});return r;}
 return {storage,key,page,url,reader,landing,valid,load,write};
})();
