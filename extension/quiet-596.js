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
 const autoQ=st=>st?.quietNewtoki527!==false&&/(?:^|\.)newtoki\d*\./i.test(location.hostname);
 const qOn=st=>!!st&&st.enabled!==false&&(st.quiet596===true||autoQ(st));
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


 /* ---------------- episode list (5.10.0) ---------------- */
 // Episode links of one work: same-site links whose text names an episode and whose addresses share one group
 // (the path without its last part, plus the non-numeric query values), so a home page with many different works is not taken.
 const EPRE=/(?:제\s*)?\d+(?:\.\d+)?\s*(?:화|회|話|편)|(?:ep|episode|chapter|ch)\.?\s*\d+|최신화|1화/i;
 function group(u){const q=[...u.searchParams].filter(([k,v])=>!/^\d+$/.test(v)&&!/^(?:page|spage|sst|sod|sfl|stx)$/i.test(k)).map(([k,v])=>k+'='+v).sort().join('&');return u.pathname.replace(/\/[^\/]*$/,'')+'?'+q;}
 function episodeLinks(){episodeLinks.why='';const seen=new Map();for(const a of document.querySelectorAll('a[href]')){if(a.closest('[data-cq-host],header,nav,footer'))continue;let u;try{u=new URL(a.href);}catch{continue;}if(u.origin!==location.origin||R.page(u.href)===R.page(location.href))continue;
   const t=(a.textContent||a.getAttribute('title')||'').replace(/\s+/g,' ').trim();if(!t||t.length>80||!EPRE.test(t))continue;const k=R.page(u.href);if(!seen.has(k))seen.set(k,{a,url:k,text:t,g:group(u)});}
  const by=new Map();for(const e of seen.values())by.set(e.g,(by.get(e.g)||[]).concat(e));let best=[];for(const v of by.values())if(v.length>best.length)best=v;if(!(best.length>=3&&best.length>=seen.size*.6))return [];
  /* 5.32.3: a category page whose cards each link their latest episode ('화산귀환 900화', '템빨 118화') is a list of many works, not one
     work's episodes: the words before the episode number differ from link to link while the page shows many covers */
  const pre=new Set(best.map(e=>e.text.split(EPRE)[0].replace(/[\s\-–:·|\[\]()]+/g,'')).filter(Boolean));if(pre.size>=4&&pre.size>=best.length*.4){let covers=0;try{covers=workCards().length;}catch{}if(covers>=6){episodeLinks.why=`작품 ${pre.size}개의 회차 링크 (표지 ${covers}개)`;return [];}}return best;}
 function isHome(){if(R.landing(location.href))return true;const u=new URL(location.href);return !u.search&&/^\/(?:home|main|index|webtoons?|toons?|comics?|manga)?\/?$/i.test(u.pathname);}
 /* ---------------- 5.28.0: clean site view ----------------
    The quiet view's own pages for the parts of a site that are not a chapter: the site's home and category pages (browse) and a
    work's page with its episodes (list), drawn as dark cards from what the page holds: the site's menu, its sections of works,
    the work's cover, details and episodes. Nothing is fetched; the links are the site's own. 원래 화면 shows the site. */
 const SK=`.sk{position:fixed;inset:0;background:#111318;color:#eef0f4;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif;pointer-events:auto;-webkit-font-smoothing:antialiased;letter-spacing:-.01em}
 .sk *{box-sizing:border-box}.sk button{font-family:inherit;-webkit-appearance:none;appearance:none}
 .sk-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding-bottom:calc(104px + env(safe-area-inset-bottom))}
 .sk-top{position:sticky;top:0;z-index:3;background:rgba(17,19,24,.94);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);padding:calc(8px + env(safe-area-inset-top)) 14px 0}
 .sk-bar{display:flex;align-items:center;gap:8px;height:50px}
 .sk-logo{flex:1;min-width:0;border:0;background:none;color:#fff;text-align:left;font-size:22px;font-weight:800;letter-spacing:-.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;padding:0}
 .sk-logo i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff5a5f;margin-left:3px;vertical-align:2px}
 .sk-ib{flex:none;width:42px;height:42px;border-radius:50%;border:0;background:#1f232c;color:#e8eaf0;display:grid;place-items:center;cursor:pointer;padding:0}
 .sk-ib svg,.sk-nav svg,.sk-btn svg,.sk-dmore svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
 .sk-orig{flex:none;height:42px;border-radius:21px;border:0;background:#1f232c;color:#c9cdd6;font-size:13px;font-weight:600;padding:0 14px;cursor:pointer}
 .sk-tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;margin:2px -14px 0;padding:0 8px;border-bottom:1px solid rgba(255,255,255,.06)}
 .sk-tabs::-webkit-scrollbar,.sk-row::-webkit-scrollbar{display:none}
 .sk-tab{flex:none;padding:12px 11px 11px;font-size:16px;font-weight:700;color:#8f95a3;border:0;border-bottom:2px solid transparent;background:none;cursor:pointer;white-space:nowrap}
 .sk-tab.on{color:#fff;border-bottom-color:#ff5a5f}
 .sk-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:10px 14px 12px}.sk-chips::-webkit-scrollbar{display:none}
 .sk-chip{flex:none;height:34px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.08);background:#1a1d24;color:#aeb3bf;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}.sk-chip.on{background:#fff;color:#111;border-color:#fff}
 .sk-search{display:none;gap:8px;padding:2px 0 12px}.sk-search.on{display:flex}
 .sk-search input{flex:1;min-width:0;height:44px;border-radius:14px;border:0;background:#1f232c;color:#fff;padding:0 14px;font-size:16px;outline:0}
 .sk-search button{height:44px;border-radius:14px;border:0;background:#ff5a5f;color:#fff;font-size:15px;font-weight:700;padding:0 16px;cursor:pointer}
 .sk-sec{margin:14px 12px 0;background:#181b22;border-radius:22px;padding:16px 0 16px}
 .sk-sh{display:flex;align-items:center;gap:10px;padding:0 16px 14px}
 .sk-grid .sk-card{align-self:stretch}
 .sk-sh .t{flex:1;min-width:0;font-size:19px;font-weight:800;border-left:3px solid #ff5a5f;padding-left:10px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-more{flex:none;border:1px solid rgba(255,255,255,.08);background:#1f232c;color:#dfe2ea;font-size:13px;font-weight:700;border-radius:999px;padding:8px 13px;cursor:pointer}
 .sk-row{display:flex;gap:10px;overflow-x:auto;padding:0 16px;scroll-snap-type:x proximity;scrollbar-width:none}
 .sk-row .sk-card{flex:none;width:31vw;max-width:150px;scroll-snap-align:start}
 .sk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 10px;padding:0 14px}
 .sk-card{display:flex;flex-direction:column;justify-content:flex-start;border:0;background:#1b1e26;border-radius:16px;overflow:hidden;padding:0;text-align:left;color:inherit;cursor:pointer;min-width:0}
 .sk-cv{position:relative;aspect-ratio:3/4;overflow:hidden;background:#232733}
 .sk-cb{flex:1;display:flex;flex-direction:column;padding:9px 10px 10px;min-width:0}
 .sk-cv img,.sk-hcv img,.sk-ept img{width:100%;height:100%;object-fit:cover;display:block}
 .sk-ct{font-size:14px;font-weight:800;line-height:1.32;min-height:2.64em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:keep-all;overflow-wrap:anywhere}
 .sk-cs{font-size:12px;color:#8b90a0;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-cf{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-top:auto;padding-top:5px;font-size:12px;color:#8b90a0;white-space:nowrap}.sk-cf b{color:#ff5a5f;font-size:14px;font-weight:800}
 .sk-up{position:absolute;top:13px;left:-27px;width:96px;transform:rotate(-45deg);background:#ff4d55;color:#fff;font-size:12px;font-weight:800;letter-spacing:.08em;text-align:center;line-height:22px;box-shadow:0 2px 8px rgba(0,0,0,.35)}
 .sk-19{position:absolute;top:7px;right:7px;width:26px;height:26px;border-radius:50%;background:#ff3b3b;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
 .sk-rate{position:absolute;right:6px;bottom:6px;height:24px;padding:0 8px;border-radius:12px;background:rgba(10,11,14,.72);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;gap:3px}.sk-rate i{color:#ffc53d;font-style:normal}
 .sk-ph{display:flex;align-items:flex-end;gap:10px;margin:18px 16px 2px}
 .sk-crumb{font-size:13px;color:#8b90a0;margin-bottom:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-pt{font-size:27px;font-weight:800;letter-spacing:-.03em;line-height:1.2;word-break:keep-all}
 .sk-vt button{width:42px;padding:0;display:grid;place-items:center}.sk-vt svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
 .sk-fp{margin:14px 12px 0;background:#181b22;border-radius:22px;overflow:hidden}
 .sk-fph{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:inherit;padding:15px 16px;cursor:pointer;text-align:left}
 .sk-fph .t{font-size:16px;font-weight:800;flex:none}.sk-fph .a{flex:1;min-width:0;font-size:13px;color:#ff8a8e;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-fph .c svg{width:18px;height:18px;fill:none;stroke:#9aa0ae;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s;display:block}
 .sk-fp.closed .sk-fpb{display:none}.sk-fp:not(.closed) .sk-fph .c svg{transform:rotate(180deg)}
 .sk-fg{padding:14px 16px;border-top:1px solid rgba(255,255,255,.06)}
 .sk-fl{font-size:15px;font-weight:700;color:#9aa0ae;margin-bottom:11px}
 .sk-fbig{display:grid;grid-template-columns:repeat(auto-fit,minmax(68px,1fr));gap:8px}
 .sk-fw{display:flex;flex-wrap:wrap;gap:7px}
 .sk-fs{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px}.sk-fs::-webkit-scrollbar{display:none}.sk-fs .sk-f{flex:none}
 .sk-f{height:36px;min-width:44px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.08);background:#1f232c;color:#c9cdd6;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
 .sk-fbig .sk-f{height:48px;border-radius:14px;font-size:14px;padding:0 4px;overflow:hidden;text-overflow:ellipsis;min-width:0}
 .sk-f.on{background:#ff5a5f;border-color:#ff5a5f;color:#fff}.sk-fbig .sk-f.on::before{content:"✓";font-weight:600;margin-right:3px}
 .sk-apply{display:block;width:calc(100% - 32px);margin:6px 16px 14px;height:48px;border-radius:14px;border:0;background:#ff5a5f;color:#fff;font-size:16px;font-weight:800;cursor:pointer}.sk-apply[hidden]{display:none}
 .sk-rb{margin:14px 12px;background:#181b22;border-radius:22px;padding:16px 14px 14px}
 .sk-cnt{font-size:20px;font-weight:700;margin:0 4px}.sk-cnt b{color:#ff5a5f;font-weight:800}
 .sk-sort{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;background:#14161c;border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:4px;margin-top:12px}.sk-sort::-webkit-scrollbar{display:none}
 .sk-sort button{flex:none;display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:12px;border:0;background:none;color:#c9cdd6;font-size:15px;font-weight:700;cursor:pointer;white-space:nowrap}
 .sk-sort button.on{background:#ff5a5f;color:#fff}.sk-sort svg,.sk-tab svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
 .sk-tab svg{width:18px;height:18px;vertical-align:-3px;margin-right:6px}
 .sk-main{padding:0 12px;gap:12px 10px}
 .sk-lst{margin:0 12px;display:flex;flex-direction:column;gap:10px}
 .sk-li{display:flex;gap:13px;align-items:center;width:100%;padding:10px;border:0;border-radius:18px;background:#181b22;color:inherit;text-align:left;cursor:pointer}
 .sk-lt{position:relative;width:74px;aspect-ratio:3/4;flex:none;border-radius:12px;overflow:hidden;background:#232733}.sk-lt img{width:100%;height:100%;object-fit:cover;display:block}
 .sk-lt .sk-up{left:4px;top:4px;width:auto;transform:none;padding:0 6px;border-radius:6px;line-height:18px;font-size:10px}
 .sk-lx{flex:1;min-width:0;align-self:stretch;display:flex;flex-direction:column;justify-content:center}.sk-lx .a{font-size:16px;font-weight:800;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
 .sk-lx .b{font-size:13px;color:#8b90a0;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sk-lx .sk-cf{margin-top:8px;justify-content:flex-start;gap:10px}
 .sk-fab{position:fixed;right:14px;z-index:5;width:52px;height:52px;border-radius:50%;border:0;background:#ff5a5f;color:#fff;display:grid;place-items:center;box-shadow:0 8px 22px rgba(0,0,0,.45);transition:opacity .2s,transform .2s;cursor:pointer;padding:0}
 .sk-fab svg{width:24px;height:24px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
 .sk-fab.u{bottom:calc(158px + env(safe-area-inset-bottom))}.sk-fab.d{bottom:calc(96px + env(safe-area-inset-bottom))}.sk-fab.off{opacity:0;pointer-events:none;transform:scale(.8)}
 .sk-rank{position:absolute;left:8px;bottom:2px;font:italic 800 36px/1 -apple-system,system-ui,sans-serif;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)}
 .sk-pct{position:absolute;right:6px;bottom:6px;height:22px;padding:0 8px;border-radius:11px;background:rgba(0,0,0,.6);font-size:11px;font-weight:700;display:flex;align-items:center}
 .sk-cont{display:flex;gap:14px;align-items:center;margin:14px 12px 0;padding:12px;border-radius:22px;background:#181b22;border:0;width:calc(100% - 24px);color:inherit;text-align:left;cursor:pointer}
 .sk-cont .c{width:64px;height:84px;border-radius:12px;overflow:hidden;flex:none;background:#232733}
 .sk-cont .c img{width:100%;height:100%;object-fit:cover}
 .sk-cont .w{font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-cont .e{font-size:13px;color:#8b90a0;margin:4px 0 10px}
 .sk-bar2{height:4px;border-radius:2px;background:rgba(255,255,255,.1)}.sk-bar2 b{display:block;height:4px;border-radius:2px;background:#ff5a5f}
 .sk-go{flex:none;width:48px;height:48px;border-radius:50%;background:#ff5a5f;display:grid;place-items:center}
 .sk-go svg{width:20px;height:20px;fill:#fff;stroke:none}
 .sk-pages{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:18px 12px 0}
 .sk-pages button{min-width:40px;height:40px;border-radius:12px;border:0;background:#1f232c;color:#cfd3dc;font-size:14px;font-weight:600;cursor:pointer;padding:0 10px}
 .sk-pages button.on{background:#ff5a5f;color:#fff}
 .sk-empty{margin:40px 24px;text-align:center;color:#8b90a0;font-size:14px;line-height:1.6}
 .sk-nav{position:fixed;left:0;right:0;bottom:0;z-index:4;display:flex;align-items:center;justify-content:space-around;height:calc(74px + env(safe-area-inset-bottom));padding:0 6px env(safe-area-inset-bottom);background:#15171d;border-radius:24px 24px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.4)}
 .sk-nav button{flex:1;min-width:0;height:64px;border:0;background:none;color:#b9bec9;font-size:12px;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;cursor:pointer;padding:0}
 .sk-nav button svg{width:24px;height:24px}
 .sk-nav button.on{color:#fff}
 .sk-nav .home{flex:none;width:64px;height:64px;border-radius:50%;background:#fff;color:#111;margin:0 4px;transform:translateY(-14px);box-shadow:0 6px 22px rgba(0,0,0,.45)}
 .sk-nav .home svg{width:28px;height:28px;fill:#111;stroke:none}
 .sk-hero{position:relative;padding:16px 18px 4px;text-align:center;overflow:hidden}
 .sk-hero .bg{position:absolute;inset:-60px;background-size:cover;background-position:center;filter:blur(42px) brightness(.5) saturate(1.2);transform:scale(1.1)}
 .sk-hero .fade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(17,19,24,.05) 0%,rgba(17,19,24,.55) 55%,#111318 100%)}
 .sk-hero>.in{position:relative}
 .sk-hcv{width:min(50vw,230px);aspect-ratio:3/4;margin:4px auto 18px;border-radius:22px;overflow:hidden;box-shadow:0 18px 44px rgba(0,0,0,.6);background:#232733}
 .sk-badges,.sk-tags{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-bottom:14px}
 .sk-badge{height:34px;padding:0 15px;border-radius:999px;background:rgba(255,255,255,.13);font-size:15px;font-weight:700;display:inline-flex;align-items:center;gap:7px}
 .sk-badge.hot{background:#ff5a5f;color:#fff}.sk-badge.hot::before{content:"";width:8px;height:8px;border-radius:50%;background:#fff}
 .sk-title{font-size:30px;font-weight:800;letter-spacing:-.03em;line-height:1.2;word-break:keep-all;margin:2px 0 10px}
 .sk-author{font-size:15px;color:#cfd3dc;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.35);margin-bottom:16px;word-break:keep-all}
 .sk-tag{padding:8px 13px;border-radius:12px;background:rgba(255,255,255,.09);font-size:14px;font-weight:700;color:#e3e6ec}
 .sk-desc{font-size:15px;line-height:1.65;color:#c9cdd6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:0 4px;word-break:keep-all;white-space:pre-line}
 .sk-desc.open{display:block}
 .sk-dmore{margin:14px auto 0;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 18px;border-radius:999px;border:0;background:rgba(255,255,255,.1);color:#e3e6ec;font-size:14px;font-weight:700;cursor:pointer}
 .sk-dmore svg{width:16px;height:16px}
 .sk-stats{display:flex;gap:10px;margin:20px 14px 0}
 .sk-stat{flex:1;min-width:0;background:#1f232c;border-radius:18px;padding:15px 6px;text-align:center}
 .sk-stat b{display:block;font-size:22px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sk-stat span{display:block;font-size:13px;color:#8b90a0;margin-top:4px}
 .sk-btns{display:flex;flex-direction:column;gap:10px;margin:14px 14px 0}
 .sk-btn{height:56px;border-radius:18px;border:0;background:#1f232c;color:#fff;font-size:17px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:9px;cursor:pointer;position:relative;width:100%}
 .sk-btn.pri{background:#ff5a5f}.sk-btn svg{width:18px;height:18px}.sk-btn.pri svg,.sk-btn .fill{fill:currentColor;stroke:none}
 .sk-btn .n{position:absolute;right:12px;height:30px;padding:0 11px;border-radius:10px;background:rgba(0,0,0,.2);font-size:14px;font-weight:700;display:inline-flex;align-items:center}
 .sk-eph{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:28px 16px 12px}
 .sk-eph .t{font-size:22px;font-weight:800;white-space:nowrap}.sk-eph .t small{font-size:15px;color:#8b90a0;font-weight:600;margin-left:6px}
 .sk-seg{display:flex;background:#1a1d24;border-radius:14px;padding:3px;border:1px solid rgba(255,255,255,.07);flex:none}
 .sk-seg button{border:0;background:none;color:#9aa0ae;font-size:14px;font-weight:700;height:34px;padding:0 13px;border-radius:11px;cursor:pointer}
 .sk-seg button.on{background:#ff5a5f;color:#fff}
 .sk-eps{margin:0 12px;background:#181b22;border-radius:20px;overflow:hidden}
 .sk-ep{display:flex;align-items:center;gap:14px;width:100%;padding:12px 14px 12px 13px;border:0;border-bottom:1px solid rgba(255,255,255,.05);border-left:3px solid transparent;background:none;color:inherit;text-align:left;cursor:pointer}
 .sk-ep:last-child{border-bottom:0}.sk-ep.read{border-left-color:#22c55e}.sk-ep.last{background:rgba(255,90,95,.08)}
 .sk-ept{position:relative;width:66px;height:66px;flex:none;border-radius:13px;overflow:hidden;background:#232733}
 .sk-ept span{position:absolute;inset:0;display:grid;place-items:center;font-size:18px;font-weight:800;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.85);background:rgba(0,0,0,.28)}
 .sk-epx{flex:1;min-width:0}.sk-epx .a{font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-epx .b{font-size:13px;color:#8b90a0;margin-top:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .sk-epx .p{display:inline-block;margin-left:6px;height:20px;line-height:20px;padding:0 8px;border-radius:10px;background:#ff5a5f;color:#fff;font-size:11px;font-weight:700}
 .sk-chev{color:#6b7080;font-size:20px;flex:none}
 .sk-moreeps{display:block;width:calc(100% - 24px);margin:10px 12px 0;height:50px;border-radius:16px;border:0;background:#1f232c;color:#dfe2ea;font-size:15px;font-weight:700;cursor:pointer}

 /* 5.31.0: Apple style, coloured by what is open. The page is near black with the open work's colour (its cover, or the first
    cover on a list page) glowing softly from the top, as on Apple's and YouTube's account pages; the cover itself, blurred, gives
    the glow its texture. That colour also tints the main buttons, links and the current choice (--tint). Plain, borderless
    surfaces; glass only on what floats (the top bar once scrolled, the tab bar, the round buttons); 설정 > 유리 투명도 still applies. */
 .sk{--c:var(--clarity-clear,.72);--glow:78 84 120;--tint:rgb(205 208 240);--tint-ink:rgb(205 208 240);--on-tint:#121217;--ink2:rgb(235 235 245/.6);--ink3:rgb(235 235 245/.36);--card:rgb(255 255 255/.065);--card2:rgb(255 255 255/.11);--sep:rgb(255 255 255/.08);--blur:blur(calc(28px - 10px*var(--c))) saturate(180%);background:#09090b;color:#f5f5f7;letter-spacing:-.015em}
 .sk-amb{position:absolute;left:-25%;right:-25%;top:-18%;height:86vh;background:#09090b center 25%/cover no-repeat;filter:blur(90px) saturate(1.6);opacity:.42;-webkit-mask-image:linear-gradient(180deg,#000 0%,rgb(0 0 0/.5) 48%,transparent 100%);mask-image:linear-gradient(180deg,#000 0%,rgb(0 0 0/.5) 48%,transparent 100%);transform:translateZ(0);transition:opacity .8s ease}
 .sk-amb2{position:absolute;inset:0;background:radial-gradient(140% 60% at 10% -6%,rgb(var(--glow)/.7) 0%,rgb(var(--glow)/.3) 40%,rgb(var(--glow)/0) 72%),radial-gradient(90% 40% at 100% 0%,rgb(var(--glow)/.28),transparent 70%),linear-gradient(180deg,rgb(9 9 11/0) 35%,rgb(9 9 11/.92) 82%);opacity:0;transition:opacity .9s ease}
 .sk-amb2.on{opacity:1}
 .sk-scroll{padding-bottom:calc(112px + env(safe-area-inset-bottom))}
 .sk-top{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;padding-bottom:6px;transition:background .3s ease}
 .sk-top.scr{background:rgb(9 9 11/.52);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);box-shadow:0 .5px 0 var(--sep)}
 .sk-logo{font-size:24px;font-weight:800;letter-spacing:-.04em}.sk-logo i{background:var(--tint)}
 .sk-ib,.sk-orig{background:rgb(255 255 255/.1);border:0;box-shadow:none;-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);color:#fff}
 .sk-ib{width:40px;height:40px}.sk-orig{height:40px;border-radius:20px;padding:0 16px;font-size:15px;font-weight:600;color:#f5f5f7}
 .sk-tabs{margin:8px 0 0;padding:3px;gap:2px;border:0;border-radius:999px;background:rgb(255 255 255/.07);box-shadow:none}
 .sk-tab{padding:9px 14px;font-size:15px;font-weight:600;border:0;border-radius:999px;color:var(--ink2);transition:background .25s,color .25s}
 .sk-tab.on{color:#fff;background:rgb(255 255 255/.15);box-shadow:none}
 .sk-chips{padding:12px 14px 4px}
 .sk-chip,.sk-f,.sk-pages button,.sk-dmore,.sk-tag,.sk-badge,.sk-moreeps{background:var(--card2);border:0;box-shadow:none;color:#f2f2f7;font-weight:600}
 .sk-chip.on,.sk-f.on,.sk-pages button.on{background:var(--tint);color:var(--on-tint)}
 .sk-sort,.sk-seg{background:var(--card);border:0;box-shadow:none;border-radius:999px}.sk-sort button,.sk-seg button{border-radius:999px;color:var(--ink2)}
 .sk-sort button.on,.sk-seg button.on{background:rgb(255 255 255/.15);color:#fff;box-shadow:none}
 .sk-search input{background:var(--card2);border:0;border-radius:999px;box-shadow:none}.sk-search button{border-radius:999px;background:var(--tint);color:var(--on-tint)}
 .sk-sec{background:transparent;border:0;box-shadow:none}
 .sk-cont,.sk-fp,.sk-rb,.sk-eps,.sk-li,.sk-stat{background:var(--card);border:0;box-shadow:none}
 .sk-cont,.sk-fp,.sk-rb{border-radius:26px}.sk-eps{border-radius:24px;overflow:hidden}.sk-stat{border-radius:20px}.sk-li{border-radius:20px}
 .sk-fp .sk-fg{border-top-color:var(--sep)}.sk-f{border-radius:999px}
 .sk-sh .t{border-left:0;padding-left:2px;font-size:22px;font-weight:700;letter-spacing:-.03em}
 .sk-more{background:none;border:0;box-shadow:none;color:var(--tint-ink);font-size:15px;font-weight:600;padding:6px 2px}
 .sk-card{background:transparent;border:0;box-shadow:none;border-radius:0;overflow:visible}
 .sk-cv{border-radius:14px;background:rgb(255 255 255/.06);box-shadow:0 8px 22px rgb(0 0 0/.32),0 0 0 .5px rgb(255 255 255/.08) inset}
 .sk-cb{padding:9px 2px 2px}.sk-card .sk-ct{min-height:0}.sk-card .sk-cf{margin-top:5px;padding-top:0;justify-content:flex-start;gap:8px}.sk-card .sk-cs{margin-top:2px}.sk-ct{font-size:14px;font-weight:600;letter-spacing:-.02em}
 .sk-cf b{color:var(--tint-ink)}.sk-cs,.sk-cf,.sk-eph .t small,.sk-epx .b,.sk-stat span,.sk-crumb,.sk-fl,.sk-cont .e{color:var(--ink2)}.sk-chev{color:var(--ink3)}
 .sk-btn.pri,.sk-apply,.sk-go,.sk-badge.hot{background:var(--tint);border:0;box-shadow:none;color:var(--on-tint)}
 .sk-go svg{fill:var(--on-tint)}
 .sk-btn{border-radius:999px;height:52px;background:var(--card2);border:0;box-shadow:none;color:#f5f5f7;font-weight:600}.sk-btn .n{border-radius:999px;background:rgb(0 0 0/.14)}
 .sk-btn,.sk-chip,.sk-f,.sk-go,.sk-more,.sk-cf b,.sk-tab,.sk-pages button,.sk-badge,.sk-logo i,.sk-search button,.sk-apply{transition:background-color .5s ease,color .5s ease,transform .22s cubic-bezier(.3,1.5,.5,1)}
 .sk-bar2{background:rgb(255 255 255/.12)}.sk-bar2 b,.sk-epx .p{background:var(--tint);color:var(--on-tint)}.sk-cnt b{color:var(--tint-ink)}
 .sk-ep{border-bottom-color:var(--sep)}.sk-ep.read{border-left-color:#30d158}.sk-ep.last{background:rgb(var(--glow)/.22)}.sk-ept{border-radius:12px}
 .sk-hero .bg{display:none}.sk-hero .fade{display:none}
 .sk-hcv{border-radius:20px;box-shadow:0 26px 60px rgb(0 0 0/.55),0 0 0 .5px rgb(255 255 255/.12)}
 .sk-pt{font-size:34px;font-weight:800;letter-spacing:-.04em}
 .sk-nav{left:14px;right:14px;bottom:calc(8px + env(safe-area-inset-bottom));height:64px;padding:5px;border-radius:999px;background:rgb(26 26 30/calc(.94 - .24*var(--c)));-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);border:0;box-shadow:0 0 0 .5px rgb(255 255 255/.12) inset,0 12px 36px rgb(0 0 0/.5);justify-content:space-between;gap:2px}
 .sk-nav button{height:54px;border-radius:999px;gap:3px;font-size:10.5px;font-weight:600;color:var(--ink2);transition:background .25s,color .25s}
 .sk-nav button svg{width:23px;height:23px}
 .sk-nav button.on,.sk-nav .home.on{color:var(--tint-ink);background:rgb(255 255 255/.1);box-shadow:none}
 .sk-nav .home{flex:1;width:auto;height:54px;background:none;color:var(--ink2);margin:0;transform:none;box-shadow:none}.sk-nav .home svg{width:23px;height:23px;fill:none;stroke:currentColor}
 .sk-fab{width:44px;height:44px;right:16px;background:rgb(40 40 46/.6);border:0;box-shadow:0 0 0 .5px rgb(255 255 255/.12) inset,0 8px 22px rgb(0 0 0/.4);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur)}
 .sk-fab svg{width:20px;height:20px}.sk-fab.u{bottom:calc(140px + env(safe-area-inset-bottom))}.sk-fab.d{bottom:calc(86px + env(safe-area-inset-bottom))}
 .sk-up,.sk-19{background:#ff453a}
 .sk-card:active,.sk-li:active,.sk-btn:active,.sk-chip:active,.sk-f:active,.sk-cont:active{transform:scale(.97)}.sk-card,.sk-li,.sk-cont{transition:transform .22s cubic-bezier(.3,1.5,.5,1)}`;
 /* 5.31.0: the colour of a picture, for the glow and the tint. The picture is read small (the page's own <img> when it can be
    read, else fetched, else through the extension); its strongest hue wins over its average, so a cover with a purple dress on
    a grey wall gives purple. Nothing is stored. */
 const tone531=(()=>{const memo=new Map();
  const hsl=(r,g,b)=>{r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,d=M-m;let h=0;const s=d?d/(1-Math.abs(2*l-1)):0;if(d){h=M===r?((g-b)/d)%6:M===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return [h,s,l];};
  const rgb=(h,s,l)=>{const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return [r,g,b].map(v=>Math.round((v+m)*255));};
  const pick=d=>{const W=new Float64Array(24),H=new Float64Array(48),S=new Float64Array(24),L=new Float64Array(24);let grey=0,n=0;
   for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;n++;const [h,s,l]=hsl(d[i],d[i+1],d[i+2]);const w=s*Math.max(0,1-Math.abs(l-.5)*1.7);if(w<.08){grey++;continue;}const k=Math.floor(h/15)%24;W[k]+=w;H[2*k]+=Math.cos(h*Math.PI/180)*w;H[2*k+1]+=Math.sin(h*Math.PI/180)*w;S[k]+=s*w;L[k]+=l*w;}
   if(!n)return null;let best=-1,bw=0;for(let k=0;k<24;k++){const w=W[k]+.5*(W[(k+23)%24]+W[(k+1)%24]);if(w>bw){bw=w;best=k;}}
   if(best<0||bw/n<.035)return {h:0,s:0};let h=Math.atan2(H[2*best+1],H[2*best])*180/Math.PI;if(h<0)h+=360;return {h,s:Math.min(1,S[best]/W[best])};};
  const css=t=>{if(!t)return null;const g=t.s<.08;const s=g?0:t.s;const glow=rgb(t.h,g?0:Math.min(.78,Math.max(.4,s)),g?.3:.36),tint=rgb(t.h,g?0:Math.min(.82,Math.max(.5,s)),g?.86:.8);return {glow:glow.join(' '),tint:`rgb(${tint.join(' ')})`};};
  const read=async(src,img)=>{const cv=document.createElement('canvas');cv.width=cv.height=28;const cx=cv.getContext('2d',{willReadFrequently:true});const grab=b=>{cx.clearRect(0,0,28,28);cx.drawImage(b,0,0,28,28);return cx.getImageData(0,0,28,28).data;};
   if(img&&img.complete&&img.naturalWidth)try{return grab(img);}catch{}
   let blob=null;try{const r=await fetch(src,{credentials:'include',cache:'force-cache'});if(r.ok)blob=await r.blob();}catch{}
   if(!blob&&typeof ClarityAPI!=='undefined')try{let q=await ClarityAPI.send({type:'clarity40-fetch',url:src},8000);if(q?.ok&&!q.data&&q.token&&q.parts<=8){const parts=[];for(let k=0;k<q.parts;k++){const c=await ClarityAPI.send({type:'clarity40-chunk',token:q.token,index:k},4000);if(!c?.ok)throw 0;parts.push(c.data);}ClarityAPI.send({type:'clarity40-release',token:q.token},1000).catch(()=>{});q={ok:true,data:parts.join('')};}if(q?.ok&&q.data){const bin=atob(q.data),a=new Uint8Array(bin.length);for(let i=0;i<a.length;i++)a[i]=bin.charCodeAt(i);blob=new Blob([a]);}}catch{}
   if(!blob)return null;const bm=await createImageBitmap(blob);try{return grab(bm);}finally{bm.close?.();}};
  return (src,img)=>{if(!src)return Promise.resolve(null);let abs;try{abs=new URL(src,location.href).href;}catch{return Promise.resolve(null);}if(!memo.has(abs))memo.set(abs,read(abs,img).then(d=>css(d&&pick(d))).catch(()=>null));return memo.get(abs);};})();
 const SKI={search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',home:'<svg viewBox="0 0 24 24"><path d="M3 11.5L12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  pic:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',book:'<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  doc:'<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',film:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/></svg>',
  dots:'<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/></svg>',play:'<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  read:'<svg viewBox="0 0 24 24"><path d="M4 5h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v14h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4z" class="fill"/></svg>',heart:'<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  heartOn:'<svg viewBox="0 0 24 24"><path class="fill" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',down:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',up:'<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',spark:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg>',
  bmk:'<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',eye:'<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  star:'<svg viewBox="0 0 24 24"><path d="M12 3.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.4l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z"/></svg>',list:'<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  grid:'<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.8 4.1-5.6 7.5-5.6s6.3 1.8 7.5 5.6"/></svg>',check:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.2l2.6 2.6 4.9-5.2"/></svg>',
  homeS:'<svg viewBox="0 0 24 24"><path d="M3.5 11.5L12 4.5l8.5 7M6 10v9.5h4.5v-5h3v5H18V10"/></svg>',abc:'<svg viewBox="0 0 24 24"><path d="M4 18l4-11 4 11M5.5 14h5M14.5 8h5l-5 9h5.5"/></svg>'};
 const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
 const pic=src=>{const i=document.createElement('img');i.alt='';i.decoding='async';i.loading='lazy';i.referrerPolicy='strict-origin-when-cross-origin';if(src)i.src=src;i.onerror=()=>{i.style.visibility='hidden';};return i;};
 function imgSrc(i){const ph=s=>!s||/blank|loading|spacer|placeholder|transparent|1x1|pixel\.|lazy\.(?:gif|png)/i.test(s)||(/^data:/i.test(s)&&s.length<3000);
  let s=i.currentSrc||i.getAttribute('src')||'';if(ph(s)){s='';for(const k of ['data-original','data-src','data-lazy-src','data-lazy','data-url','data-echo','data-srcset']){const v=(i.getAttribute(k)||'').split(/\s+/)[0];if(v&&!ph(v)){s=v;break;}}}
  if(!s)return '';if(/^data:/i.test(s))return s;try{return new URL(s,location.href).href;}catch{return '';}}
 const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
 function siteName(){const og=clean(document.querySelector('meta[property="og:site_name"]')?.content);if(og&&og.length<=16)return og;
  const parts=clean(document.title).split(/\s+[>|\-–:·]\s+/).map(clean).filter(Boolean),short=parts.filter(p=>p.length<=10&&!/\d+\s*(?:화|회)/.test(p));let saved='';try{saved=localStorage.getItem('cq-site-name')||'';}catch{}
  /* the home page's title names the site in its shortest part; other pages name it last ("작품 > 사이트"), and the home page's answer is kept */
  if((location.pathname==='/'||R.landing(location.href))&&parts.length>1&&short.length){const n=[...short].sort((x,y)=>x.length-y.length)[0];try{localStorage.setItem('cq-site-name',n);}catch{}return n;}if(saved&&parts.includes(saved))return saved;
  if(parts.length>1&&short.length)return short[short.length-1];if(saved)return saved;const h=location.hostname.replace(/^www\./,'').split('.')[0].replace(/\d+$/,'');return h?h[0].toUpperCase()+h.slice(1):location.hostname;}
 /* the site's own menu: short same-site links in its header or navigation */
 function siteTabs(){const out=[],seen=new Set(),SKIP=/로그인|로그아웃|회원|가입|검색|login|logout|join|마이|설정|북마크|알림|공지|문의|이벤트|출석|포인트|쪽지|고객|광고|제휴|텔레그램|트위터|디스코드|접속|주소/i;
  for(const a of document.querySelectorAll('header a[href],nav a[href],[class*="nav" i] a[href],[class*="menu" i] a[href],[class*="gnb" i] a[href],[id*="nav" i] a[href],[id*="menu" i] a[href],[class*="tab" i] a[href]')){
   if(a.closest('[data-cq-host],[data-clarity-ad],[data-clarity-adgap],footer'))continue;let u;try{u=new URL(a.href);}catch{continue;}if(u.origin!==location.origin||/^(?:#|javascript:)/i.test(a.getAttribute('href')||''))continue;
   const t=clean(a.textContent);if(!t||t.length>6||!/[가-힣A-Za-z]/.test(t)||SKIP.test(t)||seen.has(t))continue;seen.add(t);out.push({t,href:u.href,u});if(out.length>=12)break;}
  /* 5.32.3: 일반웹툰 next to 웹툰 (일반만화 next to 만화) opens the same works: one tab, the shorter name */
  for(const x of [...out]){const m=/^일반\s*(.+)$/.exec(x.t);if(m&&out.some(y=>y!==x&&y.t===m[1]))out.splice(out.indexOf(x),1);}
  let best=-1,bl=-1;const here=new URL(location.href);out.forEach((x,i)=>{let l=-1;if(x.u.pathname===here.pathname&&x.u.search===here.search)l=1e4;else if(x.u.pathname!=='/'&&(here.pathname+'/').startsWith(x.u.pathname.replace(/\/?$/,'/')))l=x.u.pathname.length+(x.u.search&&here.search.includes(x.u.search.slice(1))?100:0);if(l>bl){bl=l;best=i;}});
  out.forEach((x,i)=>{x.on=i===best&&bl>0;});return out;}
 /* the current menu's own sub-menu (일반웹툰 / 성인웹툰 / 완결웹툰 and the like): short same-site links under its address */
 function subTabs(cur){const out=[],seen=new Set(),base=cur.u.pathname.replace(/\/$/,''),here=new URL(location.href);if(!base)return out;
  for(const a of document.querySelectorAll('a[href]')){if(a.closest('[data-cq-host],footer'))continue;let u;try{u=new URL(a.href);}catch{continue;}if(u.origin!==location.origin||u.href===cur.u.href)continue;
   if(!(u.pathname.replace(/\/$/,'')===base&&u.search)&&!(u.pathname.startsWith(base+'/')&&!/\d/.test(u.pathname.slice(base.length))))continue;
   const t=clean(a.textContent);if(!t||t.length>8||!/[가-힣A-Za-z]/.test(t)||seen.has(t)||/^(?:더보기|전체보기|more|다음|이전)$/i.test(t))continue;
   if(a.querySelector('img')||a.closest('[class*="pag" i]'))continue;seen.add(t);out.push({t,href:u.href,on:u.pathname===here.pathname&&u.search===here.search});if(out.length>=10)break;}
  return out.length>=2&&out.length<=10?out:[];}
 const tabIcon2=t=>/^(?:홈|메인|home|main)$/i.test(t)?SKI.homeS:/완결/.test(t)?SKI.check:/웹툰|툰|webtoon|만화|코믹|comic|manga|소설|노벨|novel|애니|anime/i.test(t)?tabIcon(t):'';
 const tabIcon=t=>/웹툰|툰|webtoon/i.test(t)?SKI.pic:/만화|코믹|comic|manga/i.test(t)?SKI.book:/소설|노벨|novel/i.test(t)?SKI.doc:/애니|영상|다시보기|anime/i.test(t)?SKI.film:SKI.dots;
 /* the works a page shows: a same-site link with a cover-shaped picture, and the text around it */
 function workCards(){const out=[],seen=new Map(),vw=innerWidth,big=i=>{const q=i.getBoundingClientRect();return q.width>=40&&q.height>=40;};
  for(const img of document.images){if(img.closest('[data-cq-host],[data-clarity-ad],[data-clarity-adgap],header,footer,nav'))continue;const r=img.getBoundingClientRect();if(r.width<40||r.height<40||r.width>vw*.8)continue;const ar=r.height/r.width;if(ar<.45||ar>2.2)continue;
   let a=img.closest('a[href]'),card=a||img.parentElement;if(!a){for(let p=img.parentElement,k=0;p&&k<3&&!a;p=p.parentElement,k++){const x=p.querySelector('a[href]');if(x){a=x;card=p;}}}
   if(!a||a.closest('[class*="banner" i],[id*="banner" i]'))continue;let u;try{u=new URL(a.href);}catch{continue;}if(u.origin!==location.origin||/^(?:#|javascript:)/i.test(a.getAttribute('href')||'')||R.page(u.href)===R.page(location.href))continue;
   for(let k=0;k<4;k++){const p=card.parentElement;if(!p||p===document.body)break;if([...p.querySelectorAll('img')].filter(big).length>1)break;card=p;}
   /* the same work may be in several sections (latest, popular): once per section */let ks=seen.get(card.parentElement);if(!ks)seen.set(card.parentElement,ks=new Set());const key=R.page(u.href);if(ks.has(key))continue;ks.add(key);
   const lines=String(card.innerText||'').split('\n').map(clean).filter(s=>s&&s.length<=60),BADGE=/^(?:UP|NEW|N|HOT|19|18|성인|완결|휴재|\d{1,2})$/i;
   const tEl=card.querySelector('[class*="title" i],[class*="subject" i],[class*="name" i],h3,h4,h5,strong');let title=clean(tEl?.innerText);
   if(!title||title.length>60||BADGE.test(title))title=lines.filter(s=>/[가-힣A-Za-z]/.test(s)&&!BADGE.test(s)).sort((x,y)=>y.length-x.length)[0]||clean(img.alt)||clean(a.title);
   out.push({a,url:u.href,card,img,src:imgSrc(img),title:title.slice(0,60),...cardInfo(card,img,title,lines,BADGE)});}
  return out;}
 function headingOf(box){let t='',more='';const ok=s=>s&&s.length>=2&&s.length<=30&&/[가-힣A-Za-z]/.test(s)&&!/[{};]|^[a-z-]+\s*:\s*\S/i.test(s)&&!/^(?:더보기|전체보기|more)$/i.test(s)&&!/^(?:총|전체|검색\s*결과)?\s*:?\s*[\d,]+\s*(?:개|건|작품|편)$/.test(s);
  const H='h1,h2,h3,h4,h5,[class*="title" i],[class*="head" i],[class*="tit" i],[class*="caption" i]';
  for(let n=box,k=0;n&&k<4&&!t&&n!==document.body;n=n.parentElement,k++){let p=n.previousElementSibling;for(let j=0;p&&j<3&&!t;j++,p=p.previousElementSibling){
    if([...p.querySelectorAll('img')].some(i=>i.getBoundingClientRect().width>=60))break;/* a row of menu links is not a heading */if(p.closest('nav,header')||[...p.querySelectorAll('a[href]')].filter(a=>!/더보기|전체|more|›|»|>|\+/i.test(clean(a.textContent))).length>=2||['fixed','sticky'].includes(getComputedStyle(p).position))continue;/* 5.32.2: a <style> or <script> next to a section is not its heading (its innerText is its CSS: 'padding-bottom: 2px;') */if(/^(?:STYLE|SCRIPT|TEMPLATE|NOSCRIPT|LINK|META|svg)$/i.test(p.tagName)||getComputedStyle(p).display==='none')continue;const h=p.matches(H)?p:p.querySelector(H)||p;const s=String(h.innerText||'').split('\n').map(clean).filter(ok)[0]||'';
    if(s){t=s;const m=[...p.querySelectorAll('a[href]')].find(a=>/더보기|전체|more|›|»|>|\+/i.test(clean(a.textContent)||a.title||''));if(m)more=m.href;}}}
  return {t,more};}
 function sections(){const cards=workCards();if(cards.length<4)return [];const group=f=>{const m=new Map();for(const c of cards){const p=f(c);if(p)m.set(p,(m.get(p)||[]).concat(c));}return [...m.entries()].filter(([,v])=>v.length>=3).map(([box,cards])=>({box,cards}));};
  let secs=group(c=>c.card.parentElement);if(secs.reduce((n,s)=>n+s.cards.length,0)<cards.length*.5)secs=group(c=>c.card.parentElement?.parentElement);
  secs.sort((x,y)=>x.box.compareDocumentPosition(y.box)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);for(const s of secs)Object.assign(s,headingOf(s.box));return secs;}
 function pager(){const box=[...document.querySelectorAll('[class*="pag" i],[id*="pag" i]')].filter(b=>!b.closest('[data-cq-host]')).find(b=>[...b.querySelectorAll('a[href]')].filter(a=>/^\d+$/.test(clean(a.textContent))).length>=2);if(!box)return [];
  const out=[],seen=new Set();for(const e of box.querySelectorAll('a[href],strong,b,span,li.active,.active,[aria-current]')){if(e.querySelector('a,strong,b,span'))continue;const t=clean(e.textContent);if(!t||t.length>4)continue;const href=e.closest('a[href]')?.href||'';const k=t+'|'+href;if(seen.has(k))continue;seen.add(k);
   out.push({t,href,on:!href||!!e.closest('.active,.on,.current,[aria-current]')});}return out.filter(x=>x.href||/^\d+$/.test(x.t));}
 function searchFormEl(){return [...document.querySelectorAll('form')].find(f=>!f.closest('[data-cq-host]')&&f.querySelector('input[type=search],input[name=stx],input[name=q],input[name=keyword],input[name=search],input[name=sch],input[type=text]'));}
 /* 5.29.0: what a work's card tells besides its title: the latest episode, the date, a rating, UP (updated lately) and 19 marks, and its genres */
 const EPR=/(?:^|[^\d.])(\d{1,4})\s*(?:화|회)(?![가-힣])/,DTR=/(\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}|\d{2}[.\-/]\d{1,2}[.\-/]\d{1,2}|(?<![\d.])\d{1,2}[.\-/]\d{1,2}(?![\d.])|\d+\s*(?:초|분|시간|일|주)\s*전|방금|오늘|어제)/,
  RTR=/(?:★|☆|평점|별점)\s*[:：]?\s*(\d(?:\.\d{1,2})?)|(\d\.\d{1,2})\s*(?:점|★)/,GENRE=/판타지|로맨스|액션|무협|드라마|개그|코믹|일상|스릴러|공포|호러|학원|스포츠|미스터리|추리|백합|시대|게임|감성|요리|성인|순정|이세계|회귀|SF|BL|GL/i;
 const pad2=n=>String(+n).padStart(2,'0');
 function fmtDate(s){let m=/^(\d{2,4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/.exec(s);if(m){const y=m[1].length===2?2000+ +m[1]:+m[1];return y===new Date().getFullYear()?pad2(m[2])+'/'+pad2(m[3]):String(y).slice(2)+'.'+pad2(m[2])+'.'+pad2(m[3]);}
  m=/^(\d{1,2})[.\-/](\d{1,2})$/.exec(s);return m?pad2(m[1])+'/'+pad2(m[2]):s;}
 function cardInfo(card,img,title,lines,BADGE){const o={ep:'',date:'',rate:'',up:false,adult:false,genre:'',sub:''},rest=[];
  for(const l of lines){if(l===title)continue;if(/^(?:UP|NEW|N|업)$/i.test(l)){o.up=true;continue;}if(/^(?:19|18|19금|성인)$/.test(l)){o.adult=true;continue;}if(BADGE.test(l))continue;let s=' '+l+' ',m;
   if(!o.rate&&(m=RTR.exec(s))){o.rate=m[1]||m[2];s=s.replace(m[0],' ');}if(!o.date&&(m=DTR.exec(s))){o.date=fmtDate(m[1]);s=s.replace(m[1],' ');}
   if(!o.ep&&!title.includes(l)&&(m=EPR.exec(s))){o.ep=m[1];s=s.replace(m[0],' ');}s=clean(s.replace(/(?:조회|추천|평점|별점|업데이트|최신|화)\s*[:：]?\s*$/,'')).replace(/^[·|,\/\-:\s]+|[·|,\/\-:\s]+$/g,'');
   if(s&&s.length<=30&&!title.includes(s)&&/[가-힣A-Za-z]/.test(s))rest.push(s);}
  o.genre=rest.find(s=>/[\/,·]/.test(s)||GENRE.test(s))||'';o.sub=rest.filter(s=>s!==o.genre).slice(0,2).join(' · ');
  if(/(?:초|분|시간)\s*전|방금|오늘/.test(o.date))o.up=true;
  const mark=re=>[...card.querySelectorAll('*')].some(e=>e!==img&&(re.test(e.getAttribute('class')||'')&&clean(e.textContent).length<=4||e.tagName==='IMG'&&re.test((e.getAttribute('src')||'').split('/').pop())));
  if(!o.up)o.up=mark(/(?:^|[-_\s.])(?:up|new|updated?)(?:$|[-_\s.])/i);if(!o.adult)o.adult=mark(/(?:^|[-_\s.])(?:19|adult)(?:$|[-_\s.])/i);
  return o;}
 /* 5.29.0: the site's own filters (분류, 요일, 장르, 초성...) and sort order (최신, 인기, 조회, 평점...) on a category page: short links, buttons
    or choices in a row, named by the text before them or by the address they change. Each choice does what the site's own one does. */
 const SORTW=/^(?:최신|최신순|최근|신작|업데이트|업데이트순|인기|인기순|조회|조회순|조회수|추천|추천순|평점|평점순|별점|별점순|이름|이름순|제목|제목순|가나다|가나다순|화수|화수순|회차|회차순|북마크|북마크순|등록|등록순|등록일|댓글|댓글순|좋아요|좋아요순)$/;
 const KEYL={toon:'분류',type:'분류',cate:'분류',category:'분류',ca:'분류',sca:'분류',ca_name:'분류',publish:'발행',pub:'발행',tag:'장르',tags:'장르',genre:'장르',jaum:'초성',initial:'초성',day:'요일',week:'요일',yoil:'요일',status:'상태',state:'상태',sst:'정렬',sort:'정렬',order:'정렬',orderby:'정렬',sod:'정렬'};
 const ACT=/(?:^|[-_\s])(?:active|on|selected|current|checked|sel)(?:$|[-_\s])/i;
 function isOn(it,g){if(it.all)return !new URL(location.href).searchParams.get(g.key);if(it.sel)return it.sel.value===it.val;const e=it.e;
  const inp=e.tagName==='LABEL'?(e.control||e.querySelector('input')):e.tagName==='INPUT'?e:null;if(inp&&/radio|checkbox/i.test(inp.type))return inp.checked;
  for(let n=e;n&&n!==g.box;n=n.parentElement)if(ACT.test(n.getAttribute('class')||'')||['true','page'].includes(n.getAttribute('aria-current'))||n.getAttribute('aria-selected')==='true'||n.getAttribute('aria-pressed')==='true')return true;
  if(it.href){const u=new URL(it.href),h=new URL(location.href);return g.key?u.searchParams.get(g.key)===h.searchParams.get(g.key):u.pathname===h.pathname&&u.search===h.search;}return false;}
 function labelOf(box,texts){const ok=s=>s&&s.length<=8&&/[가-힣A-Za-z]/.test(s)&&!texts.includes(s);
  const lead=clean([...box.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ')).replace(/[:：]/g,'').trim();if(ok(lead))return lead;
  for(const n of box.children){const s=clean(n.textContent).replace(/[:：]$/,'');if(texts.some(t=>s.includes(t)))break;if(ok(s))return s;}
  for(let b=box,k=0;b&&k<3&&b!==document.body;b=b.parentElement,k++){const p=b.previousElementSibling;if(p&&!p.querySelector('a[href],button,img,input,select')){const s=clean(p.textContent).replace(/[:：]$/,'');if(ok(s))return s;}if(p)break;}return '';}
 function filterGroups(cards,tabs){const used=new Set(tabs.map(t=>t.href)),tabT=new Set(tabs.map(t=>t.t)),byBox=new Map(),inCard=e=>cards.some(c=>c.card.contains(e));
  const BAD='[data-cq-host],[data-clarity-ad],[data-clarity-adgap],header,footer,[class*="pag" i],[id*="pag" i]';
  for(const e of document.querySelectorAll('a,button,label,[role=tab],[role=button]')){if(e.closest(BAD)||e.querySelector('a,button,label')||e.closest('a,button,label')!==e)continue;
   const t=clean(e.textContent).replace(/^[✓✔×✕]\s*/,'');if(!t||t.length>10||/^\d+$/.test(t)||!/[가-힣ㄱ-ㅎA-Za-z]/.test(t)||/^(?:더보기|전체보기|more|다음|이전|검색|로그인|로그아웃|닫기|확인|취소|적용|초기화|리셋|맨위로|top)$/i.test(t))continue;
   if([...e.querySelectorAll('img')].some(i=>i.getBoundingClientRect().width>30))continue;let href='';
   if(e.tagName==='A'){const h=e.getAttribute('href')||'';if(h&&!/^(?:#|javascript:)/i.test(h)){let u;try{u=new URL(e.href);}catch{continue;}if(u.origin!==location.origin||used.has(u.href))continue;href=u.href;}}
   if(inCard(e))continue;let box=e.parentElement;while(box&&box!==document.body&&box.children.length===1)box=box.parentElement;if(!box)continue;
   const form=e.closest('form');byBox.set(box,(byBox.get(box)||[]).concat({e,t,href,form:href?null:form}));}
  for(const sel of document.querySelectorAll('select')){if(sel.closest(BAD)||sel.options.length<3||sel.options.length>40)continue;const items=[...sel.options].map(o=>({sel,val:o.value,t:clean(o.textContent),form:sel.form})).filter(x=>x.t&&x.t.length<=12);if(items.length>=3)byBox.set(sel,items.map(x=>({...x,e:sel})));}
  const out=[],seenT=new Set();
  for(const [box,raw] of byBox){const items=[],ts=new Set();for(const x of raw)if(!ts.has(x.t)){ts.add(x.t);items.push(x);}if(items.length<3||items.length>60)continue;
   if(items.filter(x=>tabT.has(x.t)||used.has(x.href)).length>=items.length*.5||cards.some(c=>box.contains(c.card)))continue;const texts=items.map(x=>x.t),sig=texts.join('|');if(seenT.has(sig))continue;seenT.add(sig);
   let key='';const hs=items.filter(x=>x.href).map(x=>new URL(x.href));if(hs.length===items.length){const ks=new Set(hs.flatMap(u=>[...u.searchParams.keys()]));const diff=[...ks].filter(k=>new Set(hs.map(u=>u.searchParams.get(k))).size>1&&!/^(?:page|p|pg|sod)$/i.test(k));if(diff.length===1)key=diff[0];}
   const box0=items[0].sel||box;let label=items[0].sel?(clean(items[0].sel.getAttribute('aria-label')||items[0].sel.title)||labelOf(items[0].sel.parentElement,texts)):labelOf(box,texts);
   const sort=/정렬|순서|sort/i.test(label)||/^(?:sst|sort|order|orderby)$/i.test(key)||items.filter(x=>SORTW.test(x.t)).length>=Math.max(2,items.length*.6);
   if(!label)label=KEYL[key.toLowerCase()]||(items.filter(x=>/^[월화수목금토일]$|^(?:월|화|수|목|금|토|일)요일$/.test(x.t)).length>=5?'요일':items.filter(x=>/^[ㄱ-ㅎ]$/.test(x.t)).length>=8?'초성':items.filter(x=>GENRE.test(x.t)).length>=items.length*.5?'장르':sort?'정렬':'');
   if(!label&&!key&&!sort)continue;const g={box:box0,items,key,label,sort};
   if(key&&!sort&&!items.some(x=>/^(?:전체|all)$/i.test(x.t))){const u=new URL(location.href);u.searchParams.delete(key);for(const k of ['page','p','pg'])u.searchParams.delete(k);items.unshift({t:'전체',href:u.href,all:true,e:box});}
   for(const x of items)x.on=isOn(x,g);out.push(g);if(out.length>=8)break;}
  return out;}
 function fireItem(it,stay){if(it.href){location.href=it.href;return;}const u=location.href;
  if(it.sel){it.sel.value=it.val;for(const t of ['input','change'])it.sel.dispatchEvent(new Event(t,{bubbles:true}));}else it.e.click();
  setTimeout(()=>{if(location.href===u&&on&&mode==='browse')stay();},700);}
 function skRedo(){if(!on||mode!=='browse')return;style?.remove();host?.remove();host=root=style=null;const s=sections();if(s.length)browse(s);else off();}
 function filterPanel(groups){const fp=mk('div','sk-fp'),hd=mk('button','sk-fph'),body=mk('div','sk-fpb'),chips=[];hd.type='button';
  const act=groups.flatMap(g=>g.items.filter(i=>i.on&&!i.all&&!/^전체$/.test(i.t)).map(i=>i.t));const c=mk('span','c');c.innerHTML=SKI.down;hd.append(mk('span','t','필터'),mk('span','a',act.join(' · ')),c);
  let closed=false;try{closed=localStorage.getItem('cq-sk-fp')==='0';}catch{}fp.classList.toggle('closed',closed);hd.onclick=()=>{closed=!closed;fp.classList.toggle('closed',closed);try{localStorage.setItem('cq-sk-fp',closed?'0':'1');}catch{}};
  const apply=mk('button','sk-apply','적용');apply.type='button';apply.hidden=true;apply.onclick=()=>{const f=chips.map(x=>x[0].form).find(Boolean);if(f){if(f.requestSubmit)f.requestSubmit();else f.submit();}};
  /* choices inside a form wait for 적용 (the site's own submit); others act at once */
  const stay=()=>{if(chips.some(x=>x[0].form)){for(const [i,b,g] of chips){i.on=isOn(i,g);b.classList.toggle('on',i.on);}apply.hidden=false;}else skRedo();};
  for(const g of groups){const gr=mk('div','sk-fg');if(g.label)gr.append(mk('div','sk-fl',g.label));/* a long row (genres, 초성) scrolls sideways so the works stay near the top */const w=mk('div',g.items.length<=4&&g.items.every(x=>x.t.length<=6)?'sk-fbig':g.items.length>9?'sk-fs':'sk-fw');
   for(const it of g.items){const b=mk('button','sk-f'+(it.on?' on':''),it.t);b.type='button';b.onclick=()=>fireItem(it,stay);chips.push([it,b,g]);w.append(b);}gr.append(w);body.append(gr);}
  body.append(apply);fp.append(hd,body);return fp;}
 const sortIcon=t=>/최신|최근|업데이트/.test(t)?SKI.clock:/신작|등록/.test(t)?SKI.spark:/북마크/.test(t)?SKI.bmk:/조회|인기/.test(t)?SKI.eye:/평점|별점|추천|좋아요/.test(t)?SKI.star:/화수|회차/.test(t)?SKI.list:/이름|제목|가나다/.test(t)?SKI.abc:'';
 function sortBar(g){const w=mk('div','sk-sort');for(const it of g.items){const b=mk('button',it.on?'on':'');b.type='button';b.innerHTML=sortIcon(it.t);b.append(it.t);b.onclick=()=>fireItem(it,skRedo);w.append(b);}requestAnimationFrame(()=>{const o=w.querySelector('.on');if(o)w.scrollLeft=o.offsetLeft-12;});return w;}
 function totalCount(){const re=/(?:총|전체|검색\s*결과)\s*:?\s*([\d,]+)\s*(?:개|건|작품|편)/;for(const e of document.body.getElementsByTagName('*')){if(e.children.length>3||e.closest('[data-cq-host],header,footer,nav,script,style'))continue;const t=clean(e.textContent);if(t.length<40){const m=re.exec(t);if(m)return m[1];}}return '';}
 /* 5.32.2: 원래 화면 keeps the site's own page only for the page it was pressed on (it was the whole site for 5 minutes, so the
    next page opened from a menu or a search came up as the site's own page too) */
 function keepSite596(){try{sessionStorage.setItem('cq-site',JSON.stringify({page:R.page(location.href),at:Date.now()}));}catch{}}
 function siteKept596(){try{const v=JSON.parse(sessionStorage.getItem('cq-site')||'null');if(v&&v.page===R.page(location.href)&&Date.now()-v.at<300000){log596('원래 화면 유지');return true;}}catch{}return false;}
 /* 5.32.2: what the quiet view did on this site in this tab (taps, screens chosen, why it stepped back), for 조용한 화면 진단.
    Kept in this tab's session storage of this same site only: its own addresses (path only), the last 25 lines. */
 function log596(m){try{const k='cq-log',a=JSON.parse(sessionStorage.getItem(k)||'[]');const t=new Date();a.push(`${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}:${String(t.getSeconds()).padStart(2,'0')} ${(location.pathname+location.search).slice(0,60)} ${m}`.slice(0,200));sessionStorage.setItem(k,JSON.stringify(a.slice(-25)));}catch{}}
 const go596=(href,label)=>{let pth=href;try{const u=new URL(href,location.href);pth=u.origin===location.origin?u.pathname+u.search:u.host;}catch{}log596(`누름 ${label} → ${String(pth).slice(0,60)}`);location.href=href;};
 const goSite=()=>{keepSite596();log596('원래 화면 누름');off();};
 /* the frame shared by the browse and work pages: the bar (site name, search, 원래 화면), the site's menu, the bottom bar */
 function skFrame(opt={}){document.documentElement.classList.add('clarity-quiet-home');mount();neutralTab();
  style=document.createElement('style');style.setAttribute('data-cq-style','');style.textContent='html.clarity-quiet-home,html.clarity-quiet-home body{overflow:hidden!important}';document.head.append(style);
  const st=mk('style');st.textContent=SK;root.append(st);const sk=mk('div','sk'),sc=mk('div','sk-scroll'),top=mk('div','sk-top'),amb=mk('div','sk-amb');sk.append(amb,mk('div','sk-amb2'),sc);sc.append(top);
  const amb2=sk.children[1];const ambient=src=>{if(!src){amb2.classList.add('on');return;}if(amb.style.backgroundImage)return;amb.style.backgroundImage=`url("${String(src).replace(/"/g,'%22')}")`;
   const im=[...document.images].find(i=>i.currentSrc===src||i.src===src);tone531(src,im).then(t=>{if(t){sk.style.setProperty('--glow',t.glow);sk.style.setProperty('--tint',t.tint);sk.style.setProperty('--tint-ink',t.tint);sk.dataset.tone=t.glow;}amb2.classList.add('on');});};
  sc.addEventListener('scroll',()=>top.classList.toggle('scr',sc.scrollTop>6),{passive:true});
  const bar=mk('div','sk-bar'),logo=mk('button','sk-logo',siteName());logo.type='button';logo.append(mk('i'));logo.onclick=()=>go596(location.origin+'/','로고');
  const sf=searchFormEl(),sb=mk('button','sk-ib');sb.type='button';sb.setAttribute('aria-label','검색');sb.innerHTML=SKI.search;const orig=mk('button','sk-orig','원래 화면');orig.type='button';orig.onclick=goSite;
  /* 5.29.0: the site's own 로그인 / 마이페이지 */const acct=[...document.querySelectorAll('a[href]')].find(a=>!a.closest('[data-cq-host]')&&/^(?:로그인|마이페이지|내\s*정보|회원\s*정보|my\s*page)$/i.test(clean(a.textContent))&&a.origin===location.origin);
  bar.append(logo);if(sf)bar.append(sb);if(acct){const ub=mk('button','sk-ib');ub.type='button';ub.setAttribute('aria-label',clean(acct.textContent));ub.innerHTML=SKI.user;ub.onclick=()=>go596(acct.href,clean(acct.textContent));bar.append(ub);}bar.append(orig);top.append(bar);
  if(sf){const f=mk('form','sk-search'),inp=mk('input'),go=mk('button',null,'검색');inp.type='search';inp.placeholder='작품 이름';inp.enterKeyHint='search';go.type='submit';f.append(inp,go);top.append(f);
   sb.onclick=()=>{f.classList.toggle('on');log596('검색 칸 '+(f.classList.contains('on')?'열림':'닫힘'));if(f.classList.contains('on'))inp.focus();};
   f.onsubmit=e=>{e.preventDefault();const v=inp.value.trim();if(!v)return;log596('검색 보냄 ('+(sf.getAttribute('action')||'-').slice(0,50)+')');const x=sf.querySelector('input[type=search],input[name=stx],input[name=q],input[name=keyword],input[name=search],input[name=sch],input[type=text]');x.value=v;if(sf.requestSubmit)sf.requestSubmit();else sf.submit();};}
  const tabs=siteTabs();if(tabs.length>=2){const tr=mk('div','sk-tabs');for(const x of tabs){const b=mk('button','sk-tab'+(x.on?' on':''));b.type='button';b.innerHTML=tabIcon2(x.t);b.append(x.t);b.onclick=()=>go596(x.href,'탭 '+x.t);tr.append(b);}top.append(tr);requestAnimationFrame(()=>tr.querySelector('.on')?.scrollIntoView({inline:'center',block:'nearest'}));}
  {const cur=tabs.find(x=>x.on),subs=cur?subTabs(cur):[];/* shown in the filter panel instead */if(opt.skip&&subs.filter(x=>opt.skip.has(x.t)).length>=2)subs.length=0;if(subs.length>=2){const tr=mk('div','sk-chips');for(const x of subs){const b=mk('button','sk-chip'+(x.on?' on':''),x.t);b.type='button';b.onclick=()=>go596(x.href,'분류 '+x.t);tr.append(b);}top.append(tr);}}
  /* 5.30.0: the iOS 27 tab bar: one floating capsule, 홈 first, the site's menus, and 검색 inside the bar */
  const nav=mk('div','sk-nav'),pick=tabs.filter(x=>!/^(?:홈|메인|home|main)$/i.test(x.t)).slice(0,sf?3:4);
  const nb=x=>{const b=mk('button',x.on?'on':'');b.type='button';b.innerHTML=tabIcon(x.t);b.append(mk('span',null,x.t));b.onclick=()=>go596(x.href,'아래 바 '+x.t);return b;};
  const atHome=/^\/(?:index\.\w+|home|main)?\/?$/i.test(location.pathname)&&!location.search;const hb=mk('button','home'+(atHome?' on':''));hb.type='button';hb.setAttribute('aria-label','홈');hb.innerHTML=SKI.homeS;hb.append(mk('span',null,'홈'));hb.onclick=()=>go596(location.origin+'/','아래 바 홈');nav.append(hb);
  pick.forEach(x=>nav.append(nb(x)));if(sf){const sbn=mk('button');sbn.type='button';sbn.innerHTML=SKI.search;sbn.append(mk('span',null,'검색'));sbn.onclick=()=>{log596('아래 바 검색');sc.scrollTo({top:0,behavior:'smooth'});sb.click();};nav.append(sbn);}
  sk.append(nav);
  /* 5.29.0: to the top and to the bottom of a long page */const fu=mk('button','sk-fab u off'),fd=mk('button','sk-fab d off');fu.type=fd.type='button';fu.innerHTML=SKI.up;fd.innerHTML=SKI.down;fu.setAttribute('aria-label','맨 위로');fd.setAttribute('aria-label','맨 아래로');
  fu.onclick=()=>sc.scrollTo({top:0,behavior:'smooth'});fd.onclick=()=>sc.scrollTo({top:sc.scrollHeight,behavior:'smooth'});sk.append(fu,fd);
  const fab=()=>{const long=sc.scrollHeight>sc.clientHeight*2.5;fu.classList.toggle('off',!long||sc.scrollTop<300);fd.classList.toggle('off',!long||sc.scrollHeight-sc.scrollTop-sc.clientHeight<300);};sc.addEventListener('scroll',fab,{passive:true});setTimeout(fab,300);
  root.append(sk);
  // the place in the page is kept when coming back
  const key='cq-sk:'+R.page(location.href);let t=0;sc.addEventListener('scroll',()=>{clearTimeout(t);t=setTimeout(()=>{try{sessionStorage.setItem(key,String(Math.round(sc.scrollTop)));}catch{}},150);},{passive:true});
  const restore=()=>{try{const y=+sessionStorage.getItem(key)||0;if(y)sc.scrollTop=y;}catch{}};
  return {sk,sc,restore,ambient};}
 const openCard=c=>{const h=c.a.getAttribute('href')||'';if(/^javascript:/i.test(h)){log596('작품 누름 (사이트 동작)');c.a.click();}else go596(c.url,'작품');};
 const foot=c=>{if(!c.ep&&!c.date)return null;const f=mk('div','sk-cf');f.append(mk('b',null,c.ep?c.ep+'화':''),mk('span',null,c.date||''));return f;};
 const cardEl=(c,rank)=>{const b=mk('button','sk-card');b.type='button';const cv=mk('div','sk-cv');cv.append(pic(c.src));if(c.up)cv.append(mk('span','sk-up','UP'));if(c.adult)cv.append(mk('span','sk-19','19'));if(c.rate){const r=mk('span','sk-rate');r.append(mk('i',null,'★'),c.rate);cv.append(r);}if(rank)cv.append(mk('span','sk-rank',String(rank)));
  const cb=mk('div','sk-cb');cb.append(mk('div','sk-ct',c.title||'작품'));const g=c.genre||c.sub;if(g)cb.append(mk('div','sk-cs',g));const f=foot(c);if(f)cb.append(f);b.append(cv,cb);b.onclick=()=>openCard(c);return b;};
 const rowEl=c=>{const b=mk('button','sk-li');b.type='button';const t=mk('div','sk-lt');t.append(pic(c.src));if(c.up)t.append(mk('span','sk-up','UP'));const x=mk('div','sk-lx');x.append(mk('div','a',c.title||'작품'));const g=[c.genre||c.sub,c.rate?'★ '+c.rate:''].filter(Boolean).join(' · ');if(g)x.append(mk('div','b',g));const f=foot(c);if(f)x.append(f);b.append(t,x);b.onclick=()=>openCard(c);return b;};
 async function browse(secs){mode='browse';if(siteKept596())return;
  /* 5.29.0: only the site's front page is a home page here; /webtoon and the like are category pages with filters */
  const home=/^\/(?:index\.\w+|home|main)?\/?$/i.test(location.pathname)&&!location.search;const [hist,bms]=home?await Promise.all([R.load(location.origin).catch(()=>({rows:[]})),R.bookmarks().catch(()=>[])]):[{rows:[]},[]];
  /* 5.29.0: a category page: its title, the site's filters, 총 N개 with the sort order, its works as a grid or a list */
  const cat=home?null:(()=>{const cards=secs.flatMap(s=>s.cards),groups=filterGroups(cards,siteTabs());return {groups,skip:new Set(groups.filter(g=>!g.sort).flatMap(g=>g.items.map(x=>x.t)))};})();
  const {sc,restore,ambient}=skFrame(cat?{skip:cat.skip}:{});ambient(secs.flatMap(x=>x.cards).find(c=>c.src)?.src);
  if(cat){const main=secs.reduce((a,b)=>b.cards.length>a.cards.length?b:a),tabs=siteTabs(),cur=tabs.find(x=>x.on),filters=cat.groups.filter(g=>!g.sort),sort=cat.groups.find(g=>g.sort);
   const pickT=filters.flatMap(g=>g.items.filter(x=>x.on&&!x.all&&x.t!=='전체')).map(x=>x.t)[0];const ttl=main.t||pickT||(cur?cur.t:'')||'작품 목록';
   const ph=mk('div','sk-ph'),pl=mk('div');pl.style.cssText='flex:1;min-width:0';if(cur&&cur.t!==ttl)pl.append(mk('div','sk-crumb','홈 › '+cur.t));pl.append(mk('div','sk-pt',ttl));
   let view='grid';try{view=localStorage.getItem('cq-sk-view')||'grid';}catch{}const vt=mk('div','sk-seg sk-vt'),bl=mk('button'),bg=mk('button');bl.type=bg.type='button';bl.innerHTML=SKI.list;bg.innerHTML=SKI.grid;bl.setAttribute('aria-label','목록으로 보기');bg.setAttribute('aria-label','격자로 보기');vt.append(bl,bg);ph.append(pl,vt);sc.append(ph);
   if(filters.length)sc.append(filterPanel(filters));
   const total=totalCount(),rb=mk('div','sk-rb'),cnt=mk('div','sk-cnt');if(total)cnt.append('총 ',mk('b',null,total),'개');else cnt.append('이 페이지 ',mk('b',null,String(main.cards.length)),'개');rb.append(cnt);if(sort)rb.append(sortBar(sort));sc.append(rb);
   const ranked=/랭킹|순위|인기|top|best|베스트/i.test(ttl),box=mk('div');const draw=()=>{box.replaceChildren();box.className=view==='list'?'sk-lst':'sk-grid sk-main';bl.className=view==='list'?'on':'';bg.className=view==='list'?'':'on';main.cards.slice(0,150).forEach((c,i)=>box.append(view==='list'?rowEl(c):cardEl(c,ranked&&i<20?i+1:0)));};
   bl.onclick=()=>{view='list';try{localStorage.setItem('cq-sk-view',view);}catch{}draw();};bg.onclick=()=>{view='grid';try{localStorage.setItem('cq-sk-view',view);}catch{}draw();};draw();sc.append(box);
   secs=secs.filter(s=>s!==main);}
  if(home){const fam=R.family(location.href),mine=bms.filter(b=>b.host===location.hostname||(fam&&b.family===fam)),last=hist.rows?.[0]||null,lastBm=last&&bms.find(b=>b.url===last.url);
   if(last){const t=R.split595?R.split595(last.title||''):{work:last.title,episode:''},pct=Math.round((last.progress||0)*100),b=mk('button','sk-cont');b.type='button';const c=mk('div','c');/* no saved cover: the same work's cover on this page, if it is there */const th=lastBm?.thumb||lastBm?.thumbUrl||secs.flatMap(x=>x.cards).find(x=>t.work&&x.title===t.work)?.src;if(th)c.append(pic(th));
    const x=mk('div');x.style.cssText='flex:1;min-width:0';x.append(mk('div','e','이어서 읽기'),mk('div','w',t.work||'최근 회차'),mk('div','e',(t.episode?t.episode+' · ':'')+pct+'%'));const br=mk('div','sk-bar2'),bi=mk('b');bi.style.width=pct+'%';br.append(bi);x.append(br);
    const g=mk('span','sk-go');g.innerHTML=SKI.play;b.append(c,x,g);b.onclick=async()=>{const bm=lastBm&&lastBm.at>=last.at?lastBm:null;if(bm){const target=await R.bookmarkTarget(bm);await R.setBookmarkPending(bm,target);location.href=target;}else{const p=await R.load(location.origin);p.pending={url:last.url,at:Date.now()};await R.write(location.origin,p);location.href=last.url;}};sc.append(b);}
   if(mine.length){const s=mk('div','sk-sec'),h=mk('div','sk-sh');h.append(mk('div','t','내 북마크'),mk('span','sk-cs',mine.length+'개'));const row=mk('div','sk-row');
    for(const m of mine.slice(0,30)){const pct=Number.isFinite(m.progress)?Math.round(m.progress*100):null;const b=cardEl({a:document.createElement('a'),url:m.url,src:m.thumb||m.thumbUrl||'',title:m.work||m.title,sub:m.episode||''});if(pct!==null)b.querySelector('.sk-cv').append(mk('span','sk-pct',pct+'%'));
     b.onclick=async()=>{const target=await R.bookmarkTarget(m);await R.setBookmarkPending(m,target);location.href=target;};row.append(b);}s.append(h,row);sc.append(s);}}
  const most=cat?Infinity:Math.max(...secs.map(s=>s.cards.length)),pg0=cat?pager():[];
  if(pg0.length>=2){const p=mk('div','sk-pages');for(const x of pg0){const b=mk('button',x.on?'on':'',x.t);b.type='button';if(x.href)b.onclick=()=>{location.href=x.href;};p.append(b);}sc.append(p);}
  for(const s of secs){const sec=mk('div','sk-sec'),h=mk('div','sk-sh');h.append(mk('div','t',s.t||(siteTabs().find(x=>x.on)?.t&&secs.length===1?siteTabs().find(x=>x.on).t+' 작품':'작품 목록')));if(s.more){const m=mk('button','sk-more','전체보기');m.type='button';m.onclick=()=>{location.href=s.more;};h.append(m);}
   const grid=s.cards.length>=9&&s.cards.length===most,ranked=/랭킹|순위|인기|top|best|베스트/i.test(s.t||''),box=mk('div',grid?'sk-grid':'sk-row');s.cards.slice(0,grid?120:30).forEach((c,i)=>box.append(cardEl(c,ranked&&i<20?i+1:0)));sec.append(h,box);sc.append(sec);}
  const pg=cat?[]:pager();if(pg.length>=2){const p=mk('div','sk-pages');for(const x of pg){const b=mk('button',x.on?'on':'',x.t);b.type='button';if(x.href)b.onclick=()=>{location.href=x.href;};p.append(b);}sc.append(p);}
  restore();}
 /* a work's page: its details from the box around the cover, its episodes from the site's list */
 function workMeta(cover,eps){const LBL=/^(작가|글|그림|원작|각색|분류|장르|발행구분|발행|연재|연재요일|요일|상태|추천|추천수|조회|조회수|북마크|평점|별점|플랫폼)\s*[:：]?\s*(.*)$/;
  const ci=[...document.images].find(i=>cover&&imgSrc(i)===cover);let info=null;
  for(let n=ci?.parentElement,k=0;n&&k<7&&n!==document.body;n=n.parentElement,k++){if(eps.some(e=>n.contains(e.a)))break;if(String(n.innerText||'').length>=8)info=n;}
  if(!info)info=[...document.querySelectorAll('[class*="view-title" i],[class*="info" i],[class*="detail" i],[class*="view" i]')].find(n=>!n.closest('[data-cq-host]')&&!eps.some(e=>n.contains(e.a))&&String(n.innerText||'').length>=8)||null;
  const lines=String(info?.innerText||'').split('\n').map(clean).filter(Boolean),f={};
  for(let i=0;i<lines.length;i++){const m=LBL.exec(lines[i]);if(!m)continue;let v=m[2];if(!v&&lines[i+1]&&!LBL.test(lines[i+1]))v=lines[++i];if(v&&!f[m[1]])f[m[1]]=v.slice(0,90);}
  let desc='';const og=clean(document.querySelector('meta[property="og:description"],meta[name="description"]')?.content);
  const dEl=[...document.querySelectorAll('[class*="desc" i],[class*="summary" i],[class*="intro" i],[class*="story" i],[class*="synop" i],[class*="plot" i]')].find(n=>!n.closest('[data-cq-host],header,footer')&&!eps.some(e=>n.contains(e.a))&&clean(n.innerText).length>=20);
  if(dEl)desc=String(dEl.innerText||'').trim();else{const long=lines.filter(s=>s.length>=40&&!LBL.test(s)).sort((x,y)=>y.length-x.length)[0];desc=long||(og.length>=30?og:'');}
  return {f,desc:desc.slice(0,1500)};}
 function epRow(a){let r=a;for(let k=0;k<4;k++){const p=r.parentElement;if(!p||p===document.body)break;if([...p.querySelectorAll('a[href]')].filter(x=>EPRE.test(clean(x.textContent))).length>1)break;r=p;}return r;}
 function epText(a){const c=a.cloneNode(true);for(const x of c.querySelectorAll('[class*="count" i],[class*="cnt" i],[class*="badge" i],[class*="comment" i],small,sup,img,svg'))x.remove();return clean(c.textContent)||clean(a.textContent);}
 async function listView(eps){mode='list';if(siteKept596())return;
  const [hist,bms]=await Promise.all([R.load(location.origin).catch(()=>({rows:[]})),R.bookmarks().catch(()=>[])]);const urls=new Set(eps.map(e=>e.url)),rows=hist.rows||[],last=rows.find(r=>urls.has(r.url))||null,readSet=new Set(rows.map(r=>r.url));
  const og=document.querySelector('meta[property="og:image"]')?.content,imgs=[...document.images].filter(i=>!i.closest('[data-cq-host],header,nav,footer,[data-clarity-ad],[data-clarity-adgap]')&&!eps.some(e=>epRow(e.a).contains(i)));
  const big=imgs.filter(i=>{const r=i.getBoundingClientRect(),ar=i.naturalWidth?i.naturalHeight/i.naturalWidth:r.height/r.width;return r.width>=60&&ar>=.8&&ar<=2;}).sort((p,q)=>{const a=p.getBoundingClientRect(),b=q.getBoundingClientRect();return b.width*b.height-a.width*a.height;})[0];
  let cover=big?imgSrc(big):'';if(!cover&&og){try{cover=new URL(og,location.href).href;}catch{}}
  const h=document.querySelector('[class*="view-title" i] b,[class*="view-title" i] strong,h1,h2,[class*="title" i]');
  const title=clean((document.querySelector('meta[property="og:title"]')?.content)||h?.textContent||document.title).replace(/\s*[-|–>]\s*[^-|–>]*$/,'').slice(0,60)||'작품';
  const num=e=>{const m=/(\d+(?:\.\d+)?)\s*(?:화|회|話|편)/.exec(e.text)||/(\d+(?:\.\d+)?)/.exec(e.text);return m?parseFloat(m[1]):NaN;};
  const asc=eps.length>1&&num(eps[0])<num(eps[eps.length-1]);let order='new';const newest=asc?eps[eps.length-1]:eps[0],oldest=asc?eps[0]:eps[eps.length-1];
  const {f,desc}=workMeta(cover,eps);const {sc,restore,ambient}=skFrame();ambient(cover);
  const go=e=>{const href=e.a.getAttribute('href')||'';if(/^javascript:/i.test(href)||!href)e.a.click();else location.href=e.url;};
  const hero=mk('div','sk-hero');if(cover){const bg=mk('div','bg');bg.style.backgroundImage=`url("${cover.replace(/"/g,'%22')}")`;hero.append(bg);}hero.append(mk('div','fade'));const inn=mk('div','in');hero.append(inn);
  const hc=mk('div','sk-hcv');if(cover)hc.append(pic(cover));inn.append(hc);
  const badges=[];const stv=f['상태']||'';if(stv)badges.push({t:/완결/.test(stv)?'완결':/휴재/.test(stv)?'휴재':stv.slice(0,8),hot:!/완결|휴재/.test(stv)});
  for(const k of ['연재요일','요일','발행구분','발행','연재','플랫폼']){if(f[k]&&badges.length<4)for(const v of f[k].split(/[,/·|]/).map(clean).filter(Boolean).slice(0,2))if(v.length<=10&&!badges.some(b=>b.t===v))badges.push({t:v});}
  if(badges.length){const bx=mk('div','sk-badges');for(const b of badges)bx.append(mk('span','sk-badge'+(b.hot?' hot':''),b.t));inn.append(bx);}
  inn.append(mk('div','sk-title',title));const author=f['작가']||[f['글'],f['그림'],f['원작']].filter(Boolean).join(', ');if(author)inn.append(mk('div','sk-author',author));
  const tags=(f['장르']||f['분류']||'').split(/[,/·|#]/).map(clean).filter(s=>s&&s.length<=12).slice(0,5);if(tags.length){const tx=mk('div','sk-tags');for(const t of tags)tx.append(mk('span','sk-tag','#'+t));inn.append(tx);}
  if(desc){const d=mk('div','sk-desc',desc);inn.append(d);requestAnimationFrame(()=>{if(d.scrollHeight>d.clientHeight+4){const m=mk('button','sk-dmore','설명 더보기');m.type='button';m.insertAdjacentHTML('beforeend',SKI.down);m.onclick=()=>{d.classList.toggle('open');m.firstChild.textContent=d.classList.contains('open')?'설명 접기':'설명 더보기';};inn.append(m);}});}
  sc.append(hero);
  const stats=[{v:String(eps.length),k:'총 회차'}];for(const [k,label] of [['조회','누적 조회'],['조회수','누적 조회'],['추천','추천'],['추천수','추천'],['북마크','북마크'],['평점','평점'],['별점','평점']]){const m=f[k]&&/[\d.,]+\s*[만천억]?/.exec(f[k]);if(m&&stats.length<3&&!stats.some(s=>s.k===label))stats.push({v:clean(m[0]),k:label});}
  const readN=eps.filter(e=>readSet.has(e.url)).length;if(stats.length<3&&readN)stats.push({v:String(readN),k:'읽은 회차'});
  {const d=(/(\d{2,4}[.\-/]\d{1,2}[.\-/]\d{1,2})/.exec(String(epRow(newest.a).innerText||''))||[])[1];if(stats.length<3&&d)stats.push({v:d.replace(/^\d{2}(\d{2})/,'$1'),k:'최근 업데이트'});}
  const sx=mk('div','sk-stats');for(const s of stats){const c=mk('div','sk-stat');c.append(mk('b',null,s.v),mk('span',null,s.k));sx.append(c);}sc.append(sx);
  const btns=mk('div','sk-btns'),btn=(cls,icon,label,n,fn)=>{const b=mk('button','sk-btn'+(cls?' '+cls:''));b.type='button';b.innerHTML=icon;b.append(mk('span',null,label));if(n)b.append(mk('span','n',n));b.onclick=fn;btns.append(b);return b;};
  const lastE=last&&eps.find(e=>e.url===last.url);
  if(lastE)btn('pri',SKI.play,'이어 보기',(lastE.text.match(/\d+(?:\.\d+)?\s*(?:화|회)/)?.[0]||'')+' · '+Math.round((last.progress||0)*100)+'%',async()=>{const p=await R.load(location.origin);p.pending={url:last.url,at:Date.now()};await R.write(location.origin,p);location.href=last.url;});
  btn(lastE?'':'pri',SKI.play,'최신화 보기',isFinite(num(newest))?num(newest)+'화':'',()=>go(newest));btn('',SKI.read,'첫화부터 정주행','',()=>go(oldest));
  const here=R.page(location.href);let bm=bms.find(b=>b.url===here);const bb=btn('',bm?SKI.heartOn:SKI.heart,bm?'북마크됨':'북마크','',async()=>{try{if(bm){await R.removeBookmark(bm.id);bm=null;}else{bm=(await R.addBookmark({url:location.href,title,thumbUrl:/^https?:/.test(cover)?cover:''})).bookmark;}
   bb.innerHTML=bm?SKI.heartOn:SKI.heart;bb.append(mk('span',null,bm?'북마크됨':'북마크'));toast(bm?'북마크했습니다':'북마크를 지웠습니다');}catch(e){toast(String(e?.message||'북마크하지 못했습니다'));}});
  sc.append(btns);
  const eh=mk('div','sk-eph'),et=mk('div','t','전체 회차');et.append(mk('small',null,String(eps.length)));const seg=mk('div','sk-seg'),bNew=mk('button','on','최신순'),bOld=mk('button',null,'첫화순');bNew.type=bOld.type='button';seg.append(bNew,bOld);eh.append(et,seg);sc.append(eh);
  const list=mk('div','sk-eps');sc.append(list);const moreB=mk('button','sk-moreeps');moreB.type='button';sc.append(moreB);
  const info=eps.map(e=>{const r=epRow(e.a),txt=String(r.innerText||'');const date=(/(\d{2,4}[.\-/]\d{1,2}[.\-/]\d{1,2})/.exec(txt)||/(\d+\s*(?:분|시간|일)\s*전)/.exec(txt)||/(?:^|\s)(\d{1,2}[.\-/]\d{1,2})(?:\s|$)/.exec(txt)||[])[1]||'';
   const hit=(/조회\s*[:：]?\s*([\d,.]+\s*[만천]?)/.exec(txt)||[])[1]||clean(r.querySelector('[class*="hit" i],[class*="view-count" i]')?.textContent).match(/[\d,.]+\s*[만천]?/)?.[0]||'';
   const ti=[...r.querySelectorAll('img')].find(i=>i.getBoundingClientRect().width>=30);return {e,date,hit,thumb:ti?imgSrc(ti):'',n:num(e)};});
  let shown=0;const draw=()=>{list.textContent='';shown=0;more();};
  function more(){const arr=(order==='old')===asc?info:[...info].reverse();const next=arr.slice(shown,shown+80);for(const x of next){const b=mk('button','sk-ep'+(readSet.has(x.e.url)?' read':'')+(last&&x.e.url===last.url?' last':''));b.type='button';
    const th=mk('div','sk-ept');th.append(pic(x.thumb||cover));if(!x.thumb&&isFinite(x.n))th.append(mk('span',null,String(x.n)));const tx=mk('div','sk-epx'),a=mk('div','a',epText(x.e.a));if(last&&x.e.url===last.url)a.append(mk('span','p',Math.round((last.progress||0)*100)+'%'));
    tx.append(a,mk('div','b',[x.date,x.hit?'조회 '+x.hit:''].filter(Boolean).join(' · ')||' '));b.append(th,tx,mk('span','sk-chev','›'));b.onclick=()=>go(x.e);list.append(b);}
   shown+=next.length;moreB.style.display=shown<info.length?'':'none';moreB.textContent=`회차 더 보기 (${info.length-shown})`;}
  moreB.onclick=more;bNew.onclick=()=>{order='new';bNew.className='on';bOld.className='';draw();};bOld.onclick=()=>{order='old';bOld.className='on';bNew.className='';draw();};draw();
  restore();}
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
  on=true;let eps,secs;if(isChapter()){chapter();log596('회차 화면 (그림 '+document.querySelectorAll('[data-cq-root] img,img[data-cq-root]').length+', 보이는 그림 '+comicImages().length+')');uncover();}else if((eps=episodeLinks()).length&&!isHome()){log596('작품 화면 (회차 '+eps.length+')');await listView(eps);uncover();}else if((secs=sections()).length&&(isHome()||secs.reduce((n,x)=>n+x.cards.length,0)>=6)){log596('목록 화면 (묶음 '+secs.length+', 작품 '+secs.reduce((n,x)=>n+x.cards.length,0)+')');await browse(secs);uncover();}else if(R.landing(location.href)&&(tries>=4||document.readyState==='complete')){/* 5.32.2: 내 서재 only on the site's own front page, and only when no works came; a category address (/webtoon) waits for its works instead */await home();uncover();}else{on=false;if(tries===6||tries===14)log596(`화면 못 만듦 (${adBoxes592()}${episodeLinks.why?episodeLinks.why+', ':''}작품 ${(()=>{try{return workCards().length;}catch{return '?';}})()}, 회차 링크 ${eps?.length??'-'}, 홈 주소 ${isHome()})`);if((document.readyState==='complete'||tries>=6)&&!holdCover596())uncover();watchLate();}}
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
   const G=globalThis.ClarityGuard;const lines=[`Clarity quiet 5.32.5 · ${location.hostname}`,`설정: 조용한 화면=${st.quiet596===true} · 뉴토끼 자동=${autoQ(st)} · 켜짐=${st.enabled!==false} · 사이트 인식=${!!(G?.webtoon?.(new URL(location.href))||R.reader(location.href))}`,
    `사이트 화면: 작품 카드 ${(()=>{try{return workCards().length;}catch(e){return '오류';}})()} · 묶음 ${(()=>{try{return sections().map(x=>(x.t||'제목 없음')+' '+x.cards.length).join(', ')||'0';}catch(e){return '오류';}})()} · 홈 주소=${isHome()} · 첫 화면=${R.landing(location.href)}`,...(()=>{try{const a=JSON.parse(sessionStorage.getItem('cq-log')||'[]');return a.length?['최근 기록 (이 탭):',...a.slice(-15)]:['최근 기록: 없음'];}catch{return [];}})(),`상태: 실행=${on} · 모드=${mode||'-'}${document.documentElement.classList.contains('clarity-quiet-text')?' (글)':''} · 재시도=${tries}/${late}`,`소설 본문: ${(()=>{const n=novelBox();return n?`${n.opaque?'글자를 읽을 수 없는 본문 영역':n.chars+'/'+n.all+'자'} (${n.box.tagName.toLowerCase()}${n.box.id?'#'+n.box.id:''}${typeof n.box.className==='string'&&n.box.className.trim()?'.'+n.box.className.trim().split(/\s+/)[0]:''})`:(()=>{let all=0;const tot=new Map();const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let x=tw.nextNode();x;x=tw.nextNode()){const len=x.textContent.replace(/\s+/g,'').length;if(len<2)continue;all+=len;const pe=x.parentElement;if(pe)tot.set(pe,(tot.get(pe)||0)+len);}const top=[...tot.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([e,v])=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/)[0]:'')+' '+v);return `찾지 못함 (전체 글자 ${all}, 글이 많은 곳: ${top.join(' / ')})`;})();})()}`,`판정: 회차=${isChapter()} · 홈=${isHome()} · 회차 목록 링크=${episodeLinks().length}${adBoxes592()?' · '+adBoxes592().replace(/, $/,''):''}`,`그림: 전체 ${imgs.length} · 로드된 만화 그림 ${loaded.length} · 회차 그림(지연 포함) ${all.length} · 화면 높이 ${innerHeight}`,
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
