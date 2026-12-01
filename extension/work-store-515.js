/* Clarity 5.15.0: storage for the work information page (saved profiles, recently viewed works).
   Replaces the storage half of work-ai-511.js; the AI half was removed with the question box. */
var ClarityWorkStore=(()=>{'use strict';
 const api=()=>globalThis.browser||globalThis.chrome;
 const store=(op,arg)=>new Promise((res,rej)=>{const s=api()?.storage?.local;if(!s)return rej(Error('storage unavailable'));try{const r=s[op](arg,v=>{const e=api().runtime?.lastError;e?rej(Error(e.message)):res(v);});if(r&&typeof r.then==='function')r.then(res,rej);}catch(e){rej(e);}});
 const CKEY='clarityWork511';
 const norm=t=>String(t||'').toLowerCase().normalize('NFKC').replace(/[\s\-–—:|·.,!?'"“”‘’()[\]{}<>~]/g,'');
 // "작품명 23화 - 사이트", "[작품명] 23화", "작품명 - 블랙툰": the work part, without the site name and brackets.
 function workName(info){let w=String(info?.work||'').trim();if(!w)w=String(info?.title||'').split(/\s[|\-–]\s/)[0];w=w.replace(/^\[(.+?)\]$/,'$1').replace(/\s*[\-–|]\s*$/,'').trim();return w.slice(0,80);}
 // 5.17.0: a webtoon and its source novel often share a title, so novels are kept apart.
 const cacheId=info=>norm(workName(info))+(info?.kind==='novel'?'#novel':'');
 async function cache(){const v=(await store('get',[CKEY]))?.[CKEY];return v&&typeof v==='object'?v:{};}
 async function cached(info){return (await cache())[cacheId(info)]||null;}
 async function putCache(info,patch){const all=await cache(),id=cacheId(info);if(!id)return;const prev=all[id]||{};const next={...prev,...patch,name:workName(info),kind:info?.kind||patch.kind||prev.kind||'',at:Date.now()};delete next.chat;all[id]=next;
  const keep=Object.entries(all).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,60);await store('set',{[CKEY]:Object.fromEntries(keep)});}
 async function recent(){return Object.values(await cache()).filter(v=>v.mode==='free'&&v.card?.found).sort((a,b)=>b.at-a.at).slice(0,12);}
 // The API key and AI settings of 5.11 to 5.14 are no longer used: remove them so no key stays on the device.
 (async()=>{try{const v=(await store('get',['clarityAI511']))?.clarityAI511;if(v)await store('remove',['clarityAI511']).catch(()=>store('set',{clarityAI511:null}));}catch{}})();
 // 5.18.0: comments of the page being read, left by the content script when 작품 정보 was opened (kept 30 minutes).
 async function pageComments(info){try{const v=(await store('get',['clarityPageComments518']))?.clarityPageComments518;if(!v||!(Date.now()-v.at<30*60e3)||!Array.isArray(v.items))return null;
  const a=norm(v.work),b=norm(workName(info));if(!a||!b||!(a===b||a.includes(b)||b.includes(a)))return null;return {items:v.items.slice(0,15),host:v.host||'',at:v.at};}catch{return null;}}
 return {workName,cached,putCache,recent,norm,pageComments};
})();
