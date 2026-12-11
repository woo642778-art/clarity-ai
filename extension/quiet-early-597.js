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
 if(!sel.length&&!webtoon)return;
 const st=document.createElement('style');st.id='clarity525-ads';st.textContent=(sel.length?sel.join(',\n')+'{display:none!important}\n':'')+'[data-clarity-adgap]{display:none!important}';
 const put=()=>{const r=document.head||document.documentElement;if(!r)return false;if(!st.isConnected)r.append(st);return true;};
 if(!put()){const mo=new MutationObserver(()=>{if(put())mo.disconnect();});mo.observe(document,{childList:true,subtree:true});}
 /* 5.27.0: hiding a banner left its slot on screen: the site's box around it (dark background, fixed size, often a grid of them)
    stayed as empty dark blocks. A box whose whole content is hidden banners is folded away too: only boxes around a hidden banner,
    at most 6 levels up and 1.5 screens tall, holding no picture, video, frame, form field or text of their own outside the hidden
    banners. Looked at again when the page changes, so a box that gets real content later comes back. */
 const AD=(sel.length?sel.join(',')+',':'')+'[data-clarity-ad]';
 const MEDIA='img,video,iframe,canvas,svg,picture,embed,object,input,textarea,select,button';
 const empty=a=>{if(a.querySelectorAll('*').length>400)return false;
  for(const m of a.querySelectorAll(MEDIA))if(!m.closest(AD))return false;
  const tw=document.createTreeWalker(a,NodeFilter.SHOW_TEXT);for(let t=tw.nextNode();t;t=tw.nextNode()){const v=t.nodeValue.trim();if(!v||/^(광고|ad|ads|sponsored|스폰서|AD)$/i.test(v))continue;const pe=t.parentElement;if(pe&&(pe.closest(AD)||pe.closest('script,style,noscript,template')))continue;return false;}return true;};
 const run=()=>{try{if(!document.body)return;
   for(const g of document.querySelectorAll('[data-clarity-adgap]'))if(!g.querySelector(AD)||!empty(g))g.removeAttribute('data-clarity-adgap');
   for(const ad of document.querySelectorAll(AD)){let best=null;for(let a=ad.parentElement,k=0;a&&k<6&&a!==document.body&&a!==document.documentElement;a=a.parentElement,k++){
     if(a.hasAttribute('data-clarity-adgap')){best=null;break;}/* never a box meant for the chapter itself, even while it is still empty */if(/viewer|view-padding|encoder|chapter|toon-img|content|article|episode|novel|comic|reader/i.test(a.id+' '+(typeof a.className==='string'?a.className:''))||a.offsetHeight>innerHeight*1.5||!empty(a))break;best=a;}
    if(best)best.setAttribute('data-clarity-adgap','');}}catch{}};
 let t=0;const soon=()=>{if(t)return;t=setTimeout(()=>{t=0;run();},250);};
 const start=()=>{run();const mo=new MutationObserver(soon);
  mo.observe(document.body||document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-clarity-ad','style','class','src','href']});
  addEventListener('load',soon);/* stop watching after 2 minutes; the chapter's layout is settled by then */setTimeout(()=>mo.disconnect(),120000);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}catch{}})();
