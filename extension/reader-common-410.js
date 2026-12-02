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
 async function remember(origin,at){const f=family(origin+'/');if(!f)return;const k=fkey(f),cur=await index(f),list={...cur.origins};/* 5.7.0: the index only orders addresses, so it is rewritten when an address is new or its time moved by 10 minutes; 5.9.4: the time is the last visit, so the address used most recently is the current one */if(origin in list&&at-(list[origin]||0)<600000)return;list[origin]=Math.max(list[origin]||0,at||0);const keep=Object.entries(list).sort((a,b)=>b[1]-a[1]).slice(0,12);await storage('set',{[k]:{origins:Object.fromEntries(keep)}});}
 function rebase(row,origin){const u=url(row?.url);if(!u)return null;const v=origin+u.pathname+u.search;return {...row,url:v,movedFrom:row.movedFrom||u.origin};}
 // Returns {fresh,row,from}: fresh is true when another address of the family has newer history than this one.
 async function migrate(origin){const f=family(origin+'/');if(!f)return {fresh:false};const idx=(await index(f)).origins||{};const others=Object.keys(idx).filter(o=>o!==origin&&url(o+'/'));
  const mine=await load(origin),mineAt=mine.rows[0]?.at||0;if(!others.length){await remember(origin,Date.now());return {fresh:false};}
  const keys=others.map(key),got=(await storage('get',keys))||{};let merged=[...mine.rows],newest=null,from=null;
  for(const o of others){const r=got[key(o)];if(!r||!Array.isArray(r.rows))continue;for(const q of r.rows){if(!valid(q,o))continue;const m=rebase(q,origin);if(!m||!valid(m,origin))continue;merged.push(m);if(q.at>mineAt&&(!newest||q.at>newest.at)){newest=m;from=o;}}}
  if(!newest){await remember(origin,Date.now());return {fresh:false};}
  const byUrl=new Map();for(const q of merged){const p=byUrl.get(q.url);if(!p||q.at>p.at)byUrl.set(q.url,q);}
  mine.rows=[...byUrl.values()].sort((a,b)=>b.at-a.at).slice(0,30);const rec=(await storage('get',[key(origin)]))?.[key(origin)]||{};
  await write(origin,{...rec,auto:mine.auto,home:mine.home,pending:mine.pending,rows:mine.rows});await remember(origin,Date.now());return {fresh:true,row:mine.rows.find(q=>q.url===newest.url)||newest,from};}
 /* 5.9.4: bookmarks. One list for every site (any http page, not only the webtoon list), each with the reading position. When
    the site has moved, a bookmark opens on the family's most recently used address. */
 const BKEY='clarityBookmarks594',PKEY='clarityBookmarkPending594';
 async function bookmarks(){const v=(await storage('get',[BKEY]))?.[BKEY];return Array.isArray(v)?v.filter(b=>b&&url(b.url)):[];}
 async function addBookmark(snap){const u=url(snap?.url);if(!u)throw Error('이 페이지는 북마크할 수 없습니다.');const list=await bookmarks(),p=page(u.href);
  const prev=list.find(b=>b.url===p);const b={id:prev?.id||(Date.now().toString(36)+Math.random().toString(36).slice(2,7)),url:p,title:String(snap.title||u.hostname+u.pathname).replace(/\s+/g,' ').trim().slice(0,120),host:u.hostname,family:family(p),
   y:Number.isFinite(snap.y)?Math.max(0,snap.y):null,max:Number.isFinite(snap.max)?snap.max:null,progress:Number.isFinite(snap.progress)?Math.max(0,Math.min(1,snap.progress)):null,anchor:snap.anchor||null,width:snap.width||null,thumb:typeof snap.thumb==='string'&&/^data:image\/jpeg;base64,/.test(snap.thumb)&&snap.thumb.length<40000?snap.thumb:(prev?.thumb||''),thumbUrl:typeof snap.thumbUrl==='string'&&/^https?:/.test(snap.thumbUrl)?snap.thumbUrl.slice(0,500):(prev?.thumbUrl||''),...split595(snap.title||''),at:Date.now()};
  const next=[b,...list.filter(x=>x.url!==p)].slice(0,300);await storage('set',{[BKEY]:next});return {bookmark:b,updated:!!prev};}
 /* 5.9.5: work title and episode for the bookmark cards, from the page title ("작품명 13화 - 사이트" and similar) */
 function split595(t){t=String(t||'').replace(/\s+/g,' ').trim();const m=/^(.*?)[\s:\-–|]*((?:제\s*)?\d+(?:\.\d+)?\s*(?:화|회|話|편|장|권)|(?:ep|episode|chapter|ch)\.?\s*\d+)/i.exec(t);if(!m)return {work:t.split(/\s[|\-–]\s/)[0].slice(0,80),episode:''};return {work:m[1].replace(/[\s:\-–|]+$/,'').slice(0,80)||t.slice(0,80),episode:m[2].replace(/\s+/g,'')};}
 /* 5.11.0: what the work information page needs to identify the work on this page */
 function workInfo511(){const d=document,clean=t=>String(t||'').replace(/\s+/g,' ').trim();const title=clean(globalThis.__cqTitle596||d.title).slice(0,200);
  const meta=n=>clean(d.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content).slice(0,240);
  const heads=[...d.querySelectorAll('h1,h2,h3')].map(e=>clean(e.textContent)).filter(t=>t&&t.length<=80).slice(0,4);
  let s=split595(title);if(!s.episode)for(const t of [meta('og:title'),...heads]){const x=split595(t);if(x.episode){s={work:s.work||x.work,episode:x.episode};break;}}
  // 5.17.0: novel sites (북토끼 and the like) and novel pages; anything else is looked up as a comic first.
  const kind=/book|novel|노벨|소설/i.test(location.hostname+' '+location.pathname+' '+title+' '+meta('og:type'))?'novel':'';
  return {title,work:s.work,episode:s.episode,kind,og:meta('og:title'),heads,desc:meta('og:description')||meta('description')};}
 /* 5.18.0: reader comments on the page being read (gnuboard #bo_vc, #viewcomment and the usual comment lists), for 작품 정보.
    Only the comment text is kept: names, dates, buttons and links are dropped. Hidden comments (the quiet view hides them) are read too. */
 function comments518(){const ROOT='#bo_vc,#viewcomment,#comment,#comments,#cmt,#reply,[id*="comment" i],[class*="comment" i],[id*="cmt" i],[class*="cmt" i],[class*="reply-list" i],[class*="reply_list" i]';
  const BODY='.cmt_contents,.cmt-content,.cmt_content,.comment-content,.comment_content,.comment-text,.comment_text,.cmt-text,.cmt_text,.media-content,.reply-content,.reply_content,.co-content,[class*="comment-body" i],[class*="cmt_body" i]';
  const roots=[...document.querySelectorAll(ROOT)].filter(e=>!e.closest('[data-cq-host],script,style,form,textarea')&&!e.matches('form,textarea,input,button'));if(!roots.length)return [];
  let bodies=[];for(const r of roots)bodies.push(...r.querySelectorAll(BODY));
  // Without known body classes (5.19.1): the text of each block inside the comment area, after leaving out what is not comment
  // text (names, dates, stars, counts, buttons, sort and rating widgets), whatever tags the site uses.
  const META='button,a,time,select,option,input,textarea,label,svg,[class*="date" i],[class*="time" i],[class*="name" i],[class*="nick" i],[class*="author" i],[class*="writer" i],[class*="rating" i],[class*="star" i],[class*="score" i],[class*="count" i],[class*="cnt" i],[class*="like" i],[class*="vote" i],[class*="report" i],[class*="sort" i],[class*="dist" i],[class*="title" i],[class*="btn" i],[class*="login" i]';
  const INLINE=/^(?:SPAN|B|I|EM|STRONG|FONT|U|S|SMALL|MARK|Q|CITE)$/;
  const UI=/^(?:답글|답변|신고|삭제|수정|추천|비추천|좋아요|싫어요|댓글|댓글\s*쓰기|로그인|회원가입|더\s*보기|접기|펼치기|등록|취소|등록순|최신순|인기순|추천순|공감순|오래된순|평점|별점|베스트|전체|\d+(?:[.,]\d+)?\s*(?:\/\s*\d+(?:[.,]\d+)?)?\s*(?:점|개|명|%)?|[★☆✩✪⭐🚩💬\s]+)$/;
  const TIME=/^(?:\d{2,4}[.\-/]\d{1,2}([.\-/]\d{1,2})?|\d{1,2}:\d{2})|^\d+\s*(?:초|분|시간|일|주|달|개월|년)\s*전$/;
  const SUMMARY=/명\s*평가|추천\s*\d+\s*%|로그인이?\s*필요|회원\s*가입|댓글\s*\d+\s*개|^\d\s*★|평균\s*평점|작성하려면/;
  const groups=new Map();
  if(!bodies.length)for(const r of roots){const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){const t=n.textContent.replace(/\s+/g,' ').trim();if(!t)continue;
    const el=n.parentElement;if(!el)continue;const m=el.closest(META+',form,script,style,[data-cq-host]');if(m&&(r.contains(m)||m===r))continue;
    let blk=el;while(blk!==r&&INLINE.test(blk.tagName)&&blk.parentElement)blk=blk.parentElement;if(!groups.has(blk))groups.set(blk,[]);groups.get(blk).push(t);}}
  const texts=bodies.length?[...new Set(bodies)].filter(b=>!b.closest('form,textarea,[data-cq-host]')).map(b=>String(b.innerText||b.textContent||'').split('\n')):[...groups.values()];
  const out=[],seen=new Set();for(const parts of texts){
   let t=parts.map(x=>String(x).replace(/[🚩💬]/g,'').trim()).filter(x=>x&&!UI.test(x)&&!TIME.test(x)).join(' ').replace(/\s+/g,' ').trim();
   if(!/[가-힣a-zA-Z]{2,}/.test(t)||/^[★☆✩✪⭐\d\s./점%]+$/.test(t)||SUMMARY.test(t))continue;
   if(/https?:\/\/|www\.|\.(?:com|net|kr|xyz|me)\b|텔레그램|카톡|문의/i.test(t))continue;/* links and contact lines are spam, not reader talk */
   if(t.length<2||t.length>400||seen.has(t))continue;seen.add(t);out.push(t.slice(0,240));if(out.length>=15)break;}
  return out;}
 // 5.18.1: for the diagnostic report: which comment containers the page has and what was taken from them.
 function commentDebug518(){const tag=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):'');
  const named=[...document.querySelectorAll('[id*="comment" i],[class*="comment" i],[id*="cmt" i],[class*="cmt" i],[id*="reply" i],[class*="reply" i],[id*="bo_vc" i]')].filter(e=>!e.closest('[data-cq-host]'));
  const frames=[...document.querySelectorAll('iframe')].map(f=>{try{return new URL(f.src,location.href).hostname+(/comment|reply|disqus|livere|cmt/i.test(f.src)?' (댓글?)':'');}catch{return '?';}});
  const big=named.filter(e=>!named.some(o=>o!==e&&o.contains(e))).sort((a,b)=>String(b.textContent||'').length-String(a.textContent||'').length)[0];
  const inside=big?[...new Set([...big.querySelectorAll('*')].filter(e=>e.children.length===0&&String(e.textContent||'').trim()).slice(0,40).map(tag))].slice(0,12):[];
  return {sample:big?String(big.innerText||big.textContent||'').replace(/\s+/g,' ').trim().slice(0,240):'',inside,containers:named.length,first:named.slice(0,6).map(e=>`${tag(e)} 글자 ${String(e.textContent||'').trim().length}`),taken:comments518().slice(0,3).map(t=>t.slice(0,30)),frames:frames.slice(0,5)};}
 // Handed to the work page through extension storage (too long for the address).
 async function shareComments518(work){try{const items=comments518();if(!items.length)return 0;await storage('set',{clarityPageComments518:{work:String(work||'').slice(0,120),host:location.hostname,items,at:Date.now()}});return items.length;}catch{return 0;}}
 // 5.22.0: deleted bookmarks are remembered (address and time) so the per-site copies never bring them back after a reinstall.
 const TKEY='clarityDeleted522';async function tomb(urls){try{const t=(await storage('get',[TKEY]))?.[TKEY]||{};const now=Date.now();for(const u of urls)if(u)t[page(u)||u]=now;const keep=Object.entries(t).sort((a,b)=>b[1]-a[1]).slice(0,600);await storage('set',{[TKEY]:Object.fromEntries(keep)});}catch{}}
 async function clearBookmarks(){const list=await bookmarks();await tomb(list.map(b=>b.url));await storage('set',{[BKEY]:[]});}
 async function removeBookmark(id){const list=await bookmarks();await tomb(list.filter(b=>b.id===id).map(b=>b.url));await storage('set',{[BKEY]:list.filter(b=>b.id!==id)});}
 async function bookmarkTarget(b){const u=url(b.url);if(!u)return b.url;const f=family(b.url);if(!f)return b.url;try{const idx=(await storage('get',['clarityFamily56:'+f]))?.['clarityFamily56:'+f]?.origins||{};let best=u.origin,bt=-1;for(const [o,t] of Object.entries(idx))if(t>bt&&url(o+'/')){best=o;bt=t;}return best===u.origin?b.url:best+u.pathname+u.search;}catch{return b.url;}}
 async function setBookmarkPending(b,target){await storage('set',{[PKEY]:{url:page(target),y:b.y,max:b.max,progress:b.progress,anchor:b.anchor,at:Date.now()}});}
 async function takeBookmarkPending(current){const v=(await storage('get',[PKEY]))?.[PKEY];if(!v||v.url!==current||!(Date.now()-v.at<60000))return null;await storage('set',{[PKEY]:null});if(!Number.isFinite(v.y)&&!Number.isFinite(v.progress))return null;return {url:v.url,y:Number.isFinite(v.y)?v.y:0,progress:v.progress,anchor:v.anchor,at:Date.now()};}
 return {storage,key,page,url,reader,landing,valid,load,write,family,migrate,bookmarks,addBookmark,removeBookmark,clearBookmarks,split595,bookmarkTarget,setBookmarkPending,takeBookmarkPending,workInfo511,comments518,shareComments518,commentDebug518};
})();
