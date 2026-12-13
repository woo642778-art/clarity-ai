/* Clarity 5.9.6: quiet view. On reader sites (and sites Clarity judged harmful) it removes the site's branding, menus, ads and
   badges. A chapter shows only its pictures, with glass controls on a tap: previous and next chapter (the site's own buttons
   are pressed, so they really work), auto-scroll, brightness and progress. The site's home page is replaced by a quiet library:
   continue reading, bookmarks and the site's own search. The tab keeps the site's own title and icon. Off by default (panel switch). */
(()=>{'use strict';
 if(window!==top||!/^https?:$/.test(location.protocol)||globalThis.__clarityQuiet596)return;globalThis.__clarityQuiet596=true;
 const R=globalThis.ClarityReader41,api=globalThis.browser||globalThis.chrome;if(!R||!api?.storage?.local)return;
 const store=(m,a)=>new Promise(res=>{try{const s=api.storage.local,r=globalThis.browser?s[m](a):s[m](a,v=>{void api.runtime?.lastError;res(v);});if(r?.then)r.then(res,()=>res(null));}catch{res(null);}});
 let on=false,mode='',host=null,root=null,style=null,dim=null,titleTimer=0,auto=0,autoLast=0,hideT=0,speed=40,bright=0,observer=null;
 const NAV={next:/(?:다음\s*(?:화|회|편|장)|다음화|next\s*(?:chapter|episode|ep)?|›|»|▶)/i,prev:/(?:이전\s*(?:화|회|편|장)|이전화|prev(?:ious)?\s*(?:chapter|episode|ep)?|‹|«|◀)/i,list:/(?:목록|회차\s*목록|전체\s*회차|list|episodes?)/i};

 /* 5.27.0: on newtoki (any of its numbered addresses) the quiet view is on by itself, without the 조용한 화면 switch;
    the panel's 뉴토끼는 항상 조용한 화면 switch (on by default) turns that off */
 /* 5.33.0: newtoki is no longer in the quiet view by itself (it was since 5.27.0); 5.33.1: like any other site it is when the 조용한 화면
    switch is on, and there only chapters are drawn quietly: its home, category and work pages stay the site's own (no 내 서재) */
 const NT=/(?:^|\.)newtoki\d*\./i.test(location.hostname);
 const qOn=st=>!!st&&st.enabled!==false&&st.quiet596===true;
 async function wanted(){const v=(await store('get',['settings','clarityRisky570']))||{};if(!qOn(v.settings||{}))return false;
  const G=globalThis.ClarityGuard;const site=G?.webtoon?.(new URL(location.href))||R.reader(location.href)||!!v.clarityRisky570?.[location.hostname];return !!site;}
 function comicImages(){return [...document.images].filter(i=>{if(i.closest('[data-cq-host],[data-clarity-layer]'))return false;const r=i.getBoundingClientRect(),w=i.naturalWidth||r.width,h=i.naturalHeight||r.height;/* 5.24.0: a banner drawn 390x90 from a tall file is not a comic picture: the drawn shape counts too */return r.width>=innerWidth*.55&&w>0&&h/w>=.9&&!(r.height>0&&r.height/r.width<.9);});}
 /* 5.18.0: sites such as toki load the chapter's pictures only as the reader scrolls. Until then the pictures below are empty
    <img> elements whose real address sits in a data- attribute (or a loading gif). They count as chapter pictures when they sit
    next to a loaded comic picture, so the chapter is recognised before it has loaded, and the kept container covers all of them. */
 const looksImg=v=>/^(?:https?:)?\/\/|^\//.test(v)&&(/\.(?:jpe?g|png|webp|gif|avif|bmp|woff2?)(?:[?#]|$)/i.test(v)||/\/(?:data|img|image|images|upload|uploads|file|files|comic|webtoon)\//i.test(v));
 function lazyImg(i){if(i.closest('[data-cq-host],[data-clarity-layer]'))return false;for(const at of i.attributes)if(/^data-/.test(at.name)&&!/^data-(?:cq|clarity)/.test(at.name)&&looksImg(at.value))return true;
  const src=i.getAttribute('src')||'';const r=i.getBoundingClientRect();return (!src||/loading|blank|spacer|lazy|placeholder|^data:image/i.test(src))&&(r.width===0||r.width>=innerWidth*.55);}
 // The chapter's pictures: the loaded comic pictures and the not-yet-loaded ones within a few levels of the first of them.
 function chapterImages(){const loaded=comicImages();if(!loaded.length)return {loaded,all:loaded};const first=loaded[0];let scope=first.parentElement;for(let i=0;i<3&&scope?.parentElement&&scope.parentElement!==document.body;i++)scope=scope.parentElement;
  const lazy=[...(scope||document).querySelectorAll('img')].filter(i=>!loaded.includes(i)&&lazyImg(i));return {loaded,all:[...loaded,...lazy].sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1)};}
 /* 5.19.0: novel chapters (toki's novel pages, booktoki): no pictures, one block holding the text. Each paragraph's text counts
    for its parent (a <p> list), and text written straight into a block with <br> counts for that block; the block with the most
    text is the chapter when it holds at least 1,500 characters. Comment areas, menus and forms are left out. */
 const SKIP='[data-cq-host],header,nav,footer,aside,form,[id*="comment" i],[class*="comment" i],[class*="cmt" i],[class*="reply" i],[id*="bo_vc" i]';
 function novelBox(){if(R.landing(location.href)||!document.body)return null;const tot=new Map();let all=0;
  // 5.19.1: toki writes each line of a novel in its own block, so lines are not counted per paragraph any more: every piece of
  // text (spaces removed, links, buttons and comment areas left out) counts for all the blocks around it, and the deepest block
  // holding at least 60 % of the page's text (and 1,200 characters) is the chapter.
  // Text inside open shadow roots counts for the shadow host and the blocks around it.
  const walk=(root,host)=>{const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
   for(let n=w.nextNode();n;n=w.nextNode()){if(n.nodeType===1){if(n.shadowRoot&&!n.hasAttribute('data-cq-host'))walk(n.shadowRoot,n);continue;}
    const len=n.textContent.replace(/\s+/g,'').length;if(len<2)continue;const el=n.parentElement||host;if(!el||(el.closest&&el.closest(SKIP+',a,script,style,noscript,button,select,option,label,textarea')))continue;
    all+=len;for(let e=n.parentElement?n.parentElement:host;e&&e!==document.body;e=e.parentElement||(e.getRootNode&&e.getRootNode().host)||null)tot.set(e,(tot.get(e)||0)+len);}};
  walk(document.body,null);
  let best=null,bd=-1;if(all>=1200)
  for(const [e,v] of tot){if(v<Math.max(1200,all*.6))continue;let d=0;for(let x=e;x;x=x.parentElement)d++;if(d>bd){bd=d;best=e;}}
  /* 5.28.0: a work's episode list (number, date and views on each row) is text too, but full of episode links: not a chapter */
  if(best&&[...best.querySelectorAll('a[href]')].filter(a=>EPRE.test(a.textContent||'')).length>=8)best=null;
  if(best){const r=best.getBoundingClientRect();if(r.height>innerHeight*.8)return {box:best,chars:tot.get(best),all};}
  // 5.19.2: novel text that is drawn without text the page can read (a closed shadow DOM, generated content): on a novel page, the
  // deepest tall block between the title and the comment area that holds no readable text and no pictures.
  return R.workInfo511?.().kind==='novel'?opaqueBox(tot):null;}
 function opaqueBox(tot){const cm=document.querySelector('#comments-anchor,#bo_vc,#viewcomment,#comments,[id*="comment" i]');let best=null,bd=-1;
  for(const e of document.querySelectorAll('body *')){if(e.closest(SKIP)||/^(?:IMG|CANVAS|VIDEO|IFRAME|SVG|PICTURE|SCRIPT|STYLE|NOSCRIPT)$/i.test(e.tagName))continue;
   const r=e.getBoundingClientRect();if(r.height<innerHeight*1.5||r.width<innerWidth*.55)continue;if((tot.get(e)||0)>400)continue;if(e.querySelector('img,canvas,video,iframe,a'))continue;
   if(cm&&!(e.compareDocumentPosition(cm)&Node.DOCUMENT_POSITION_FOLLOWING))continue;let d=0;for(let x=e;x;x=x.parentElement)d++;if(d>bd){bd=d;best=e;}}
  return best?{box:best,chars:0,all:0,opaque:true}:null;}
 function isChapter(){if(novelBox())return true;if(R.landing(location.href))return false;const {loaded,all}=chapterImages();const total=loaded.reduce((s,i)=>s+i.getBoundingClientRect().height,0);
  return (loaded.length>=3&&total>innerHeight*2.2)||(loaded.length>=1&&all.length>=4&&total>innerHeight*.6);}
 function lca(list){let path=[];for(let n=list[0];n;n=n.parentElement)path.push(n);for(const el of list.slice(1)){path=path.filter(p=>p.contains(el));}return path[0]||document.body;}
 /* 5.30.0: newtoki's 다음화 is an arrow icon with no text (<a id="goNextBtn" alt="다음화"><i data-original-title="다음화">), and its
    pages also carry slider arrows (owl-next, swiper-button-next) and comment pages: a button's own words (text, alt, title, aria-label,
    its icon's title) count most, an id or class that says next/prev less, and arrows in sliders, carousels, page lists or comments not
    at all. A link to another page of the site counts more than a button. */
 const NAVX='[class*="owl" i],[class*="swiper" i],[class*="slick" i],[class*="carousel" i],[class*="slide" i],[class*="pag" i],[id*="pag" i],[id*="comment" i],[class*="comment" i],[id*="bo_vc" i],[data-clarity-ad],[data-clarity-adgap]';
 function navEl(kind){const re=NAV[kind],els=[...document.querySelectorAll('a[href],button,[role=button],[onclick],a[rel]')].filter(e=>!e.closest('[data-cq-host]'));
  const rel=els.find(e=>(e.getAttribute('rel')||'').toLowerCase()===kind&&e.tagName==='A');if(rel)return rel;
  const words=e=>[(e.textContent||'').trim().slice(0,30),e.getAttribute('aria-label'),e.getAttribute('title'),e.getAttribute('alt'),...[...e.querySelectorAll('[title],[data-original-title],[aria-label],img[alt]')].slice(0,3).map(x=>x.getAttribute('title')||x.getAttribute('data-original-title')||x.getAttribute('aria-label')||x.getAttribute('alt'))].filter(Boolean).join(' ');
  const ID={next:/(?:^|[-_\s])(?:go)?next(?:[-_]?(?:btn|button|ep|episode|chapter|chap|toon|link))?(?:$|[-_\s])|gonext|nextbtn|btn[-_]?next/i,prev:/(?:^|[-_\s])(?:go)?prev(?:ious)?(?:[-_]?(?:btn|button|ep|episode|chapter|chap|toon|link))?(?:$|[-_\s])|goprev|prevbtn|btn[-_]?prev/i,list:/(?:^|[-_\s])(?:go)?list(?:[-_]?(?:btn|button))?(?:$|[-_\s])/i};
  const score=e=>{const w=words(e),idc=[e.id,typeof e.className==='string'?e.className:''].filter(Boolean).join(' ');let s=0;
   if(re.test(w))s=6;else if(ID[kind].test(idc))s=/^(?:go)?(?:next|prev|list)/i.test(e.id||'')?6:2;else if(re.test(idc))s=1;else return -1;
   if(kind!=='list'&&/(?:목록|list)/i.test(w))return -1;if(e.closest(NAVX))return -1;
   const h=e.getAttribute('href')||'';if(/^#/.test(h)||/^javascript:/i.test(h)||(!h&&e.tagName==='A')){if(!e.getAttribute('onclick')&&e.tagName==='A')return 0;if(/^#./.test(h))return -1;return s-1;}
   if(h){let u;try{u=new URL(h,location.href);}catch{return -1;}if(R.page(u.href)===R.page(location.href))return -1;s+=u.origin===location.origin?2:-3;}
   return s+((e.textContent||'').trim().length<=12?1:0);};
  let best=null,bs=0;for(const e of els){const s=score(e);if(s>bs){bs=s;best=e;}}if(best)return best;
  /* 5.30.0: no button: the site's episode menu (<select> of episodes with this one chosen) gives the next one */
  return kind==='list'?null:episodeSelect(kind);}
 function episodeSelect(kind){for(const sel of document.querySelectorAll('select')){if(sel.closest('[data-cq-host]'))continue;const o=[...sel.options];if(o.length<3||o.filter(x=>EPRE.test(x.textContent||'')||/\d+\s*(?:화|회)/.test(x.textContent||'')).length<o.length*.6)continue;
   const i=sel.selectedIndex;if(i<0)continue;const num=x=>{const m=/(\d+(?:\.\d+)?)\s*(?:화|회)/.exec(x.textContent||'')||/(\d+)/.exec(x.textContent||'');return m?+m[1]:NaN;};const desc=num(o[0])>num(o[o.length-1]);
   const j=(kind==='next')===desc?i-1:i+1;const t=o[j];if(!t)return null;let href='';try{if(/^(?:https?:|\/)/.test(t.value))href=new URL(t.value,location.href).href;}catch{}
   const a=document.createElement('a');a.textContent=clean2(t.textContent);if(href)a.href=href;else a.onclick=()=>{sel.value=t.value;sel.dispatchEvent(new Event('change',{bubbles:true}));};return a;}return null;}
 const clean2=s=>String(s||'').replace(/\s+/g,' ').trim();
 function press(kind){const el=navEl(kind);if(!el){toast(kind==='next'?'다음화가 없습니다':kind==='prev'?'이전화가 없습니다':'목록을 찾지 못했습니다');return;}stopAuto();/* 5.32.2: like the automatic next chapter, a link with a real address is opened by its address: a script's click on the site's hidden button (the quiet view hides the site's own bar) did nothing on some sites. 5.30.0: the episode menu's choice is not in the page */const h=el.getAttribute?.('href')||'';log596('누름 '+(kind==='next'?'다음화':kind==='prev'?'이전화':'목록')+' → '+(()=>{try{const u=new URL(el.href||h,location.href);return u.host===location.host?(u.pathname+u.search).slice(0,60):'다른 사이트';}catch{return el.tagName.toLowerCase()+(el.id?'#'+el.id:'');}})());if((el.tagName==='A'||!el.isConnected)&&el.href&&!/^(?:#|javascript:)/i.test(h||el.href)){try{sessionStorage.setItem('clarity525.next',String(Date.now()));}catch{}location.assign(new URL(el.href,location.href).href);}else el.click();}

 /* 5.30.0: 유리 투명도 (settings.glass530): one CSS variable on the page's root that every Clarity layer reads */
 (()=>{const put=v=>{const n=Number.isFinite(+v)?Math.max(0,Math.min(100,+v)):72;try{document.documentElement.style.setProperty('--clarity-clear',String(n/100));}catch{}};
  store('get',['settings']).then(v=>put(v?.settings?.glass530)).catch(()=>{});api.storage.onChanged?.addListener((c,a)=>{if(a==='local'&&c.settings)put(c.settings.newValue?.glass530);});
  globalThis.ClarityGlass530={fill:'background:linear-gradient(180deg,rgb(255 255 255/calc(.16 - .08*var(--clarity-clear,.72))),rgb(255 255 255/calc(.06 - .04*var(--clarity-clear,.72)))),rgb(16 16 22/calc(.66 - .4*var(--clarity-clear,.72)));border:1px solid rgb(255 255 255/calc(.1 + .08*var(--clarity-clear,.72)));box-shadow:inset 0 1px 0 rgb(255 255 255/calc(.2 + .2*var(--clarity-clear,.72))),0 12px 40px rgba(0,0,0,.38);-webkit-backdrop-filter:blur(calc(30px - 12px*var(--clarity-clear,.72))) saturate(190%);backdrop-filter:blur(calc(30px - 12px*var(--clarity-clear,.72))) saturate(190%)'};})();
 /* ---------------- shared visual language ---------------- */
 const CSS=`:host{all:initial}*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
 .ui{position:fixed;inset:0;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Apple SD Gothic Neo",system-ui,sans-serif;color:#f2f2f2;-webkit-font-smoothing:antialiased}
 /* 5.30.0: Liquid Glass in the manner of iOS 27: see-through (설정 > 유리 투명도 sets --clarity-clear), a bright upper rim, soft depth */
 .glass{--c:var(--clarity-clear,.72);background:linear-gradient(180deg,rgb(255 255 255/calc(.16 - .08*var(--c))),rgb(255 255 255/calc(.06 - .04*var(--c)))),rgb(16 16 22/calc(.62 - .4*var(--c)));border:1px solid rgb(255 255 255/calc(.1 + .08*var(--c)));box-shadow:inset 0 1px 0 rgb(255 255 255/calc(.2 + .2*var(--c))),inset 0 -1px 0 rgb(255 255 255/.05),0 12px 40px rgba(0,0,0,.38);-webkit-backdrop-filter:blur(calc(30px - 12px*var(--c))) saturate(190%);backdrop-filter:blur(calc(30px - 12px*var(--c))) saturate(190%)}
 .chip{display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;font-size:13px;font-weight:600;letter-spacing:-.01em;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.35);transition:transform .2s cubic-bezier(.3,1.5,.5,1)}.chip:active{transform:scale(.94)}
 .pill{display:flex;align-items:center;gap:14px;height:56px;padding:0 20px;border-radius:999px;font-size:14px;font-weight:500;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.35)}
 .pill .k{min-width:62px;font-weight:400}.pill .v{min-width:44px;text-align:right;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.9)}
 .track{position:relative;flex:1;height:30px;display:flex;align-items:center;justify-content:space-between;touch-action:none;cursor:pointer}
 .track i{width:3px;height:3px;border-radius:50%;background:rgba(255,255,255,.26)}
 .track b{position:absolute;top:6px;width:2px;height:18px;border-radius:1px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.55);transform:translateX(-1px)}
 .round{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:0;background:rgb(255 255 255/.08);box-shadow:inset 0 1px 0 rgb(255 255 255/.2);color:#fff;cursor:pointer;transition:transform .22s cubic-bezier(.3,1.5,.5,1),background .2s}.round:active{transform:scale(.9);background:rgb(255 255 255/.2)}
 .round:disabled{opacity:.35}.round svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
 .main{width:72px;height:72px;background:linear-gradient(180deg,rgb(255 255 255/.96),rgb(235 235 240/.9));color:#111;border:0;box-shadow:inset 0 1px 0 #fff,0 8px 26px rgba(0,0,0,.4)}.main svg{width:24px;height:24px;stroke-width:1.8}
 .dock{display:flex;align-items:center;gap:16px;padding:7px 9px;border-radius:999px}
 button{font:inherit}
 .fade{transition:opacity .35s ease,transform .35s ease}.hide{opacity:0;transform:translateY(8px);pointer-events:none!important}
 .toast{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);padding:11px 18px;border-radius:999px;font-size:14px;font-weight:600;pointer-events:none;transition:opacity .3s}
 .track b{width:30px!important;height:22px!important;top:4px!important;border-radius:999px!important;background:#fff!important;box-shadow:0 2px 8px rgba(0,0,0,.3),inset 0 1px 0 #fff!important;transform:translateX(-15px)!important}
 .track i{width:4px;height:4px;background:rgb(255 255 255/.35)}`;
 const ICON={prev:'<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',next:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',play:'<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg>',list:'<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9"/></svg>'};
 function mount(){host=document.createElement('div');host.setAttribute('data-cq-host','');host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483640!important;pointer-events:none!important;';root=host.attachShadow({mode:'closed'});const st=document.createElement('style');st.textContent=CSS;root.append(st);document.documentElement.append(host);
  for(const t of ['click','touchstart','touchend','mousedown','mouseup','pointerdown','pointerup'])host.addEventListener(t,e=>{e.stopPropagation();},{passive:true});}
 function toast(t){if(!root)return;let el=root.querySelector('.toast');if(!el){el=document.createElement('div');el.className='toast glass';root.append(el);}el.textContent=t;el.style.opacity='1';clearTimeout(toast.t);toast.t=setTimeout(()=>el.style.opacity='0',1800);}
 function dots(n){return Array.from({length:n},()=>'<i></i>').join('');}
 function slider(el,value,set){const tr=el.querySelector('.track'),b=tr.querySelector('b');const put=v=>{b.style.left=v+'%';};put(value);
  const at=e=>{const r=tr.getBoundingClientRect(),x=(e.touches?e.touches[0].clientX:e.clientX);return Math.max(0,Math.min(100,Math.round((x-r.left)/r.width*100)));};
  const move=e=>{const v=at(e);put(v);set(v);if(e.cancelable)e.preventDefault();};tr.addEventListener('pointerdown',e=>{tr.setPointerCapture?.(e.pointerId);move(e);});tr.addEventListener('pointermove',e=>{if(e.buttons||e.pressure)move(e);});}
 /* 5.9.9: the tab keeps the site's own title and icon (the address bar shows the site anyway, and the browser's bar cannot be changed by an extension) */
 function neutralTab(){}

 /* ---------------- chapter ---------------- */
 /* 5.27.0: the site's rating and comment blocks that follow the chapter are kept, under the last picture, so the quiet view can be
    read to the end and the comments are still there. Found before anything is hidden; menus, headers, footers and fixed bars are not. */
 function markX527(e){for(let n=e.parentElement;n&&n!==document.documentElement;n=n.parentElement)n.setAttribute('data-cq-path','');e.setAttribute('data-cq-extra',e.__cq527||'');}
 function extras527(box,late){const out=[];const after=e=>!!(box.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)&&!box.contains(e)&&!e.contains(box);
  const bad=e=>!!e.closest('header,nav,footer,[data-cq-host],[data-clarity-layer],[role=navigation]')||['fixed','sticky'].includes(getComputedStyle(e).position);
  try{const ROOT='#bo_vc,#viewcomment,#comment,#comments,#cmt,#reply,[id*="comment" i],[class*="comment" i],[id*="cmt" i],[class*="cmt" i],[class*="reply-list" i],[class*="reply_list" i]';
   const cs=[...document.querySelectorAll(ROOT)].filter(e=>after(e)&&!bad(e)&&!/^(?:FORM|TEXTAREA|INPUT|BUTTON|A|SPAN|I|B|EM|STRONG|SMALL|SVG|IMG)$/.test(e.tagName)&&(late||e.getBoundingClientRect().height>0));
   for(const e of cs.filter(e=>!cs.some(o=>o!==e&&o.contains(e)))){if((e.textContent||'').replace(/\s+/g,'').length>=4||e.querySelector('textarea')){e.__cq527='c';out.push(e);}if(out.length>=2)break;}
   const RATE=/^(?:추천|비추천|좋아요|싫어요|공감|평점|별점|평가(?:하기)?|[★☆]+)(?:\s*[\d.,]+\s*(?:점|명)?)?$/;
   for(const el of document.querySelectorAll('button,a,span,div,li,label,strong,em')){if(el.children.length>3)continue;const t=(el.textContent||'').replace(/\s+/g,' ').trim();if(!t||t.length>16||!RATE.test(t))continue;if(!after(el)||bad(el)||out.some(o=>o.contains(el)))continue;
    let blk=el.closest('div,section,ul,form,table');if(late){/* laid out hidden: the smallest box around it with a few elements */while(blk&&blk.parentElement&&blk.parentElement!==document.body&&blk.querySelectorAll('*').length<2)blk=blk.parentElement.closest('div,section,ul,form,table');if(blk&&blk.querySelectorAll('*').length>60)continue;}
    else while(blk&&blk.parentElement&&blk.parentElement!==document.body&&blk.getBoundingClientRect().width<innerWidth*.5)blk=blk.parentElement.closest('div,section,ul,form,table');
    if(!blk||blk===document.body||blk.contains(box)||!after(blk)||bad(blk)||(!late&&(blk.getBoundingClientRect().height>420||blk.getBoundingClientRect().height<8)))continue;if(!out.some(o=>o.contains(blk)||blk.contains(o))){blk.__cq527='r';out.push(blk);}if(out.length>=4)break;}}catch{}
  return out.sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);}
 function chapter(){mode='chapter';const imgs=chapterImages().all;chapFirst596=imgs.length?{el:imgs[0],src:imgs[0].getAttribute('src')||''}:null;const nv=imgs.length?null:novelBox();const box=nv?nv.box:lca(imgs),isolate=box!==document.body&&box!==document.documentElement;const extras=isolate?extras527(box):[];if(isolate)document.documentElement.classList.add('clarity-quiet');if(nv)document.documentElement.classList.add('clarity-quiet-text');if(nv?.opaque)document.documentElement.classList.add('clarity-quiet-opaque');
  if(isolate){for(let n=box.parentElement;n&&n!==document.documentElement;n=n.parentElement)n.setAttribute('data-cq-path','');box.setAttribute('data-cq-root','');for(const e of extras)markX527(e);/* 5.32.4: the site's own boxes around each picture (a white page with side padding on newtoki-like sites) no longer show inside the quiet view */if(!nv)for(const im of imgs)for(let n=im.parentElement;n&&n!==box&&box.contains(n);n=n.parentElement)n.setAttribute('data-cq-in','');}
  style=document.createElement('style');style.setAttribute('data-cq-style','');style.textContent=`html.clarity-quiet,html.clarity-quiet body{background:#08080a!important;margin:0!important;padding:0!important}
  html.clarity-quiet [data-cq-path]>:not([data-cq-path]):not([data-cq-root]):not([data-cq-extra]):not([data-clarity-layer]):not([data-cq-host]):not([id^="clarity"]):not(script):not(style){display:none!important}
  html.clarity-quiet body>:not([data-cq-path]):not([data-cq-root]):not([data-cq-extra]):not([data-clarity-layer]):not([data-cq-host]):not([id^="clarity"]):not(script):not(style){display:none!important}
  html.clarity-quiet [data-cq-path]{margin:0!important;padding:0!important;border:0!important;background:#08080a!important;max-width:none!important;width:auto!important;box-shadow:none!important;position:static!important;transform:none!important}
  html.clarity-quiet [data-cq-root]{margin:0 auto!important;padding:0!important;max-width:100%!important;background:#08080a!important;border:0!important}
  html.clarity-quiet [data-cq-root] img{max-width:100%!important;height:auto!important}
  html.clarity-quiet [data-cq-in]{background:transparent!important;padding:0!important;margin:0!important;border:0!important;max-width:none!important;width:auto!important;box-shadow:none!important;transform:none!important}
  html.clarity-quiet [data-cq-extra]{display:block!important;margin:22px 10px!important;padding:12px!important;border:0!important;border-radius:16px!important;background:#e0e0e5!important;filter:invert(1) hue-rotate(180deg)!important;max-width:720px!important;box-sizing:border-box!important;position:static!important;overflow:hidden!important;transform:none!important}
  html.clarity-quiet [data-cq-extra="r"]{margin-top:28px!important}
  html.clarity-quiet [data-cq-extra] img,html.clarity-quiet [data-cq-extra] video,html.clarity-quiet [data-cq-extra] iframe,html.clarity-quiet [data-cq-extra] canvas,html.clarity-quiet [data-cq-extra] picture{filter:invert(1) hue-rotate(180deg)!important}
  html.clarity-quiet-text [data-cq-root]{max-width:680px!important;padding:calc(28px + env(safe-area-inset-top)) 22px calc(160px + env(safe-area-inset-bottom))!important;color:#e6e6ea!important;font:400 18px/1.9 -apple-system,"Apple SD Gothic Neo",system-ui,sans-serif!important;word-break:keep-all!important;letter-spacing:-.005em!important}
  html.clarity-quiet-text [data-cq-root] *{color:inherit!important;background:transparent!important;font-family:inherit!important;font-size:inherit!important;line-height:inherit!important;border-color:rgba(255,255,255,.08)!important}
  html.clarity-quiet-text [data-cq-root] p{margin:0 0 1.05em!important}
  html.clarity-quiet-opaque [data-cq-root]{background:#f3efe6!important;color:#26241f!important;border-radius:0!important}
  html.clarity-quiet-opaque [data-cq-root] *{color:#26241f!important}`;document.head.append(style);
  mount();neutralTab();
  const work=(globalThis.__cqTitle596||document.title||'').replace(/\s+/g,' '),parts=R.split595?R.split595(work):{work,episode:''};if(!parts.episode&&R.workInfo511){try{parts.episode=R.workInfo511().episode||'';}catch{}}/* 5.19.0: novel pages often name the episode only in a heading */
  const ui=document.createElement('div');ui.className='ui';ui.innerHTML=`
   <div class="dim" style="position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .3s"></div>
   <div class="scrim fade hide" style="position:fixed;left:0;right:0;bottom:0;height:78vh;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.62) 30%,rgba(0,0,0,.86));pointer-events:none"></div>
   <div class="rail fade hide" style="position:fixed;right:18px;top:18vh;bottom:18vh;width:24px;display:flex;flex-direction:column;align-items:center;white-space:nowrap;justify-content:space-between;font-size:11px;color:rgba(255,255,255,.85);font-variant-numeric:tabular-nums;text-shadow:0 1px 4px rgba(0,0,0,.8)">
    <span class="pct">0%</span><div style="position:relative;flex:1;width:1px;margin:10px 0;background:rgba(255,255,255,.18)"><div class="fill" style="position:absolute;left:-1px;top:0;width:3px;height:0;border-radius:2px;background:#fff;box-shadow:0 0 12px rgba(255,255,255,.6)"></div></div><span class="ep"></span></div>
   <div class="panel fade hide" style="position:fixed;left:22px;right:56px;bottom:calc(150px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px;pointer-events:auto">
    <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="chip glass list" type="button" style="border:0;cursor:pointer">${ICON.list.replace('<svg','<svg style="width:14px;height:14px;margin-right:6px;stroke:currentColor;fill:none;stroke-width:1.6"')}목록</button><button class="chip glass info" type="button" style="border:0;cursor:pointer">작품 정보</button><button class="chip glass tts" type="button" style="border:0;cursor:pointer">듣기</button><button class="chip glass cmt" type="button" style="border:0;cursor:pointer">댓글·평점</button></div>
    <div class="title" style="font-size:30px;font-weight:300;letter-spacing:-.01em;line-height:1.15;margin-top:4px;word-break:keep-all;text-shadow:0 2px 14px rgba(0,0,0,.6)"></div>
    <div class="sub" style="font-size:12px;color:rgba(255,255,255,.55);margin:-4px 0 6px;letter-spacing:.04em"></div>
    <div class="pill glass sp"><span class="k">자동 스크롤</span><div class="track">${dots(9)}<b></b></div><span class="v">40</span></div>
    <div class="pill glass br"><span class="k" style="border-left:1px solid rgba(255,255,255,.5);padding-left:8px;min-width:54px">밝기</span><div class="track">${dots(9)}<b></b></div><span class="v">밝게</span></div>
   </div>
   <div class="dockwrap fade hide" style="position:fixed;left:0;right:0;bottom:calc(36px + env(safe-area-inset-bottom));display:flex;justify-content:center;pointer-events:auto">
    <div class="dock glass"><button class="round prev" type="button" aria-label="이전화">${ICON.prev}</button><button class="round main play" type="button" aria-label="자동 스크롤">${ICON.play}</button><button class="round next" type="button" aria-label="다음화">${ICON.next}</button></div></div>`;
  root.append(ui);dim=ui.querySelector('.dim');ui.querySelector('.title').textContent=parts.work||'읽는 중';ui.querySelector('.sub').textContent=(parts.episode||'')+'';ui.querySelector('.ep').textContent=parts.episode||'';
  const panel=ui.querySelector('.panel'),dock=ui.querySelector('.dockwrap'),scrim=ui.querySelector('.scrim'),rail0=ui.querySelector('.rail'),show=v=>{scrim.classList.toggle('hide',!v);/* 5.9.7: the progress rail shows only with the controls, never over the pictures while reading */rail0.classList.toggle('hide',!v);if(v){ui.querySelector('.prev').disabled=!navEl('prev');ui.querySelector('.next').disabled=!navEl('next');}panel.classList.toggle('hide',!v);dock.classList.toggle('hide',!v);clearTimeout(hideT);if(v)hideT=setTimeout(()=>{if(!auto)show(false);},4500);};
  ui.querySelector('.prev').disabled=!navEl('prev');ui.querySelector('.next').disabled=!navEl('next');
  ui.querySelector('.prev').onclick=()=>press('prev');ui.querySelector('.next').onclick=()=>press('next');ui.querySelector('.list').onclick=()=>press('list');/* 5.27.0: the chip's own display rule overrode the hidden attribute, so 듣기 showed on webtoons */ui.querySelector('.tts').style.display=nv?'':'none';{const c=ui.querySelector('.cmt');c.style.display=extras.length?'':'none';c.onclick=()=>{stopAuto();show(false);const t=extras.find(e=>e.getAttribute('data-cq-extra')==='c')||extras[0];if(!t)return;const y=Math.max(0,Math.min(t.getBoundingClientRect().top+scrollY-24,document.documentElement.scrollHeight-innerHeight));/* going to the comments is not 'read to the end': no next-chapter countdown there */globalThis.__clarityAutoNextHold527?.(y);scrollTo({top:y,behavior:'smooth'});};}globalThis.__cqControls527=v=>{if(on&&mode==='chapter')show(!!v);};/* 5.27.0: many sites load the comment list and the rating box after the pictures (on scrolling, or a moment later): look again for a minute */if(isolate){let k=0,cnt=document.getElementsByTagName('*').length;const iv=setInterval(()=>{if(!on||mode!=='chapter'||++k>40){clearInterval(iv);return;}const c2=document.getElementsByTagName('*').length;if(document.hidden||c2===cnt)return;cnt=c2;
   /* everything outside the chapter is hidden by now, so these are found by the page's structure, not by their size on screen */
   for(const e of extras527(box,true))if(!e.hasAttribute('data-cq-extra')&&!extras.some(x=>x.contains(e)||e.contains(x))){markX527(e);extras.push(e);}
   ui.querySelector('.cmt').style.display=extras.length?'':'none';},1500);}ui.querySelector('.tts').onclick=()=>{stopAuto();show(false);globalThis.ClarityTTS521?.open(true);};/* 5.21.0: read aloud */
  ui.querySelector('.info').onclick=async()=>{stopAuto();/* 5.11.0 */const w=R.workInfo511?R.workInfo511():{title:work,...parts};await R.shareComments518?.(w.work||w.title);const a=globalThis.browser||globalThis.chrome;try{const r=a.runtime.sendMessage({type:'clarity511-open-work',work:w});if(r&&r.catch)r.catch(()=>toast('작품 정보를 열지 못했습니다'));}catch{toast('작품 정보를 열지 못했습니다');}};
  const play=ui.querySelector('.play');play.onclick=()=>{if(auto)stopAuto();else startAuto();play.innerHTML=auto?ICON.pause:ICON.play;show(true);};
  slider(ui.querySelector('.sp'),speed,v=>{speed=Math.max(1,v);ui.querySelector('.sp .v').textContent=speed;save();show(true);});
  const brLabel=v=>v<20?'밝게':v<55?'보통':v<85?'어둡게':'야간';slider(ui.querySelector('.br'),bright,v=>{bright=v;dim.style.opacity=String(v/100*.6);ui.querySelector('.br .v').textContent=brLabel(v);save();show(true);});
  ui.querySelector('.sp .v').textContent=speed;ui.querySelector('.br .v').textContent=brLabel(bright);dim.style.opacity=String(bright/100*.6);
  // A tap on the pictures (not a drag, not a link) shows the controls.
  let sx=0,sy=0,st=0;document.addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX;sy=t.clientY;st=performance.now();if(auto)stopAuto(true);},{passive:true,capture:true});
  document.addEventListener('click',e=>{if(!on||e.target.closest?.('[data-cq-host],[data-cq-extra]'))return;if(e.target.closest?.('a[href],button,input,select,textarea'))return;show(panel.classList.contains('hide'));},true);
  const rail=ui.querySelector('.rail'),fill=ui.querySelector('.fill'),pct=ui.querySelector('.pct');const upd=()=>{/* 5.27.0: progress of the chapter itself (comments below do not count) */const m=Math.max(1,Math.min(document.documentElement.scrollHeight,box.getBoundingClientRect().bottom+scrollY)-innerHeight),p=Math.max(0,Math.min(1,scrollY/m));fill.style.height=(p*100)+'%';pct.textContent=Math.round(p*100)+'%';};
  addEventListener('scroll',upd,{passive:true});upd();
  function startAuto(){globalThis.__clarityStopRestore596?.();auto=requestAnimationFrame(step);autoLast=performance.now();play.innerHTML=ICON.pause;}
  function step(t){const dt=Math.min(64,t-autoLast);autoLast=t;const pxs=18*Math.pow(1.045,speed);scrollBy(0,pxs*dt/1000);if(innerHeight+scrollY>=document.documentElement.scrollHeight-2||box.getBoundingClientRect().bottom<=innerHeight+1){stopAuto();if(!globalThis.__clarityAutoNext525?.())toast('끝까지 읽었습니다');return;}auto=requestAnimationFrame(step);}
  globalThis.__cqStop=(quiet)=>{if(auto)cancelAnimationFrame(auto);auto=0;play.innerHTML=ICON.play;if(quiet)return;};
  show(true);/* 5.27.0: on opening a chapter the controls show for 2.5 s (was 4.5 s), then only the pictures */clearTimeout(hideT);hideT=setTimeout(()=>{if(!auto)show(false);},2500);requestAnimationFrame(()=>requestAnimationFrame(()=>globalThis.__clarityReRestore596?.()));
 }
 function stopAuto(q){globalThis.__cqStop?.(q);}

 /* ---------------- home / list pages ---------------- */
 async function home(){mode='home';if(siteKept596())return;log596('내 서재');
  const [hist,bms]=await Promise.all([R.load(location.origin).catch(()=>({rows:[]})),R.bookmarks().catch(()=>[])]);
  const fam=R.family(location.href),mine=bms.filter(b=>b.host===location.hostname||(fam&&b.family===fam));
  const last=hist.rows?.[0]||null,lastBm=last&&bms.find(b=>b.url===last.url);
  document.documentElement.classList.add('clarity-quiet-home');mount();neutralTab();
  style=document.createElement('style');style.setAttribute('data-cq-style','');style.textContent='html.clarity-quiet-home,html.clarity-quiet-home body{overflow:hidden!important}';document.head.append(style);
  const searchForm=[...document.querySelectorAll('form')].find(f=>f.querySelector('input[type=search],input[name=stx],input[name=q],input[name=keyword],input[name=search],input[type=text]'));
  const backdrop=(lastBm?.thumb)||(mine.find(b=>b.thumb)?.thumb)||'';
  const ui=document.createElement('div');ui.className='ui';ui.style.pointerEvents='auto';ui.innerHTML=`
   <div style="position:fixed;inset:0;background:#08080a"></div>
   ${backdrop?`<div style="position:fixed;inset:-40px;background:url('${backdrop}') center/cover;filter:blur(38px) brightness(.38) saturate(.6);transform:scale(1.1)"></div>`:''}
   <div style="position:fixed;inset:0;background:radial-gradient(120% 80% at 20% 10%,rgba(255,255,255,.07),transparent 60%),linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.75))"></div>
   <div class="scroll" style="position:fixed;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(28px + env(safe-area-inset-top)) 22px calc(120px + env(safe-area-inset-bottom))">
    <span class="chip glass">내 서재</span>
    <div style="font-size:34px;font-weight:300;letter-spacing:-.015em;margin:18px 0 6px;line-height:1.1">${last?'이어서 읽기':'오늘은 무엇을 읽을까요'}</div>
    <div style="font-size:12px;letter-spacing:.06em;color:rgba(255,255,255,.5);margin-bottom:22px">${new Date().toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'})}</div>
    <div class="cont"></div>
    ${searchForm?`<form class="pill glass srch" style="margin:14px 0 0"><span class="k" style="border-left:1px solid rgba(255,255,255,.5);padding-left:8px;min-width:0">검색</span><input placeholder="작품 이름" style="flex:1;min-width:0;background:none;border:0;outline:0;color:#fff;font:inherit;font-size:15px" type="search"/></form>`:''}
    <div style="display:flex;align-items:baseline;justify-content:space-between;margin:30px 2px 12px"><span style="font-size:18px;font-weight:400">북마크</span><span style="font-size:12px;color:rgba(255,255,255,.5)">${mine.length}개</span></div>
    <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px"></div>
    <p class="empty" style="font-size:13px;color:rgba(255,255,255,.45);${mine.length?'display:none':''}">이 사이트의 북마크가 아직 없습니다.</p>
   </div>
   <div style="position:fixed;left:0;right:0;bottom:calc(28px + env(safe-area-inset-bottom));display:flex;justify-content:center"><button class="chip glass site" type="button" style="border:0;cursor:pointer;height:40px;padding:0 18px">사이트 화면 보기</button></div>`;
  root.append(ui);
  const openRow=async(r,bm)=>{if(bm){const target=await R.bookmarkTarget(bm);await R.setBookmarkPending(bm,target);location.href=target;}else{const p=await R.load(location.origin);p.pending={url:r.url,at:Date.now()};await R.write(location.origin,p);location.href=r.url;}};
  const cont=ui.querySelector('.cont');if(last){const t=R.split595?R.split595(last.title||''):{work:last.title,episode:''},pct=Math.round((last.progress||0)*100);
   cont.innerHTML=`<div class="glass" style="display:flex;gap:14px;align-items:center;padding:12px;border-radius:26px"><div class="cv" style="width:74px;height:98px;border-radius:16px;flex:none;background:rgba(255,255,255,.06) center/cover"></div><div style="flex:1;min-width:0"><div class="w" style="font-size:17px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div class="e" style="font-size:12px;color:rgba(255,255,255,.55);margin:4px 0 10px"></div><div style="height:2px;background:rgba(255,255,255,.15);border-radius:1px"><div style="height:2px;width:${pct}%;background:#fff;border-radius:1px;box-shadow:0 0 10px rgba(255,255,255,.6)"></div></div></div><button class="round main go" type="button" aria-label="이어 읽기" style="width:58px;height:58px">${ICON.play}</button></div>`;
   cont.querySelector('.w').textContent=t.work||'최근 회차';cont.querySelector('.e').textContent=(t.episode?t.episode+' · ':'')+pct+'%';if(lastBm?.thumb)cont.querySelector('.cv').style.backgroundImage=`url('${lastBm.thumb}')`;cont.querySelector('.go').onclick=()=>openRow(last,lastBm&&lastBm.at>=last.at?lastBm:null);}
  const grid=ui.querySelector('.grid');for(const b of mine.slice(0,60)){const c=document.createElement('button');c.type='button';c.className='glass';c.style.cssText='border-radius:22px;padding:8px;text-align:left;color:#fff;cursor:pointer';const pct=Number.isFinite(b.progress)?Math.round(b.progress*100):null;
   c.innerHTML=`<div style="aspect-ratio:3/4;border-radius:16px;background:rgba(255,255,255,.05) center/cover;display:flex;align-items:flex-end;justify-content:flex-end;padding:8px"><span class="chip" style="height:22px;padding:0 8px;font-size:11px;background:rgba(0,0,0,.45)">${pct===null?'—':pct+'%'}</span></div><div class="t" style="font-size:14px;margin:9px 4px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div class="e" style="font-size:11px;color:rgba(255,255,255,.5);margin:0 4px 4px"></div>`;
   if(b.thumb)c.firstElementChild.style.backgroundImage=`url('${b.thumb}')`;c.querySelector('.t').textContent=b.work||b.title;c.querySelector('.e').textContent=b.episode||b.host;c.onclick=()=>openRow(null,b);grid.append(c);}
  ui.querySelector('.site').onclick=()=>{keepSite596();log596('사이트 화면 보기 누름');off();};
  const sf=ui.querySelector('.srch');if(sf)sf.onsubmit=e=>{e.preventDefault();const v=sf.querySelector('input').value.trim();if(!v)return;const inp=searchForm.querySelector('input[type=search],input[name=stx],input[name=q],input[name=keyword],input[name=search],input[type=text]');inp.value=v;if(searchForm.requestSubmit)searchForm.requestSubmit();else searchForm.submit();};
 }


 const EPRE=/(?:제\s*)?\d+(?:\.\d+)?\s*(?:화|회|話|편)|(?:ep|episode|chapter|ch)\.?\s*\d+|최신화|1화/i;
 function isHome(){if(R.landing(location.href))return true;const u=new URL(location.href);return !u.search&&/^\/(?:home|main|index|webtoons?|toons?|comics?|manga)?\/?$/i.test(u.pathname);}
 /* 5.33.0: the clean site view (home, category and work pages drawn for newtoki, 5.28.0 to 5.32.3) is removed at the reader's request. */
 function keepSite596(){try{sessionStorage.setItem('cq-site',JSON.stringify({page:R.page(location.href),at:Date.now()}));}catch{}}
 function siteKept596(){try{const v=JSON.parse(sessionStorage.getItem('cq-site')||'null');if(v&&v.page===R.page(location.href)&&Date.now()-v.at<300000){log596('원래 화면 유지');return true;}}catch{}return false;}
 function log596(m){try{const k='cq-log',a=JSON.parse(sessionStorage.getItem(k)||'[]');const t=new Date();a.push(`${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}:${String(t.getSeconds()).padStart(2,'0')} ${(location.pathname+location.search).slice(0,60)} ${m}`.slice(0,200));sessionStorage.setItem(k,JSON.stringify(a.slice(-25)));}catch{}}
 function save(){store('set',{clarityQuiet596:{speed,bright}});}
 function off(){on=false;stopAuto(true);clearInterval(titleTimer);document.documentElement.classList.remove('clarity-quiet','clarity-quiet-home','clarity-quiet-text','clarity-quiet-opaque');for(const e of document.querySelectorAll('[data-cq-path],[data-cq-root],[data-cq-extra],[data-cq-in]'))for(const a of ['data-cq-root','data-cq-path','data-cq-extra','data-cq-in'])e.removeAttribute(a);style?.remove();host?.remove();host=root=style=null;
  for(const l of document.querySelectorAll('link[data-cq-icon]')){l.href=l.getAttribute('data-cq-icon');l.removeAttribute('data-cq-icon');}}
 /* 5.9.7: tell quiet-early-597.js whether to keep the next page dark until the quiet view is ready, and lift that cover */
 function flag(v){try{if(v)localStorage.setItem('clarity597.quiet','1');else localStorage.removeItem('clarity597.quiet');}catch{}}
 function uncover(){document.getElementById('cq-early')?.remove();}
 /* 5.32.4: start() waits on storage, so two calls (the retry timer and a picture loading) could both get past 'if(on)' and draw the quiet view twice */
 let starting=false;async function start(){if(on||starting)return;starting=true;try{return await start0();}finally{starting=false;}}
 /* 5.32.4: came here by 다음화 (the button or the automatic one): the next page is almost always a chapter whose pictures may take a few seconds,
    so the dark cover stays up to 6 s instead of showing the site's own layout until the pictures arrive */
 const viaNext596=(()=>{try{return Date.now()-(+sessionStorage.getItem('clarity525.next')||0)<15000;}catch{return false;}})();const holdCover596=()=>viaNext596&&performance.now()<6000;
 async function start0(){if(on)return;if(!(await wanted())){flag(false);uncover();tries=99;return;}flag(true);const v=(await store('get',['clarityQuiet596']))?.clarityQuiet596;if(v){speed=Number.isFinite(v.speed)?v.speed:speed;bright=Number.isFinite(v.bright)?v.bright:bright;}
  on=true;if(isChapter()){chapter();log596('회차 화면 (그림 '+document.querySelectorAll('[data-cq-root] img,img[data-cq-root]').length+', 보이는 그림 '+comicImages().length+')');uncover();}else if(!NT&&R.landing(location.href)&&(tries>=4||document.readyState==='complete')){/* 5.32.2: 내 서재 only on the site's own front page; 5.33.1: never on newtoki */await home();uncover();}else{on=false;if(tries===6||tries===14)log596(`회차 아님 (${adBoxes592()}보이는 만화 그림 ${comicImages().length}, 첫 화면 ${R.landing(location.href)})`);if((document.readyState==='complete'||tries>=6)&&!holdCover596())uncover();watchLate();}}
 // Chapters often finish loading their pictures after document_end: look again for a few seconds.
 let tries=0;const tick=()=>{if(on||(tries++>14&&!holdCover596())){uncover();return;}start().then(()=>{if(!on&&tries<99)setTimeout(tick,document.getElementById('cq-early')?150:500);});};
 api.storage.onChanged?.addListener((c,a)=>{if(a==='local'&&c.settings){const n=qOn(c.settings.newValue||{});if(!n){flag(false);uncover();}if(!n&&on){log596('설정에서 꺼짐');off();}else if(n&&!on){tries=0;tick();}}});
 /* 5.10.0: sites that change pages without loading a new document (logo, 목록) are followed by watching the address */
 let chapFirst596=null;function sameChapter596(){const c=chapFirst596,r=document.querySelector('[data-cq-root]');if(!c||!r||!c.el.isConnected||!(r===c.el||r.contains(c.el)))return false;const s=c.el.getAttribute('src')||'';return s===c.src||/loading|blank|spacer|lazy|placeholder|^data:/i.test(c.src);}
 let href=location.href;setInterval(()=>{if(location.href===href)return;/* 5.32.2: a jump inside the same page (#top, #search) is not a new page */const same=R.page(location.href)===R.page(href);const was=href;href=location.href;if(same)return;/* 5.32.5: reported: the screen went black for a moment while reading and came back. Any change of the page's address (a site that rewrites
    its query while you read) tore the quiet view down, put the dark cover up and drew it again. When the chapter on screen is still the
    same one (its first picture is the same element with the same address), only the address is noted. */
 if(on&&mode==='chapter'&&sameChapter596()){log596('주소만 바뀜, 같은 회차라 그대로 둠 ← '+(()=>{try{const u=new URL(was);return (u.pathname+u.search).slice(0,50);}catch{return '';}})());return;}
 log596('주소 바뀜 ← '+(()=>{try{const u=new URL(was);return (u.pathname+u.search).slice(0,50);}catch{return '';}})());if(on)off();if(localStorage.getItem('clarity597.quiet')==='1'&&!document.getElementById('cq-early')){const st=document.createElement('style');st.id='cq-early';st.textContent='html{background:#08080a!important}body{opacity:0!important}';(document.head||document.documentElement).append(st);setTimeout(()=>st.remove(),1800);}tries=0;setTimeout(tick,120);},250);addEventListener('popstate',()=>{});
 let late=0,lateT=0;const again=()=>{if(on||tries===99||late>=24)return;clearTimeout(lateT);lateT=setTimeout(()=>{late++;start();},300);};
 /* 5.32.2: a category page that draws its works with its own script after loading: look again when the page changes, for 15 s */
 let lateObs=null;function watchLate(){if(lateObs||on||tries===99||!document.body)return;lateObs=new MutationObserver(()=>again());lateObs.observe(document.body,{childList:true,subtree:true});setTimeout(()=>{lateObs?.disconnect();lateObs=null;},15000);}
 addEventListener('scroll',again,{passive:true});addEventListener('load',again);
 /* 5.32.4: a chapter whose pictures arrive after the first tries (slow picture server, pictures set by the page's script after loading) was
    left in the site's own layout until the reader scrolled: look again each time a picture finishes loading, for the first 45 s */
 document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement&&!on&&performance.now()<45000)again();},true);
 function adBoxes592(){try{const b=[...document.querySelectorAll('[data-clarity-ad]')].filter(e=>e.querySelectorAll('img').length>=3);return b.length?`광고로 숨긴 그림 묶음 ${b.length}개 (그림 ${b.reduce((n,e)=>n+e.querySelectorAll('img').length,0)}), `:'';}catch{return '';}}
 /* 5.18.0: 문제 해결 > 조용한 화면 진단 */
 api.runtime?.onMessage?.addListener((m,sn,reply)=>{if(m?.type!=='clarity518-quiet-diag')return;const run=async()=>{const st=(await store('get',['settings']))?.settings||{};const {loaded,all}=chapterImages();
   const imgs=[...document.images].filter(i=>!i.closest('[data-cq-host]'));const desc=i=>{const r=i.getBoundingClientRect();const data=[...i.attributes].filter(a=>/^data-/.test(a.name)).map(a=>a.name+(looksImg(a.value)?'=img':'')).slice(0,3).join(',');return `${Math.round(r.width)}x${Math.round(r.height)} nat ${i.naturalWidth}x${i.naturalHeight} src=${(i.getAttribute('src')||'').replace(/^https?:\/\/[^/]+/,'').slice(0,40)}${data?' ['+data+']':''}`;};
   const G=globalThis.ClarityGuard;const lines=[`Clarity quiet 5.33.1 · ${location.hostname}`,`설정: 조용한 화면=${st.quiet596===true} · 뉴토끼=${NT?'예 (회차만)':'아님'} · 켜짐=${st.enabled!==false} · 사이트 인식=${!!(G?.webtoon?.(new URL(location.href))||R.reader(location.href))}`,
    `첫 화면=${R.landing(location.href)}`,...(()=>{try{const a=JSON.parse(sessionStorage.getItem('cq-log')||'[]');return a.length?['최근 기록 (이 탭):',...a.slice(-15)]:['최근 기록: 없음'];}catch{return [];}})(),`상태: 실행=${on} · 모드=${mode||'-'}${document.documentElement.classList.contains('clarity-quiet-text')?' (글)':''} · 재시도=${tries}/${late}`,`소설 본문: ${(()=>{const n=novelBox();return n?`${n.opaque?'글자를 읽을 수 없는 본문 영역':n.chars+'/'+n.all+'자'} (${n.box.tagName.toLowerCase()}${n.box.id?'#'+n.box.id:''}${typeof n.box.className==='string'&&n.box.className.trim()?'.'+n.box.className.trim().split(/\s+/)[0]:''})`:(()=>{let all=0;const tot=new Map();const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let x=tw.nextNode();x;x=tw.nextNode()){const len=x.textContent.replace(/\s+/g,'').length;if(len<2)continue;all+=len;const pe=x.parentElement;if(pe)tot.set(pe,(tot.get(pe)||0)+len);}const top=[...tot.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([e,v])=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/)[0]:'')+' '+v);return `찾지 못함 (전체 글자 ${all}, 글이 많은 곳: ${top.join(' / ')})`;})();})()}`,`판정: 회차=${isChapter()} · 홈=${isHome()}${adBoxes592()?' · '+adBoxes592().replace(/, $/,''):''}`,`그림: 전체 ${imgs.length} · 로드된 만화 그림 ${loaded.length} · 회차 그림(지연 포함) ${all.length} · 화면 높이 ${innerHeight}`,
    ...imgs.filter(i=>{const r=i.getBoundingClientRect();return r.width>=innerWidth*.3||lazyImg(i);}).slice(0,8).map((i,n)=>`#${n+1} ${desc(i)}`)];
   /* 5.18.1: pictures that are not <img> (canvas, background images, frames), the biggest picture containers, and the comments */
   const tag=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):'');
   const wide=e=>{const r=e.getBoundingClientRect();return r.width>=innerWidth*.55&&r.height>=120;};
   const canv=[...document.querySelectorAll('canvas')].filter(c=>!c.closest('[data-cq-host],[data-clarity-layer]')&&wide(c));
   let bgs=0,bgEx='';const els=document.querySelectorAll('body *');for(let n=0;n<els.length&&n<4000;n++){const e=els[n];if(e.closest('[data-cq-host]'))continue;const b=getComputedStyle(e).backgroundImage;if(b&&b!=='none'&&/url\(/.test(b)&&wide(e)){bgs++;if(!bgEx)bgEx=tag(e);}}
   const par=new Map();for(const i of imgs){const p=i.parentElement?.parentElement||i.parentElement;if(p)par.set(p,(par.get(p)||0)+1);}const tops=[...par.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([e,n])=>`${tag(e)} 그림 ${n}`);
   const fr=[...document.querySelectorAll('iframe')].filter(f=>wide(f)).map(f=>{try{return new URL(f.src,location.href).hostname;}catch{return '?';}});
   /* 5.23.0: what a novel page needs: did the shadow opener run, where is the text in the page's HTML, text drawn by CSS,
      and the saved reading position of this page */
   try{const d=document.documentElement;lines.push(`숨김 해제: ${d.getAttribute('data-clarity-shadow')||'실행 안 됨'} · 열어 준 숨김 영역 ${d.getAttribute('data-clarity-shadow-n')||0}개 (원래 닫힌 것 ${d.getAttribute('data-clarity-shadow-c')||0}개)`);
    let ps=0,pc=0;const els=document.querySelectorAll('body *');for(let k=0;k<els.length&&k<5000;k++){for(const w of ['::before','::after']){const c=getComputedStyle(els[k],w).content;if(c&&c.length>4&&/^["']/.test(c)&&/[가-힣]/.test(c)){ps++;pc+=c.length;}}}
    lines.push(`CSS로 그린 글: ${ps}곳 ${pc}자`);
    const ctl=new AbortController();setTimeout(()=>ctl.abort(),6000);const html=await (await fetch(location.href,{credentials:'include',signal:ctl.signal})).text();const doc=new DOMParser().parseFromString(html,'text/html');
    const ko=t=>((t||'').match(/[가-힣]/g)||[]).length;const sc=[...doc.querySelectorAll('script')].reduce((n,x)=>n+ko(x.textContent),0);const tp=[...doc.querySelectorAll('template')];const tpk=tp.reduce((n,x)=>n+ko(x.innerHTML),0);
    for(const x of doc.querySelectorAll('script,style,template'))x.remove();const bodyK=ko(doc.body?.textContent);
    lines.push(`페이지 HTML: ${html.length}자 · 본문 한글 ${bodyK} · 스크립트 안 한글 ${sc} · template ${tp.length}개(${tp.filter(x=>x.hasAttribute('shadowrootmode')||x.hasAttribute('shadowroot')).length}개 숨김 DOM, 한글 ${tpk}) · 긴 인코딩 문자열 ${(html.match(/[A-Za-z0-9+/=]{2000,}/g)||[]).length}개`);}catch(e){lines.push('HTML 확인 실패: '+(e?.message||e));}
   try{const rows=(await R.load(location.origin)).rows||[];const me=rows.find(r=>r.url===R.page(location.href));lines.push(`읽던 위치: ${me?`저장됨 y=${Math.round(me.y)} / 페이지 높이 ${Math.round(me.max||0)} · ${Math.round((me.progress||0)*100)}%`:'이 페이지는 저장된 위치 없음'} · 이 사이트 기록 ${rows.length}개 · 자동 복원 ${(await R.load(location.origin)).auto!==false?'켜짐':'꺼짐'}`);}catch(e){lines.push('읽던 위치 확인 실패');}
   lines.push(`그 밖의 그림: canvas ${canv.length}${canv[0]?' ('+tag(canv[0])+')':''} · 배경 그림 ${bgs}${bgEx?' ('+bgEx+')':''} · 큰 iframe ${fr.length}${fr.length?' ('+fr.slice(0,3).join(', ')+')':''}`,`그림이 많은 곳: ${tops.join(' / ')||'-'}`,`문서: ${document.readyState} · 높이 ${document.documentElement.scrollHeight} · 스크롤 ${Math.round(scrollY)}`);
   try{const cm=document.querySelector('#comments-anchor,#bo_vc,#viewcomment,#comments,[id*="comment" i]');const info=e=>{const r=e.getBoundingClientRect();let txt=0;const tw=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);for(let x=tw.nextNode();x;x=tw.nextNode())if(!x.parentElement?.closest('script,style'))txt+=x.textContent.replace(/\s+/g,'').length;return `${tag(e)} 높이 ${Math.round(r.height)} 글 ${txt} 자식 ${e.children.length}${e.shadowRoot?' [shadow]':''}${e.tagName.includes('-')?' [custom]':''}`;};
    let host=cm?.parentElement;const before=[];if(host)for(const c of host.children){if(c===cm)break;if(!/^(SCRIPT|STYLE|NOSCRIPT|LINK|META)$/.test(c.tagName))before.push(c);}
    lines.push(`댓글 앞 영역: ${before.slice(-6).map(info).join(' / ')||'-'}`);const tall=before.sort((a,b)=>b.getBoundingClientRect().height-a.getBoundingClientRect().height)[0];
    if(tall)lines.push(`그 안: ${[...tall.children].filter(c=>!/^(SCRIPT|STYLE)$/.test(c.tagName)).slice(0,8).map(info).join(' / ')||'-'}`);
    const customs=[...document.querySelectorAll('body *')].filter(e=>e.tagName.includes('-')||e.shadowRoot).slice(0,5).map(info);lines.push(`특수 요소: ${customs.join(' / ')||'없음'}`);}catch(e){lines.push('구조 확인 실패: '+(e?.message||e));}
   try{const w=R.workInfo511?.();if(w)lines.push(`작품 인식: ${w.work||'-'} · ${w.episode||'-'}${w.kind?' · '+w.kind:''}`);const c=R.commentDebug518?.();if(c)lines.push(`댓글 영역 ${c.containers}개: ${c.first.join(' / ')||'-'}`,`가져온 댓글: ${c.taken.length?c.taken.join(' | '):'없음'}`,`댓글 영역 글: ${c.sample||'-'}`,`댓글 영역 속: ${c.inside?.join(' ')||'-'}`,`iframe: ${c.frames.join(', ')||'없음'}`);}catch(e){lines.push('작품·댓글 확인 실패: '+(e?.message||e));}
   try{lines.push(...(globalThis.__clarityAutoNextDiag527?.()||[]));}catch{}
   return {ok:true,text:lines.join('\n')};};
  const p=run().catch(e=>({ok:false,text:String(e?.message||e)}));if(typeof reply==='function'){p.then(reply);return true;}return p;});

 /* 5.25.0: 다 보면 다음 화. When the reader scrolls down to the end of a chapter (the last chapter picture, or the end of the novel
    text, fully on screen, every picture loaded), a card counts down 3 seconds and then opens the site's next chapter. Scrolling back
    up or 취소 stops it; 지금 보기 goes at once. Works with and without the quiet view; setting 다 보면 다음 화 (on by default). The
    next chapter is opened by its address, not by a click, so a site that turns clicks into ad pop-ups cannot hijack it. */
 (()=>{let enabled=true,host=null,timer=0,shownY=0,shownAt0=0,dismissY=-1,lastY=scrollY,downAt=0,chap=null,chapT=0,checkT=0,holdT=0,why='아직 확인 안 함',goneDown=false,shownAt=0;const born=performance.now();
  store('get',['settings']).then(v=>{const st=v?.settings||{};enabled=st.autoNext525!==false&&st.enabled!==false;});
  api.storage.onChanged?.addListener((c,a)=>{if(a==='local'&&c.settings){const st=c.settings.newValue||{};enabled=st.autoNext525!==false&&st.enabled!==false;if(!enabled)close();}});
  const nextEl=()=>{const el=navEl('next');if(!el)return null;const h=el.getAttribute('href')||'';if(h&&!/^(#|javascript:)/i.test(h)){try{if(R.page(new URL(h,location.href).href)===R.page(location.href))return null;}catch{return null;}}return el;};
  const isChap=()=>{const now=performance.now();if(chap===null||(!chap&&now-chapT>2000)){chapT=now;try{chap=isChapter();}catch{chap=false;}}return chap;};
  function atEnd(){why='';if(!isChap()){why='회차 화면 아님';return false;}const pageEnd=innerHeight+scrollY>=document.documentElement.scrollHeight-4;const {all}=chapterImages();
   if(all.length){const shown=all.filter(i=>i.getBoundingClientRect().height>0);if(!shown.length){why='그림 없음';return false;}/* 5.27.0: only pictures on or above the screen must have finished; a broken picture (finished, no size) no longer blocks the end for good */const pend=shown.filter(i=>i.getBoundingClientRect().top<innerHeight&&!i.complete);if(pend.length){why='그림 로딩 중 '+pend.length;return false;}const lastB=Math.max(...shown.map(i=>i.getBoundingClientRect().bottom));/* 5.32.1: the quiet view hides everything under the chapter, so the page ends at the last picture; on an iPhone the bottom bar that comes back at the page end can leave its last strip below the screen with no room left to scroll. At the page end nothing is left to read. */const ok=lastB<=innerHeight+2||(pageEnd&&lastB<=innerHeight+Math.max(120,innerHeight*.25));if(!ok)why='마지막 그림 아래 '+Math.round(lastB-innerHeight)+'px';return ok;}
   const nv=novelBox();if(nv){const ok=pageEnd||nv.box.getBoundingClientRect().bottom<=innerHeight+2;if(!ok)why='본문 끝 아래';return ok;}why='회차 본문 없음';return false;}
  function close(){clearInterval(timer);timer=0;host?.remove();host=null;}
  function go(){const el=nextEl();close();if(!el)return;stopAuto(true);log596('자동 다음화 → '+(()=>{try{const u=new URL(el.href||el.getAttribute('href')||'',location.href);return u.host===location.host?(u.pathname+u.search).slice(0,60):'다른 사이트';}catch{return '-';}})());try{sessionStorage.setItem('clarity525.next',String(Date.now()));}catch{}const h=el.getAttribute('href')||'';if(el.tagName==='A'&&h&&!/^(#|javascript:)/i.test(h))location.assign(new URL(h,location.href).href);else el.click();}
  function show(){if(host||!enabled||document.hidden)return false;const el=nextEl();if(!el){why='다음화 링크 없음';return false;}if(globalThis.ClarityTTS521?.state?.().playing){why='듣기 재생 중';return false;}why='카드 표시';shownAt=Date.now();globalThis.__cqControls527?.(false);
   host=document.createElement('div');host.setAttribute('data-cq-host','');host.style.cssText='all:initial;position:fixed;left:0;right:0;bottom:0;z-index:2147483647;pointer-events:none';
   const sh=host.attachShadow({mode:'open'});sh.innerHTML=`<style>:host{all:initial}*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
    .c{pointer-events:auto;margin:0 auto calc(14px + env(safe-area-inset-bottom));width:min(370px,calc(100vw - 24px));border-radius:30px;padding:18px 18px 16px;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.3);
     ${globalThis.ClarityGlass530?.fill||'background:rgba(24,24,28,.8)'};transform:translateY(16px) scale(.96);opacity:0;transition:transform .42s cubic-bezier(.3,1.35,.5,1),opacity .25s ease}
    .c.in{transform:none;opacity:1}.t{font-size:17px;font-weight:700;letter-spacing:-.02em}.s{font-size:13px;color:rgba(235,235,245,.66);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bar{height:5px;border-radius:999px;background:rgba(255,255,255,.16);margin:14px 0;overflow:hidden}.bar b{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,#5ac8fa,#0a84ff);transition:width .1s linear}
    .r{display:flex;gap:10px}button{flex:1;height:48px;border-radius:999px;border:0;font:600 15px -apple-system,system-ui,sans-serif;cursor:pointer;transition:transform .2s cubic-bezier(.3,1.5,.5,1)}button:active{transform:scale(.95)}.go{background:linear-gradient(180deg,rgb(64 156 255/.96),rgb(10 120 245/.92));color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(10,132,255,.35)}.no{background:rgba(255,255,255,.12);color:#f5f5f7;box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}</style>
    <div class="c"><div class="t">다음 화로 넘어갑니다 · <span class="n">3</span></div><div class="s"></div><div class="bar"><b></b></div><div class="r"><button class="no" type="button">취소</button><button class="go" type="button">지금 보기</button></div></div>`;
   sh.querySelector('.s').textContent=((el.textContent||el.getAttribute('title')||'').replace(/\s+/g,' ').trim()||'다음화').slice(0,40);
   (document.body||document.documentElement).append(host);requestAnimationFrame(()=>sh.querySelector('.c').classList.add('in'));
   sh.querySelector('.go').onclick=go;sh.querySelector('.no').onclick=()=>{dismissY=scrollY;close();};
   shownY=Math.max(0,Math.min(scrollY,document.documentElement.scrollHeight-innerHeight));shownAt0=performance.now();const t0=performance.now(),D=3000;timer=setInterval(()=>{if(!host)return;const k=Math.min(1,(performance.now()-t0)/D);sh.querySelector('.bar b').style.width=(k*100)+'%';sh.querySelector('.n').textContent=String(Math.max(1,Math.ceil((D-(performance.now()-t0))/1000)));if(k>=1)go();},100);return true;}
  /* 5.27.0: auto-scroll arriving at the end counts as the reader's own scrolling: if the last picture is still loading, the card comes once it is there */
  globalThis.__clarityAutoNext525=()=>{if(!enabled)return false;if(atEnd())return show();if(!isChap()||!nextEl())return false;goneDown=true;downAt=performance.now();clearTimeout(checkT);checkT=setTimeout(()=>check(0),400);return true;};
  globalThis.__clarityAutoNextHold527=y=>{close();clearTimeout(checkT);checkT=0;dismissY=Math.max(0,y);holdT=performance.now()+2500;why='댓글로 이동함 (위로 한 화면 올리면 다시)';};
  /* 5.27.0: for 문제 해결 > 조용한 화면 진단 */
  globalThis.__clarityAutoNextDiag527=()=>{const el=nextEl();const w0=why;let end='';try{end=atEnd()?'예':'아니오 ('+why+')';}catch(e){end='오류 '+(e?.message||e);}why=w0;return [`다 보면 다음 화: ${enabled?'켜짐':'꺼짐'} · 끝 도착 ${end} · 직접 내림 ${goneDown?'예':'아니오'}${downAt?` (${Math.round((performance.now()-downAt)/1000)}초 전)`:''}`,`화면 ${innerHeight}/${Math.round(visualViewport?.height||0)} · 스크롤 ${Math.round(scrollY)}/${document.documentElement.scrollHeight-innerHeight} · 조용한 화면 ${document.documentElement.classList.contains('clarity-quiet')?'켜짐':'꺼짐'}`,`다음화 링크: ${el?((el.getAttribute('href')||'(주소 없음, 누름)').slice(0,80)+' · '+(el.textContent||'').replace(/\s+/g,' ').trim().slice(0,20)):'못 찾음'} · 마지막 판단: ${why||'-'}${checkT?' (확인 중)':''}${shownAt?' · 카드 '+new Date(shownAt).toLocaleTimeString('ko-KR'):''}`];};
  // Only the reader's own scrolling counts (touch, wheel, keys), so a restored reading position at the end never jumps on its own.
  /* 5.26.0: the countdown never runs on while the tab or the app is in the background. */
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&host)close();});
  let gestureAt=-1e9;for(const ev of ['touchmove','wheel','keydown'])addEventListener(ev,()=>{gestureAt=performance.now();},{passive:true,capture:true});
  // The last picture may still be swapping to its sharper copy when the reader arrives: look again for a few seconds.
  function check(n){checkT=0;if(host)return;if(!enabled){why='설정 꺼짐';return;}if(dismissY>=0){why='취소함 (위로 한 화면 올리면 다시)';return;}if(performance.now()-born<1500){checkT=setTimeout(()=>check(n),400);return;}
   /* 5.27.0: the reader's own scrolling down in this visit (touch, wheel, keys), not a restored position; it may be 30 s ago, because
      on a phone the last pictures are often still loading or being sharpened when the reader arrives at the end */
   if(!goneDown){why='직접 내려 읽지 않음';return;}if(performance.now()-downAt>30000){why='마지막으로 내린 지 30초 넘음';return;}
   if(atEnd()){if(!show()&&!host)why=why||'카드를 띄우지 못함';return;}if(n<75)checkT=setTimeout(()=>check(n+1),400);}
  // a picture that finishes loading near the end looks again
  document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement&&!host&&!checkT&&goneDown&&enabled&&dismissY<0)checkT=setTimeout(()=>check(0),150);},true);
  addEventListener('scroll',()=>{const y=scrollY;if(performance.now()-gestureAt<800){if(y>lastY+2){downAt=performance.now();goneDown=true;}else if(y<lastY-2&&!host)goneDown=y>innerHeight*.5&&goneDown;}lastY=y;
   /* 5.26.0: going on down well past the last picture means the reader is reading what is below it (comments, ratings): stop the countdown there. */
   if(host){/* 5.30.0: an iPhone flick keeps the page gliding past the end after the finger is off: only the reader's own drag on down, after the card came, means reading the comments.
    5.32.1: the quiet view keeps only a short block of comments under the chapter, so a little more drag reached the page end and that alone took the card away (and an iPhone's bounce at the end did the same). Reaching the end no longer counts and the bounce past the end is not counted: only a drag of a third of a screen into what is below. */const yc=Math.max(0,Math.min(y,document.documentElement.scrollHeight-innerHeight));if(yc<shownY-120&&gestureAt>shownAt0)close();else if(gestureAt>shownAt0+250&&yc>shownY+innerHeight*.35){dismissY=yc;close();}return;}if(dismissY>=0){/* still on its way down to the comments */if(performance.now()<holdT)return;if(y<dismissY-innerHeight)dismissY=-1;else return;}
   if(!enabled)return;clearTimeout(checkT);checkT=setTimeout(()=>check(0),250);},{passive:true});
 })();
 /* 5.21.0: for the read-aloud player (tts-521.js): the novel text block and the site's own next-chapter link */
 globalThis.ClarityNovel521={box:()=>{const n=novelBox();return n?n.box:null;},next:()=>{const el=navEl('next');if(!el)return false;stopAuto();el.click();return true;},hasNext:()=>!!navEl('next')};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tick,{once:true});else tick();
})();
