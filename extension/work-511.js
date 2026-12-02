/* Clarity 5.15.0: the work information page (5.17.0: webtoons, manga, web novels and light novels). Everything is shown on the page (ratings, status, platform, credits, original,
   adaptations, similar works); the question box and the AI parts of 5.11 to 5.14 are gone. A search box finds any work. */
(()=>{'use strict';const S=ClarityWorkStore,F=ClarityWorkFree,$=id=>document.getElementById(id);const FREE_DAYS=7;
 let info=null,entry=null,busy=false,ctrl=null,sctrl=null,stimer=0,toastT=0,view='home';
 const toast=t=>{const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,2800);};
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const link=(url,text,cls)=>{const a=el('a',cls,text);a.href=url;a.target='_blank';a.rel='noreferrer';return a;};
 const host=u=>{try{return new URL(u).hostname.replace(/^www\.|^m\./,'');}catch{return '';}};
 const SITE={'namu.wiki':'나무위키','comic.naver.com':'네이버웹툰','series.naver.com':'네이버 시리즈','webtoon.kakao.com':'카카오웹툰','page.kakao.com':'카카오페이지','ridibooks.com':'리디','lezhin.com':'레진','bomtoon.com':'봄툰','toptoon.com':'탑툰','anilist.co':'AniList','myanimelist.net':'MyAnimeList','webtoons.com':'WEBTOON','wikipedia.org':'위키백과','kitsu.app':'Kitsu','kitsu.io':'Kitsu','wikidata.org':'위키데이터'};
 const siteName=u=>{const h=host(u);for(const [k,v] of Object.entries(SITE))if(h===k||h.endsWith('.'+k))return v;return h;};
 const show=(id,v)=>{$(id).hidden=!v;};
 const bg=(node,url,color)=>{node.style.backgroundImage=url?`url("${String(url).replace(/"/g,'%22')}")`:'';node.style.backgroundColor=color||'';};
 const WORK=['hero','official','ratingBlock','factsBlock','synopsisBlock','talkBlock','similarBlock','sourcesBlock'];
 function clearView(){for(const id of [...WORK,'other','results','pickBlock','error','kindSeg','fresh','rank','recent','live','skeleton'])show(id,false);}
 const working=t=>{clearView();show('live',true);show('skeleton',true);$('liveText').textContent=t;};

 /* ---------- work ---------- */
 function hero(c,e){show('hero',true);$('title').textContent=c.title||S.workName(info);$('alt').textContent=(c.alt_titles||[]).slice(0,2).join(' · ');
  const ch=$('chips');ch.textContent='';for(const x of [{t:c.kind_label,c:'kind'},{t:c.platform},{t:c.status,c:/연재\s*중/.test(c.status||'')?'live':''},{t:c.start_year?String(c.start_year).replace(/년?$/,'년'):''},...(c.genres||[]).slice(0,3).map(g=>({t:g}))])if(x.t)ch.append(el('span','chip'+(x.c?' '+x.c:''),x.t));
  bg($('cover'),e.anilist?.cover,e.anilist?.color);$('coverPh').textContent=e.anilist?.cover?'':(c.title||'?').trim().charAt(0);
  const off=(e.links||[])[0]||(c.official_url?{site:siteName(c.official_url),url:c.official_url}:null);const o=$('official');if(off){o.href=off.url;o.textContent=`${off.site}에서 보기`;}show('official',!!off);}
 function ratings(c){const r=$('ratings');r.textContent='';for(const x of c.ratings||[]){const a=link(x.url,'','rate');const b=el('b','',x.score);if(x.scale)b.append(el('small','','/'+x.scale));a.append(b,el('span','',x.source));if(x.votes)a.append(el('em','',`${x.label||'평가'} ${Number(x.votes).toLocaleString('ko-KR')}명`));r.append(a);}
  show('ratings',(c.ratings||[]).length>0);$('ratingSum').textContent=F.ratingSummary(c);show('ratingBlock',true);}
 function facts(c,e){const dl=$('facts');dl.textContent='';const row=(k,v)=>{if(!v||(typeof v==='string'&&!v.trim()))return;const dt=el('dt','',k),dd=el('dd');if(v instanceof Node)dd.append(v);else dd.textContent=v;dl.append(dt,dd);};
  const join=items=>{const f=document.createDocumentFragment();items.forEach((n,i)=>{if(i)f.append(' · ');f.append(n);});return f;};
  if(c.authors?.length)row('작가',join(c.authors.map(a=>{const s=el('span');if(a.role)s.append(a.role+' ');s.append(a.url?link(a.url,a.name):a.name);return s;})));
  row('연재',[c.status,c.episodes].filter(Boolean).join(' · '));
  row('출판사',(c.publishers||[]).slice(0,3).join(', '));
  const ls=e.links||[];if(ls.length)row('연재처',join(ls.map(l=>link(l.url,l.site))));else row('연재처',c.platform);
  row('시작',c.start_year?String(c.start_year).replace(/년?$/,'년'):'');
  row('장르',(c.genres||[]).join(', '));
  row('키워드',c.hooks?.[0]||'');
  if(c.original){const f=document.createDocumentFragment();f.append(c.original);if(c.original_source)f.append(' ',el('small','',c.original_source+' 기준'));row('원작',f);}
  row('영상화',(c.adaptations||[]).join(', '));
  show('factsBlock',dl.children.length>0);}
 function render(e){entry=e;view='work';const c=e.card||{};clearView();show('goHome',true);
  if(!c.found){/* 5.19.3: still show what the reading page told us */const name=S.workName(info).replace(/\s*[\[(]\s*(?:수정본|수정판|개정판|개정본|리마스터|완전판|무삭제|연재본)\s*[\])]\s*$/,'');
   show('hero',true);$('title').textContent=name||'이 작품';$('alt').textContent=info?.episode?`읽던 회차: ${info.episode}`:'';const ch=$('chips');ch.textContent='';ch.append(el('span','chip kind',info?.kind==='novel'?'소설':'웹툰·만화'));bg($('cover'),'','');$('coverPh').textContent=(name||'?').charAt(0);
   talk(e);show('error',true);$('retry').hidden=false;$('errorText').textContent=/연결하지 못/.test(c.note||'')?c.note:'AniList, Kitsu, 위키데이터, 위키백과에 이 제목의 작품이 없어 평점과 연재 정보를 보여 줄 수 없습니다. 다른 이름(정식 제목, 줄임말)으로 검색해 보세요.';
   const pk=$('pick');pk.textContent='';for(const x of e.candidates||[]){const t=typeof x==='string'?x:x.title,k=typeof x==='string'?'':x.kind;const b=el('button','',typeof x==='string'||!x.label?t:`${t} · ${x.label}`);b.type='button';b.onclick=()=>lookup(t,k);pk.append(b);}show('pickBlock',pk.children.length>0);return;}
  hero(c,e);ratings(c);facts(c,e);
  const ot=$('other');if(c.other?.title){ot.textContent=`${c.other.label} 정보 보기`;ot.onclick=()=>lookup(c.other.title,c.other.kind);}show('other',!!c.other?.title);
  const syn=c.synopsis||c.synopsis_en||'';$('synopsis').textContent=syn;$('synopsisHead').textContent=c.synopsis||!c.synopsis_en?'줄거리':'영문 소개';
  $('synopsisFrom').textContent=c.synopsis_source?c.synopsis_source+' 기준':c.synopsis_en&&!c.synopsis?'한국어 소개를 찾지 못해 영문 소개를 보여 줍니다':'';show('synopsisBlock',!!syn);
  talk(e);
  const si=$('similar');si.textContent='';for(const s of c.similar||[]){const b=el('button','fw simc');b.type='button';b.append(el('b','',s.title),el('span','',s.reason));b.onclick=()=>lookup(s.title,s.kind);si.append(b);}show('similarBlock',si.children.length>0);
  const so=$('sources');so.textContent='';const seen=new Set();for(const s of c.sources||[]){if(!/^https?:/.test(s.url)||seen.has(s.url))continue;seen.add(s.url);so.append(link(s.url,siteName(s.url)));}
  $('note').textContent=c.note||'';show('note',!!c.note);
  const m=$('meta');m.textContent=`공개 자료로 정리 · ${new Date(e.researched||Date.now()).toLocaleDateString('ko-KR')} · `;const again=el('button','','새로 고침');again.type='button';again.onclick=()=>build(true);m.append(again);show('sourcesBlock',true);}

 /* ---------- 독자 반응 (5.18.0) ---------- */
 function talk(e){const c=e.card||{};const sc=e.comments?.items||[];const sq=$('siteQuotes');sq.textContent='';
  sc.forEach((t,i)=>{const li=el('li','',t);if(i>=5)li.hidden=true;sq.append(li);});show('siteMore',sc.length>5);$('siteMore').onclick=()=>{for(const li of sq.children)li.hidden=false;show('siteMore',false);};
  $('siteFrom').textContent=sc.length?`${e.comments.host||'읽던 사이트'}에서 작품 정보를 열 때 그 페이지에 달려 있던 댓글입니다. 다른 독자의 글이라 스포일러가 있을 수 있습니다.`:'';show('siteTalk',sc.length>0);
  const rv=$('reviews');rv.textContent='';for(const r of c.reviews?.items||[]){const a=link(r.url,'','rv');a.append(el('b','',r.text),el('span','',[r.score!=null?`${r.score}점`:'',r.votes?`추천 ${r.helpful}/${r.votes}`:''].filter(Boolean).join(' · ')));rv.append(a);}
  if(e.anilist?.url&&c.reviews?.total>(c.reviews?.items||[]).length&&c.reviews.items.length)rv.append(link(e.anilist.url+'/reviews',`리뷰 ${c.reviews.total}개 모두 보기`,'link'));
  show('reviewTalk',(c.reviews?.items||[]).length>0);
  const rc=$('reacts');rc.textContent='';for(const r of c.reactions?.items||[]){const li=el('li','',r.text);if(r.votes)li.append(el('small','',`공감 ${r.votes}`));rc.append(li);}show('reactTalk',(c.reactions?.items||[]).length>0);
  show('talkBlock',sc.length>0||(c.reviews?.items||[]).length>0||(c.reactions?.items||[]).length>0);}
 async function withComments(e){const pc=await S.pageComments(info);if(pc&&(!e.comments||pc.at>(e.comments.at||0))){e.comments=pc;S.putCache(info,{comments:pc}).catch(()=>{});}return e;}

 async function build(force){if(busy)return;busy=true;view='work';working('AniList · Kitsu · 위키백과에서 찾는 중');ctrl?.abort();ctrl=new AbortController();
  try{const e=await F.profile(info,S.workName(info),{signal:ctrl.signal});const old=await S.cached(info);if(old?.comments)e.comments=old.comments;await withComments(e);await S.putCache(info,e);busy=false;if(view==='work')render(e);if(force)toast('새로 고쳤습니다.');}
  catch(e){busy=false;if(e?.name==='AbortError')return;const old=await S.cached(info);if(old?.mode==='free'&&old.card?.found){render(old);toast('새로 고치지 못했습니다.');return;}
   clearView();show('error',true);$('errorText').textContent='공개 자료를 불러오지 못했습니다. 인터넷 연결이나 DNS 차단 앱을 확인하세요.';}
  finally{busy=false;}}
 async function openWork(){show('goHome',true);const e=await S.cached(info);
  // Profiles saved by older versions (or by the removed AI mode) are rebuilt.
  const ok=e?.mode==='free'&&e.v===520&&Date.now()-(e.researched||0)<FREE_DAYS*864e5;
  if(ok){render(await withComments(e));S.putCache(info,{}).catch(()=>{});return;}build(false);}

 /* ---------- home ---------- */
 function card(f){const b=el('button','fw');b.type='button';const i=el('i');bg(i,f.cover,f.color);if(f.score)i.append(el('em','',f.score));b.append(i,el('b','',f.title),el('span','',f.meta||''));b.onclick=()=>lookup(f.title,f.kind);return b;}
 function row(r,no){const b=el('button','res');b.type='button';if(no)b.append(el('span','no',String(no)));const i=el('i');bg(i,r.cover,r.color);const d=el('div');d.append(el('b','',r.title),el('small','',r.meta||''));b.append(i,d);if(r.score)b.append(el('em','',r.score));b.onclick=()=>lookup(r.title,r.kind);return b;}
 async function home(){view='home';entry=null;clearView();show('goHome',false);show('recent',true);
  const list=await S.recent(),box=$('recentList');box.textContent='';show('recentEmpty',!list.length);
  for(const r of list){const c=r.card;box.append(row({title:c.title||r.name,kind:c.kind||r.kind,cover:r.anilist?.cover,color:r.anilist?.color,score:c.ratings?.[0]?.score||'',meta:[c.kind_label,c.platform,c.status].filter(Boolean).join(' · ')}));}
  kindControls();loadRank(true);loadFresh();}
 async function loadFresh(){if(view!=='home')return;const kd=F.KINDS[rk.kind]||F.KINDS.webtoon;$('freshNote').textContent=`최근 1년 안에 시작한 ${kd.country==='KR'?'한국 웹툰':kd.label} 중 요즘 관심이 몰리는 순서 (AniList)`;
  const fr=$('freshRow');fr.textContent='';show('fresh',true);if(!fr.children.length)for(let i=0;i<4;i++){const s=el('div','fw');s.append(el('i'));fr.append(s);}
  const kindNow=rk.kind;try{const items=await F.fresh(kindNow);if(view!=='home'||kindNow!==rk.kind)return;fr.textContent='';for(const f of items)fr.append(card({...f,score:Number.isFinite(f.score)?(f.score/10).toFixed(1):'',meta:[f.genre,f.start&&f.start+' 시작'].filter(Boolean).join(' · ')}));show('fresh',items.length>0);}
  catch{if(view==='home')show('fresh',false);}}

 /* ---------- 장르별 순위 (5.16.0) ---------- */
 const pref=(k,d)=>{try{return localStorage.getItem('clarity516.'+k)||d;}catch{return d;}};const setPref=(k,v)=>{try{localStorage.setItem('clarity516.'+k,v);}catch{}};
 const rk={kind:F.KINDS[pref('kind','webtoon')]?pref('kind','webtoon'):'webtoon',cat:pref('cat','all'),sort:pref('sort','popular'),status:pref('status',''),page:1,ctrl:null,seen:new Set()};
 const STATUSES=[['','전체'],['RELEASING','연재 중'],['FINISHED','완결']];
 function kindControls(){const seg=$('kindSeg');show('kindSeg',true);if(!seg.children.length)for(const [id,k] of Object.entries(F.KINDS)){const b=el('button','',k.label);b.type='button';b.setAttribute('role','radio');b.dataset.id=id;b.onclick=()=>{if(rk.kind===id)return;rk.kind=id;setPref('kind',id);kindControls();loadRank(true);loadFresh();};seg.append(b);}
  for(const b of seg.children)b.setAttribute('aria-checked',String(b.dataset.id===rk.kind));}
 function rankControls(){const cats=$('cats');if(!cats.children.length){for(const c of F.CATS){const b=el('button','',c.label);b.type='button';b.setAttribute('role','tab');b.dataset.id=c.id;b.onclick=()=>{rk.cat=c.id;setPref('cat',c.id);loadRank(true);};cats.append(b);}
   const so=$('rankSort');for(const [id,s] of Object.entries(F.SORTS)){const b=el('button','',s.label);b.type='button';b.setAttribute('role','radio');b.dataset.id=id;b.onclick=()=>{rk.sort=id;setPref('sort',id);loadRank(true);};so.append(b);}
   const st=$('rankStatus');for(const [id,label] of STATUSES){const b=el('button','',label);b.type='button';b.setAttribute('role','radio');b.dataset.id=id;b.onclick=()=>{rk.status=id;setPref('status',id);loadRank(true);};st.append(b);}}
  for(const b of $('cats').children)b.setAttribute('aria-selected',String(b.dataset.id===rk.cat));for(const b of $('rankSort').children)b.setAttribute('aria-checked',String(b.dataset.id===rk.sort));for(const b of $('rankStatus').children)b.setAttribute('aria-checked',String(b.dataset.id===rk.status));}
 async function loadRank(reset){show('rank',true);rankControls();const list=$('rankList');
  if(reset){rk.page=1;rk.seen=new Set();list.textContent='';for(let i=0;i<5;i++){const li=el('li');li.append(el('div','ph'));list.append(li);}const sel=[...$('cats').children].find(b=>b.dataset.id===rk.cat);/* scroll only the chip row, never the page */if(sel){const c=$('cats');c.scrollLeft=Math.max(0,sel.offsetLeft-c.offsetLeft-(c.clientWidth-sel.offsetWidth)/2);}}
  rk.ctrl?.abort();const mine=rk.ctrl=new AbortController();$('rankMore').hidden=true;$('rankNote').textContent='';
  try{const r=await F.ranking(rk.kind,rk.cat,rk.sort,rk.status,rk.page,mine.signal);if(mine!==rk.ctrl||view!=='home')return;if(reset)list.textContent='';
   for(const it of r.items){if(rk.seen.has(it.title))continue;rk.seen.add(it.title);const li=el('li');li.append(row({...it,score:Number.isFinite(it.score)?(it.score/10).toFixed(1):'',meta:[it.genre,it.status,it.year&&it.year+'년',rk.sort==='popular'&&it.popularity?'관심 '+Number(it.popularity).toLocaleString('ko-KR')+'명':''].filter(Boolean).join(' · ')},rk.seen.size));list.append(li);}
   if(!list.children.length)list.append(el('li','empty','이 조건에 맞는 작품이 없습니다.'));
   $('rankMore').hidden=!r.more||rk.seen.size>=100;$('rankNote').textContent=rk.sort==='score'?`AniList 평점순 (관심 등록 ${rk.kind==='lnovel'?'300':'1,000'}명 이상인 작품만)`:rk.sort==='trend'?'AniList에서 요즘 관심이 몰리는 순서':'AniList 관심 등록 수 순서';}
  catch(e){if(e?.name==='AbortError'||mine!==rk.ctrl)return;if(reset)list.textContent='';list.append(el('li','empty','순위를 불러오지 못했습니다. 인터넷 연결이나 DNS 차단 앱을 확인하세요.'));}}
 $('rankMore').onclick=()=>{rk.page++;loadRank(false);};

 /* ---------- search ---------- */
 async function search(q){q=String(q||'').trim();if(!q){if(view==='search')restore();return;}
  view='search';clearView();show('goHome',true);show('results',true);$('resultCount').textContent='찾는 중';$('resultList').textContent='';
  sctrl?.abort();const mine=sctrl=new AbortController();
  try{const list=await F.search(q,mine.signal);if(mine!==sctrl||view!=='search')return;const box=$('resultList');box.textContent='';
   $('resultCount').textContent=list.length?`검색 결과 ${list.length}개 · AniList · Kitsu`:'검색 결과가 없습니다. 다른 이름이나 줄임말로 찾아보세요.';
   for(const r of list)box.append(row({...r,meta:[r.adult?'19':'',r.label,r.sub,r.year&&r.year+'년',r.status,r.genre].filter(Boolean).join(' · ')}));}
  catch(e){if(e?.name==='AbortError'||mine!==sctrl)return;$('resultCount').textContent='검색하지 못했습니다. 인터넷 연결이나 DNS 차단 앱을 확인하세요.';}}
 function restore(){if(info&&entry)render(entry);else if(info)openWork();else home();}

 /* ---------- navigation ---------- */
 function parse(){try{const h=decodeURIComponent(location.hash.slice(1));if(!h)return null;const v=JSON.parse(h);if(v&&typeof v==='object'&&(v.title||v.work))return {title:String(v.title||'').slice(0,200),work:String(v.work||'').slice(0,120),episode:String(v.episode||'').slice(0,20),kind:v.kind==='novel'?'novel':v.kind==='comic'?'comic':'',og:String(v.og||'').slice(0,200),heads:Array.isArray(v.heads)?v.heads.slice(0,4).map(x=>String(x).slice(0,80)):[],desc:String(v.desc||'').slice(0,240)};}catch{}return null;}
 function lookup(name,kind){name=String(name||'').trim();if(!name)return;sctrl?.abort();info={title:name,work:name,episode:'',kind:kind==='novel'?'novel':kind==='comic'?'comic':'',og:'',heads:[],desc:''};entry=null;$('name').value='';$('name').blur();
  history.pushState(null,'','#'+encodeURIComponent(JSON.stringify(info)));scrollTo(0,0);openWork();}
 function goHome(){sctrl?.abort();info=null;entry=null;$('name').value='';history.pushState(null,'',location.pathname);scrollTo(0,0);home();}
 addEventListener('popstate',()=>{sctrl?.abort();info=parse();entry=null;$('name').value='';scrollTo(0,0);info?openWork():home();});
 $('home').onclick=goHome;$('goHome').onclick=goHome;
 $('name').oninput=e=>{clearTimeout(stimer);const q=e.target.value;stimer=setTimeout(()=>search(q),q.trim()?320:0);};
 $('find').onsubmit=e=>{e.preventDefault();clearTimeout(stimer);search($('name').value);$('name').blur();};
 $('retry').onclick=()=>{info?build(true):home();};
 addEventListener('pagehide',()=>{ctrl?.abort();sctrl?.abort();});

 info=parse();info?openWork():home();
})();
