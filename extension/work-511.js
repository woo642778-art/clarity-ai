/* Clarity 5.11.0: the work information page (profile card, ratings with sources, spoiler-aware questions).
   5.12.0: works without an API key (public sources and answers from their facts); the key only adds AI research and free questions. */
(()=>{'use strict';const W=ClarityWorkAI,F=ClarityWorkFree,$=id=>document.getElementById(id);const FREE_DAYS=7;
 let info=null,entry=null,busy=false,ctrl=null,toastT=0;
 const toast=t=>{const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,2800);};
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const link=(url,text,cls)=>{const a=el('a',cls,text);a.href=url;a.target='_blank';a.rel='noreferrer';return a;};
 const host=u=>{try{return new URL(u).hostname.replace(/^www\.|^m\./,'');}catch{return '';}};
 const SITE={'namu.wiki':'나무위키','comic.naver.com':'네이버웹툰','series.naver.com':'네이버 시리즈','webtoon.kakao.com':'카카오웹툰','page.kakao.com':'카카오페이지','ridibooks.com':'리디','lezhin.com':'레진','bomtoon.com':'봄툰','toptoon.com':'탑툰','anilist.co':'AniList','mangaupdates.com':'MangaUpdates','myanimelist.net':'MyAnimeList','webtoons.com':'WEBTOON','wikipedia.org':'위키백과','kitsu.app':'Kitsu','kitsu.io':'Kitsu'};
 const siteName=u=>{const h=host(u);for(const [k,v] of Object.entries(SITE))if(h===k||h.endsWith('.'+k))return v;return h;};
 const STATUS={RELEASING:'연재 중',FINISHED:'완결',HIATUS:'휴재',NOT_YET_RELEASED:'연재 예정',CANCELLED:'연재 중단'};
 const GENRE={Action:'액션',Adventure:'모험',Comedy:'코미디',Drama:'드라마',Fantasy:'판타지',Horror:'공포',Mystery:'미스터리',Psychological:'심리',Romance:'로맨스','Sci-Fi':'SF','Slice of Life':'일상',Sports:'스포츠',Supernatural:'초자연',Thriller:'스릴러'};
 const show=(id,v)=>{$(id).hidden=!v;};
 function clearView(){for(const id of ['fresh','hero','ratings','pickBlock','synopsisBlock','hooksBlock','moreBlock','similarBlock','sourcesBlock','setup','error','recent','chat','composer','live','skeleton'])show(id,false);}

 function md(t){const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));const inline=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
  let html='',list=false;for(const raw of String(t||'').split('\n')){const l=raw.trim(),m=/^(?:[-*•]|\d+[.)])\s+(.*)/.exec(l);
   if(m){if(!list){html+='<ul>';list=true;}html+='<li>'+inline(m[1])+'</li>';continue;}if(list){html+='</ul>';list=false;}if(!l)continue;
   const h=/^#{1,4}\s+(.*)/.exec(l);html+='<p>'+(h?'<b>'+inline(h[1])+'</b>':inline(l))+'</p>';}
  if(list)html+='</ul>';return html;}

 function position(){const ep=info?.episode||'';show('pos',!!ep);if(!ep)return;$('posText').textContent=`지금 ${ep}를 읽는 중`;}
 async function spoilerNote(){const s=await W.settings();$('spoilers').checked=s.spoilers;$('posSub').textContent=s.spoilers?'스포일러를 포함해 답합니다':'이 회차 이후 내용은 숨깁니다';}

 function hero({title,alt,authors,chips,cover,color}){show('hero',true);$('title').textContent=title||W.workName(info);$('alt').textContent=alt||'';
  const by=$('by');by.textContent='';(authors||[]).slice(0,4).forEach((a,i)=>{if(i)by.append(' · ');if(a.role)by.append(a.role+' ');by.append(el('b','',a.name));});
  const c=$('chips');c.textContent='';for(const ch of chips||[])if(ch?.t)c.append(el('span','chip'+(ch.c?' '+ch.c:''),ch.t));
  const cv=$('cover');cv.style.backgroundImage=cover?`url("${cover.replace(/"/g,'%22')}")`:'';cv.style.backgroundColor=color||'';$('coverPh').textContent=cover?'':(title||W.workName(info)||'?').trim().charAt(0);}

 function ratingTiles(list,aiMode){const r=$('ratings');r.textContent='';for(const x of list){const a=link(x.url,'', 'rate');const b=el('b','',x.score);if(x.scale)b.append(el('small','','/'+x.scale));const sp=el('span','',x.source||siteName(x.url));if(x.votes)sp.append(el('em','',(x.label||(x.source==='AniList'?'관심 등록':'평가'))+' '+Number(x.votes).toLocaleString('ko-KR')+'명'));a.append(b,sp);r.append(a);}
  if(!list.length&&aiMode)r.append(el('div','rate none','출처에서 확인된 평점이 없습니다. 지금은 별점을 보여 주지 않는 플랫폼이 많습니다.'));show('ratings',list.length>0||aiMode);}

 function anilistRating(a){if(!a||!Number.isFinite(a.score))return null;return {source:'AniList',score:(a.score/10).toFixed(1),scale:'10',url:a.url};}

 function render(e){entry=e;const c=e.card||{};clearView();position();
  if(!c.found){show('error',true);$('retry').hidden=e.mode!=='free';$('errorText').textContent=(c.note||'이 작품을 찾지 못했습니다.')+' 위 칸에서 작품명을 고쳐 다시 찾아보세요.';
   const pk=$('pick');pk.textContent='';for(const t of e.candidates||[]){const b=el('button','',t);b.type='button';b.onclick=()=>lookup(t,info?.episode||'');pk.append(b);}show('pickBlock',pk.children.length>0);setupCard();return;}
  const live=/연재\s*중/.test(c.status||'')?'live':/완결/.test(c.status||'')?'done':'';
  hero({title:c.title,alt:(c.alt_titles||[]).slice(0,3).join(' · '),authors:c.authors,cover:e.anilist?.cover||'',color:e.anilist?.color||'',
   chips:[{t:c.platform},{t:c.status,c:live},{t:c.schedule},{t:c.episodes},{t:c.start_year?String(c.start_year).replace(/년?$/,'년'):''},{t:c.age_rating},...(c.genres||[]).slice(0,5).map(g=>({t:g}))]});
  const rates=[...(c.ratings||[])];const ar=anilistRating(e.anilist);if(ar&&!rates.some(x=>host(x.url).endsWith('anilist.co')))rates.push(ar);ratingTiles(rates,e.mode!=='free');
  const syn=c.synopsis||c.synopsis_en||'';$('synopsis').textContent=syn;$('synopsisHead').textContent=c.synopsis||!c.synopsis_en?'줄거리':'영문 소개';$('synopsisFrom').textContent=c.synopsis_source?c.synopsis_source+' 기준':c.synopsis_en&&!c.synopsis?'한국어 소개를 찾지 못해 AniList·MangaUpdates의 영문 소개를 보여 줍니다':'';show('synopsisBlock',!!syn);
  const hk=$('hooks');hk.textContent='';(c.hooks||[]).forEach(h=>hk.append(el('li','',h)));show('hooksBlock',(c.hooks||[]).length>0);
  const mo=$('more');mo.textContent='';if(c.original)mo.append(el('li','','원작: '+c.original));(c.adaptations||[]).forEach(a=>mo.append(el('li','',a)));show('moreBlock',mo.children.length>0);
  const si=$('similar');si.textContent='';for(const s of c.similar||[]){const b=el('button','sim');b.type='button';b.append(el('b','',s.title),el('span','',s.reason));b.onclick=()=>lookup(s.title,'');si.append(b);}show('similarBlock',si.children.length>0);
  const so=$('sources');so.textContent='';const urls=[...(c.official_url?[{url:c.official_url,title:'공식'}]:[]),...(c.sources||[])];const seen=new Set();for(const s of urls){if(!/^https?:/.test(s.url)||seen.has(s.url))continue;seen.add(s.url);const sn=siteName(s.url),t=String(s.title||'').trim();so.append(link(s.url,t&&t!==sn&&!t.includes(sn)?sn+' · '+t.slice(0,40):sn));}
  $('note').textContent=c.note||'';show('note',!!c.note);
  const m=$('meta'),day=new Date(e.researched||Date.now()).toLocaleDateString('ko-KR');
  if(e.mode==='free'){m.textContent=`공개 자료로 정리 · ${day} · `;const again=el('button','','새로 고침');again.type='button';again.onclick=()=>freeProfile(true);m.append(again);W.settings().then(s=>{if(!s.key)return;m.append(' · ');const ai=el('button','','AI로 더 자세히 조사');ai.type='button';ai.onclick=()=>research(true);m.append(ai);});}
  else{m.textContent=`${(W.MODELS[e.model]||W.MODELS[W.DEFAULT_MODEL]).label} 모델로 조사 · ${day}${e.cost?` · 약 $${e.cost.toFixed(2)}`:''} · `;const again=el('button','','다시 조사');again.type='button';again.onclick=()=>research(true);m.append(again);}
  show('sourcesBlock',true);chat();setupCard();}
 async function setupCard(){const s=await W.settings();show('setup',!s.key);}

 /* ---------- questions ---------- */
 function quick(ai){const q=$('quick');q.textContent='';const ep=info?.episode;
  const items=!ai?F.QUICK:[[ep?`${ep}까지 줄거리`:'줄거리 요약',ep?`${ep}까지의 줄거리를 핵심만 요약해 줘.`:'지금까지 알려진 줄거리를 핵심만 요약해 줘.'],['등장인물','주요 등장인물과 관계를 정리해 줘.'],['연재·완결','지금 연재 상태, 연재 요일, 총 회차를 알려 줘.'],['원작과 차이','원작이 있다면 원작과 웹툰의 차이를 알려 줘.'],['비슷한 작품','이 작품을 재밌게 본 사람에게 맞는 작품을 추천해 줘.'],['작가의 다른 작품','작가의 다른 작품을 알려 줘.']];
  for(const [t,v] of items){const b=el('button','',t);b.type='button';b.onclick=()=>send(v);q.append(b);}}
 function bubble(item){const th=$('thread');th.append(el('div','msg q',item.q));const a=el('div','msg a');a.innerHTML=md(item.a);if(item.cites?.length){const c=el('div','cites');for(const x of item.cites)c.append(link(x.url,siteName(x.url)));a.append(c);}if(item.local)a.append(el('span','local','공개 자료에서 찾은 답'));th.append(a);}
 async function chat(){const s=await W.settings();if(!entry?.card?.found){show('chat',false);show('composer',false);return;}
  show('chat',true);show('composer',true);quick(!!s.key);$('chatHead').textContent=s.key?'AI에게 묻기':'물어보기';$('q').placeholder=s.key?'이 작품에 대해 물어보세요':'작가, 완결 여부, 원작, 추천 등을 물어보세요';$('thread').textContent='';(entry.chat||[]).forEach(bubble);await spoilerNote();}
 async function send(text){text=String(text||'').trim();if(!text||busy||!entry)return;busy=true;$('send').disabled=true;$('q').value='';fit();
  const th=$('thread');th.append(el('div','msg q',text));const a=el('div','msg a'),st=el('div','st');st.append(el('i'),el('span','','생각하는 중'));a.append(st);th.append(a);a.scrollIntoView({block:'end',behavior:'smooth'});
  let live='',raf=0;const st0=await W.settings();
  if(!st0.key){const item=F.answer(entry,text,{episode:info?.episode||'',spoilers:st0.spoilers});a.innerHTML=md(item.a);if(item.cites.length){const c=el('div','cites');for(const x of item.cites)c.append(link(x.url,siteName(x.url)));a.append(c);}a.append(el('span','local','공개 자료에서 찾은 답'));
   entry.chat=[...(entry.chat||[]),item].slice(-30);await W.putCache(info,{chat:entry.chat});busy=false;$('send').disabled=false;return;}
  ctrl=new AbortController();
  try{const item=await W.ask(info,entry,text,{signal:ctrl.signal,onEvent:ev=>{if(ev.type==='search')st.lastChild.textContent='검색: '+ev.query;else if(ev.type==='results')st.lastChild.textContent=`자료 ${ev.count}건 확인`;else if(ev.type==='text'){live+=ev.text;if(!raf)raf=requestAnimationFrame(()=>{raf=0;a.innerHTML=md(live);a.append(st);});}}});
   cancelAnimationFrame(raf);a.innerHTML=md(item.a||'답변을 받지 못했습니다.');if(item.cites.length){const c=el('div','cites');for(const x of item.cites)c.append(link(x.url,siteName(x.url)));a.append(c);}}
  catch(e){cancelAnimationFrame(raf);a.className='msg a err';a.textContent=W.explain(e);}
  finally{busy=false;$('send').disabled=false;ctrl=null;}}
 const fit=()=>{const t=$('q');t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px';};

 /* ---------- research ---------- */
 async function research(force){if(busy)return;const s=await W.settings();if(!s.key){openSettings();return;}
  busy=true;clearView();position();show('live',true);show('skeleton',true);$('liveText').textContent='공식 플랫폼과 나무위키에서 찾는 중';
  ctrl=new AbortController();
  try{const e=await W.research(info,{signal:ctrl.signal,onEvent:ev=>{if(ev.type==='search')$('liveText').textContent='검색: '+ev.query;else if(ev.type==='results')$('liveText').textContent=`자료 ${ev.count}건 확인, 정리하는 중`;}});busy=false;render(e);}
  catch(e){busy=false;const old=await W.cached(info);if(old?.card?.found){render(old);toast(W.explain(e));}else{clearView();position();show('error',true);$('retry').hidden=false;$('errorText').textContent=W.explain(e);}}
  finally{busy=false;ctrl=null;}}

 async function freeProfile(force){if(busy)return;busy=true;clearView();position();show('live',true);show('skeleton',true);$('liveText').textContent='AniList · MangaUpdates · 위키백과에서 찾는 중';ctrl=new AbortController();
  try{const old=await W.cached(info);const e=await F.profile(info,W.workName(info),{signal:ctrl.signal});if(old?.chat?.length)e.chat=old.chat;await W.putCache(info,e);busy=false;render(e);}
  catch(e){busy=false;clearView();position();show('error',true);$('retry').hidden=false;$('errorText').textContent='공개 자료를 불러오지 못했습니다: '+W.explain(e);}
  finally{busy=false;ctrl=null;}}

 async function open(){clearView();position();if(!info){await recent();return;}
  const e=await W.cached(info),s=await W.settings();
  const stale=e?.mode==='free'&&(e.v!==514||Date.now()-(e.researched||0)>FREE_DAYS*864e5);/* profiles from older versions of the lookup are rebuilt */
  if(e?.card&&!stale){render(e);return;}
  if(s.key){research(false);return;}
  freeProfile(false);}

 async function freshList(){const box=$('freshRow');show('fresh',true);if(!box.children.length){for(let i=0;i<4;i++){const s=el('div','fw');s.append(el('i'));box.append(s);}}
  try{const list=await F.fresh();box.textContent='';for(const f of list){const b=el('button','fw');b.type='button';const i=el('i');if(f.cover)i.style.backgroundImage=`url("${f.cover.replace(/"/g,'%22')}")`;else i.style.backgroundColor=f.color||'';if(Number.isFinite(f.score))i.append(el('em','',(f.score/10).toFixed(1)));
   b.append(i,el('b','',f.title),el('span','',[f.genre,f.start&&f.start+' 시작'].filter(Boolean).join(' · ')));b.onclick=()=>lookup(f.title,'');box.append(b);}show('fresh',list.length>0);}
  catch{show('fresh',false);}}
 async function recent(){freshList();show('recent',true);const list=await W.recent(),box=$('recentList');box.textContent='';show('recentEmpty',!list.length);
  for(const r of list){const b=el('button','rec');b.type='button';const i=el('i');if(r.anilist?.cover)i.style.backgroundImage=`url("${r.anilist.cover.replace(/"/g,'%22')}")`;const t=el('div');t.append(el('b','',r.card.title||r.name),el('span','',[r.card.platform,r.card.status].filter(Boolean).join(' · ')));b.append(i,t);b.onclick=()=>lookup(r.name,'');box.append(b);}}

 function lookup(name,episode){name=String(name||'').trim();if(!name)return;info={title:name,work:name,episode:episode||'',og:'',heads:[],desc:''};$('name').value=name;history.replaceState(null,'','#'+encodeURIComponent(JSON.stringify(info)));scrollTo(0,0);open();}

 /* ---------- settings ---------- */
 async function openSettings(){const s=await W.settings();$('key').value=s.key;$('key').type='password';$('showKey').textContent='보기';const box=$('models');box.textContent='';
  for(const [id,m] of Object.entries(W.MODELS)){const l=el('label'),r=el('input');r.type='radio';r.name='model';r.value=id;r.checked=id===s.model;const d=el('div');const b=el('b','',m.label);const sm=el('small','',m.sub);d.append(b,sm);l.append(r,d);box.append(l);}
  const month=new Date().toISOString().slice(0,7);$('spend').textContent=`이번 달 Clarity 추정 사용액: $${(s.month===month?s.spent:0).toFixed(2)} (실제 청구액은 Anthropic 콘솔에서 확인하세요)`;
  $('deleteKey').hidden=!s.key;$('settings').showModal();}
 $('openSettings').onclick=openSettings;$('goFresh').onclick=()=>{info=null;entry=null;$('name').value='';history.replaceState(null,'',location.pathname);scrollTo(0,0);open();};$('setupKey').onclick=openSettings;
 $('showKey').onclick=()=>{const k=$('key');k.type=k.type==='password'?'text':'password';$('showKey').textContent=k.type==='password'?'보기':'숨기기';};
 $('saveKey').onclick=async()=>{const key=$('key').value.trim(),model=document.querySelector('input[name=model]:checked')?.value||W.DEFAULT_MODEL;
  if(key&&!/^sk-ant-/.test(key)){toast('Anthropic API 키는 sk-ant- 로 시작합니다.');return;}
  const before=await W.settings();await W.saveSettings({key,model});$('settings').close();toast(key?'저장했습니다.':'키를 지웠습니다.');
  if(key&&!before.key&&info&&(!entry?.card||entry.mode==='free'))research(false);else if(entry)render(entry);};
 $('deleteKey').onclick=async()=>{await W.saveSettings({key:''});$('settings').close();toast('키를 삭제했습니다. 기본 모드로 계속 쓸 수 있습니다.');if(entry)render(entry);};

 $('spoilers').onchange=async e=>{await W.saveSettings({spoilers:e.target.checked});await spoilerNote();toast(e.target.checked?'스포일러를 포함해 답합니다.':'읽은 회차 이후 내용은 숨깁니다.');};
 $('find').onsubmit=e=>{e.preventDefault();const name=$('name').value.trim();if(name)lookup(name,info?.episode||'');};
 $('composer').onsubmit=e=>{e.preventDefault();send($('q').value);};
 $('q').oninput=fit;$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send($('q').value);}};
 $('retry').onclick=async()=>{if(!info)return open();const s=await W.settings();s.key?research(false):freeProfile(true);};
 addEventListener('pagehide',()=>ctrl?.abort());
 addEventListener('hashchange',()=>{const v=parse();if(v&&W.workName(v)!==W.workName(info||{})){info=v;$('name').value=W.workName(info);open();}});

 function parse(){try{const h=decodeURIComponent(location.hash.slice(1));if(!h)return null;const v=JSON.parse(h);if(v&&typeof v==='object'&&(v.title||v.work))return {title:String(v.title||'').slice(0,200),work:String(v.work||'').slice(0,120),episode:String(v.episode||'').slice(0,20),og:String(v.og||'').slice(0,200),heads:Array.isArray(v.heads)?v.heads.slice(0,4).map(x=>String(x).slice(0,80)):[],desc:String(v.desc||'').slice(0,240)};}catch{}return null;}
 info=parse();
 if(info)$('name').value=W.workName(info);
 spoilerNote();open();
})();
