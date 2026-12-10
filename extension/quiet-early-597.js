/* Clarity 5.9.7: runs at document_start, before the first paint. On a site where the quiet view was active, the page is kept
   dark (the quiet view's own background) until quiet-596.js has applied itself or decided not to, at most 3 s, so moving to
   the next chapter never shows the site's own layout for a moment. The flag lives in this site's localStorage. */
/* 5.21.0: on webtoon and novel sites, open the shadow roots the page creates (shadow-open-521.js), so novel text written into a
   closed shadow root can be found and read aloud. The patch must run before the page's own scripts: it is first put in as an
   inline script (runs at once); where the site's security policy refuses inline scripts, the extension file is loaded instead. */
(()=>{'use strict';try{
 if(window!==top||!/^https?:$/.test(location.protocol))return;
 const site=/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|marumaru|copytoon|toonsarang|funbe|wfwf|jmana|toki\d+(?=\.)|webtoon|webtoons|toontoki|toonily|mangadex|mangatoon|mangakakalot|manganato|mangafire|mangareader|novel|munpia|joara|novelpia)[a-z0-9-]*\./i.test(location.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics|novel|novels|book|books)(?:\/|$)/i.test(location.pathname);
 if(!site)return;
 const code="(()=>{try{const E=Element.prototype,o=E.attachShadow;if(!o||o.__clarity521)return;const p=function(i){const d=document.documentElement;if(d)d.setAttribute('data-clarity-shadow-n',String((+d.getAttribute('data-clarity-shadow-n')||0)+1));if(i&&i.mode==='closed')d.setAttribute('data-clarity-shadow-c',String((+d.getAttribute('data-clarity-shadow-c')||0)+1));return o.call(this,i&&typeof i==='object'?{...i,mode:'open'}:{mode:'open'});};p.__clarity521=true;Object.defineProperty(E,'attachShadow',{value:p,writable:true,configurable:true});document.documentElement.setAttribute('data-clarity-shadow','open');}catch(e){}})();";
 const inject=root=>{const s=document.createElement('script');s.textContent=code;root.append(s);s.remove();
  if(root.getAttribute('data-clarity-shadow')!=='open'){const api=globalThis.browser||globalThis.chrome;const f=document.createElement('script');f.src=api.runtime.getURL('shadow-open-521.js');f.async=false;root.append(f);f.onload=()=>f.remove();}};
 // At document_start the <html> element may not exist yet: inject the moment it appears, still before any page script.
 if(document.documentElement)inject(document.documentElement);else{const mo=new MutationObserver(()=>{if(document.documentElement){mo.disconnect();inject(document.documentElement);}});mo.observe(document,{childList:true});}
}catch{}})();
(()=>{'use strict';try{
 if(window!==top||!/^https?:$/.test(location.protocol))return;
 if(localStorage.getItem('clarity597.quiet')!=='1')return;
 const st=document.createElement('style');st.id='cq-early';st.textContent='html{background:#08080a!important}body{opacity:0!important}';
 const put=()=>{const r=document.head||document.documentElement;if(!r)return false;if(!st.isConnected)r.append(st);return true;};
 if(!put()){const mo=new MutationObserver(()=>{if(put())mo.disconnect();});mo.observe(document,{childList:true,subtree:true});setTimeout(()=>mo.disconnect(),1800);}
 // 5.24.0: 1.8 s at most (was 3 s), so a page that turns out not to be a chapter is never dark for long
 setTimeout(()=>st.remove(),1800);
}catch{}})();
/* 5.25.0: gambling and adult banners are hidden before the first paint. Two sources: what the ad guard hid on this site before
   (clarity525.ads in the site's storage: the banners' link servers and picture addresses), and, on webtoon sites, banners whose
   picture name or text names gambling (벳, 카지노, 토토, 슬롯, 바카라, casino, bet...) or whose link carries an affiliate code. */
(()=>{'use strict';try{
 if(!/^https?:$/.test(location.protocol))return;
 const webtoon=/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|marumaru|copytoon|toonsarang|funbe|wfwf|jmana|toki\d+(?=\.)|webtoon|webtoons|toontoki|toonily|mangatoon|mangakakalot|manganato|mangafire|mangareader|novel|munpia|joara|novelpia)[a-z0-9-]*\./i.test(location.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics|novel|novels)(?:\/|$)/i.test(location.pathname);
 let L={};try{L=JSON.parse(localStorage.getItem('clarity525.ads')||'{}')||{};}catch{}
 /* 5.26.0: lists from 5.25.0 (which could hold a non-banner picture) and lists not refreshed for 30 days are not used. */
 if(L.v!==2||!(Date.now()-(+L.t||0)<30*864e5))L={};
 const off=`a[href^="http"]:not([href*="//${String(location.host).replace(/["\\]/g,'\\$&')}"])`;
 const q=v=>String(v).replace(/["\\]/g,'\\$&');const sel=[];
 for(const h of (Array.isArray(L.h)?L.h:[]).slice(0,80))if(typeof h==='string'&&/^[\p{L}\p{N}.-]+(:\d+)?$/u.test(h))sel.push(`a[href*="//${q(h)}"]`);
 for(const x of (Array.isArray(L.s)?L.s:[]).slice(0,80))if(typeof x==='string'&&x.length<300)sel.push(`img[src="${q(x)}"]`);
 if(webtoon){for(const w of ['벳','카지노','토토','슬롯','바카라','홀덤','배팅','베팅'])sel.push(`${off} img[alt*="${w}"]`);
  for(const w of ['casino','/bet','bet-','betman','toto','baccarat','slot','holdem'])sel.push(`${off} img[src*="${w}" i]`);
  sel.push(`${off}[href*="agentCode=" i]`,`${off}[href*="?ref=" i][target=_blank] img[src*="banner" i]`);}
 if(!sel.length)return;
 const st=document.createElement('style');st.id='clarity525-ads';st.textContent=sel.join(',\n')+'{display:none!important}';
 const put=()=>{const r=document.head||document.documentElement;if(!r)return false;if(!st.isConnected)r.append(st);return true;};
 if(!put()){const mo=new MutationObserver(()=>{if(put())mo.disconnect();});mo.observe(document,{childList:true,subtree:true});}
}catch{}})();
