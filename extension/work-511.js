/* Clarity 5.11.0: the work information page (profile card, ratings with sources, spoiler-aware questions). */
(()=>{'use strict';const W=ClarityWorkAI,$=id=>document.getElementById(id);
 let info=null,entry=null,busy=false,ctrl=null,toastT=0;
 const toast=t=>{const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,2800);};
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const link=(url,text,cls)=>{const a=el('a',cls,text);a.href=url;a.target='_blank';a.rel='noreferrer';return a;};
 const host=u=>{try{return new URL(u).hostname.replace(/^www\.|^m\./,'');}catch{return '';}};
 const SITE={'namu.wiki':'나무위키','comic.naver.com':'네이버웹툰','series.naver.com':'네이버 시리즈','webtoon.kakao.com':'카카오웹툰','page.kakao.com':'카카오페이지','ridibooks.com':'리디','lezhin.com':'레진','bomtoon.com':'봄툰','toptoon.com':'탑툰','anilist.co':'AniList','mangaupdates.com':'MangaUpdates','myanimelist.net':'MyAnimeList','webtoons.com':'WEBTOON'};
 const siteName=u=>{const h=host(u);for(const [k,v] of Object.entries(SITE))if(h===k||h.endsWith('.'+k))return v;return h;};
 const STATUS={RELEASING:'연재 중',FINISHED:'완결',HIATUS:'휴재',NOT_YET_RELEASED:'연재 예정',CANCELLED:'연재 중단'};
 const GENRE={Action:'액션',Adventure:'모험',Comedy:'코미디',Drama:'드라마',Fantasy:'판타지',Horror:'공포',Mystery:'미스터리',Psychological:'심리',Romance:'로맨스','Sci-Fi':'SF','Slice of Life':'일상',Sports:'스포츠',Supernatural:'초자연',Thriller:'스릴러'};
 const show=(id,v)=>{$(id).hidden=!v;};
 function clearView(){for(const id of ['hero','ratings','synopsisBlock','hooksBlock','moreBlock','similarBlock','sourcesBlock','setup','error','recent','chat','composer','live','skeleton'])show(id,false);}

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

 function ratingTiles(list,aiMode){const r=$('ratings');r.textContent='';for(const x of list){const a=link(x.url,'', 'rate');const b=el('b','',x.score);if(x.scale)b.append(el('small','','/'+x.scale));a.append(b,el('span','',x.source||siteName(x.url)));r.append(a);}
  if(!list.length&&aiMode)r.append(el('div','rate none','출처에서 확인된 평점이 없습니다. 지금은 별점을 보여 주지 않는 플랫폼이 많습니다.'));show('ratings',list.length>0||aiMode);}

 function anilistRating(a){if(!a||!Number.isFinite(a.score))return null;return {source:'AniList',score:(a.score/10).toFixed(1),scale:'10',url:a.url};}

 function renderFree(hit){const chips=[{t:STATUS[hit.status]||''},{t:hit.chapters?hit.chapters+'화':''},{t:hit.year?hit.year+'년':''},...hit.genres.slice(0,4).map(g=>({t:GENRE[g]||g})),{t:'AniList 정보',c:'src'}];
  hero({title:hit.titles[0],alt:hit.titles.slice(1,3).join(' · '),authors:hit.staff.slice(0,2).map(s=>({role:/story|original/i.test(s.role)?'글':/art/i.test(s.role)?'그림':'',name:s.name})),chips,cover:hit.cover,color:hit.color});
  const r=anilistRating(hit);ratingTiles(r?[r]:[],false);}

 function render(e){entry=e;const c=e.card||{};clearView();position();
  if(!c.found){show('error',true);$('errorText').textContent=(c.note||'이 작품을 찾지 못했습니다.')+' 위 칸에서 작품명을 고쳐 다시 조사해 보세요.';show('sourcesBlock',false);return;}
  const live=/연재\s*중/.test(c.status||'')?'live':/완결/.test(c.status||'')?'done':'';
  hero({title:c.title,alt:(c.alt_titles||[]).slice(0,3).join(' · '),authors:c.authors,cover:e.anilist?.cover||'',color:e.anilist?.color||'',
   chips:[{t:c.platform},{t:c.status,c:live},{t:c.schedule},{t:c.episodes},{t:c.start_year?String(c.start_year).replace(/년?$/,'년'):''},{t:c.age_rating},...(c.genres||[]).slice(0,5).map(g=>({t:g}))]});
  const rates=[...(c.ratings||[])];const ar=anilistRating(e.anilist);if(ar&&!rates.some(x=>host(x.url).endsWith('anilist.co')))rates.push(ar);ratingTiles(rates,true);
  $('synopsis').textContent=c.synopsis||'';show('synopsisBlock',!!c.synopsis);
  const hk=$('hooks');hk.textContent='';(c.hooks||[]).forEach(h=>hk.append(el('li','',h)));show('hooksBlock',(c.hooks||[]).length>0);
  const mo=$('more');mo.textContent='';if(c.original)mo.append(el('li','','원작: '+c.original));(c.adaptations||[]).forEach(a=>mo.append(el('li','',a)));show('moreBlock',mo.children.length>0);
  const si=$('similar');si.textContent='';for(const s of c.similar||[]){const b=el('button','sim');b.type='button';b.append(el('b','',s.title),el('span','',s.reason));b.onclick=()=>lookup(s.title,'');si.append(b);}show('similarBlock',si.children.length>0);
  const so=$('sources');so.textContent='';const urls=[...(c.official_url?[{url:c.official_url,title:'공식'}]:[]),...(c.sources||[])];const seen=new Set();for(const s of urls){if(!/^https?:/.test(s.url)||seen.has(s.url))continue;seen.add(s.url);const sn=siteName(s.url),t=String(s.title||'').trim();so.append(link(s.url,t&&t!==sn&&!t.includes(sn)?sn+' · '+t.slice(0,40):sn));}
  $('note').textContent=c.note||'';show('note',!!c.note);
  const m=$('meta');m.textContent=`${(W.MODELS[e.model]||W.MODELS[W.DEFAULT_MODEL]).label} 모델로 조사 · ${new Date(e.researched||Date.now()).toLocaleDateString('ko-KR')}${e.cost?` · 약 $${e.cost.toFixed(2)}`:''} · `;
  const again=el('button','','다시 조사');again.type='button';again.onclick=()=>research(true);m.append(again);show('sourcesBlock',true);
  chat();}

 /* ---------- questions ---------- */
 function quick(){const q=$('quick');q.textContent='';const ep=info?.episode;
  const items=[[ep?`${ep}까지 줄거리`:'줄거리 요약',ep?`${ep}까지의 줄거리를 핵심만 요약해 줘.`:'지금까지 알려진 줄거리를 핵심만 요약해 줘.'],['등장인물','주요 등장인물과 관계를 정리해 줘.'],['연재·완결','지금 연재 상태, 연재 요일, 총 회차를 알려 줘.'],['원작과 차이','원작이 있다면 원작과 웹툰의 차이를 알려 줘.'],['비슷한 작품','이 작품을 재밌게 본 사람에게 맞는 작품을 추천해 줘.'],['작가의 다른 작품','작가의 다른 작품을 알려 줘.']];
  for(const [t,v] of items){const b=el('button','',t);b.type='button';b.onclick=()=>send(v);q.append(b);}}
 function bubble(item){const th=$('thread');th.append(el('div','msg q',item.q));const a=el('div','msg a');a.innerHTML=md(item.a);if(item.cites?.length){const c=el('div','cites');for(const x of item.cites)c.append(link(x.url,siteName(x.url)));a.append(c);}th.append(a);}
 async function chat(){const s=await W.settings();if(!s.key||!entry?.card?.found){show('chat',false);show('composer',false);return;}
  show('chat',true);show('composer',true);quick();$('thread').textContent='';(entry.chat||[]).forEach(bubble);await spoilerNote();}
 async function send(text){text=String(text||'').trim();if(!text||busy||!entry)return;busy=true;$('send').disabled=true;$('q').value='';fit();
  const th=$('thread');th.append(el('div','msg q',text));const a=el('div','msg a'),st=el('div','st');st.append(el('i'),el('span','','생각하는 중'));a.append(st);th.append(a);a.scrollIntoView({block:'end',behavior:'smooth'});
  let live='',raf=0;ctrl=new AbortController();
  try{const item=await W.ask(info,entry,text,{signal:ctrl.signal,onEvent:ev=>{if(ev.type==='search')st.lastChild.textContent='검색: '+ev.query;else if(ev.type==='results')st.lastChild.textContent=`자료 ${ev.count}건 확인`;else if(ev.type==='text'){live+=ev.text;if(!raf)raf=requestAnimationFrame(()=>{raf=0;a.innerHTML=md(live);a.append(st);});}}});
   cancelAnimationFrame(raf);a.innerHTML=md(item.a||'답변을 받지 못했습니다.');if(item.cites.length){const c=el('div','cites');for(const x of item.cites)c.append(link(x.url,siteName(x.url)));a.append(c);}}
  catch(e){cancelAnimationFrame(raf);a.className='msg a err';a.textContent=W.explain(e);}
  finally{busy=false;$('send').disabled=false;ctrl=null;}}
 const fit=()=>{const t=$('q');t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px';};

 /* ---------- research ---------- */
 async function research(force){if(busy)return;const s=await W.settings();if(!s.key){openSettings();return;}
  busy=true;clearView();position();show('live',true);show('skeleton',true);$('liveText').textContent='공식 플랫폼과 나무위키에서 찾는 중';
  // Show whatever AniList knows while Claude researches.
  W.freeLookup(info).then(r=>{if(busy&&r.hit)renderFree(r.hit);}).catch(()=>{});
  ctrl=new AbortController();
  try{const e=await W.research(info,{signal:ctrl.signal,onEvent:ev=>{if(ev.type==='search')$('liveText').textContent='검색: '+ev.query;else if(ev.type==='results')$('liveText').textContent=`자료 ${ev.count}건 확인, 정리하는 중`;}});busy=false;render(e);}
  catch(e){busy=false;clearView();position();show('error',true);$('retry').hidden=false;$('errorText').textContent=W.explain(e);}
  finally{busy=false;ctrl=null;}}

 async function open(){clearView();position();if(!info){await recent();return;}
  const e=await W.cached(info);if(e?.card){render(e);return;}
  const s=await W.settings();if(s.key){research(false);return;}
  show('live',true);$('liveText').textContent='AniList에서 찾는 중';
  try{const r=await W.freeLookup(info);show('live',false);if(r.hit)renderFree(r.hit);else{show('error',true);$('errorText').textContent='키 없이 볼 수 있는 정보(AniList)에서 이 작품을 찾지 못했습니다.';$('retry').hidden=true;}}
  catch{show('live',false);}
  show('setup',true);}

 async function recent(){show('recent',true);const list=await W.recent(),box=$('recentList');box.textContent='';show('recentEmpty',!list.length);
  for(const r of list){const b=el('button','rec');b.type='button';const i=el('i');if(r.anilist?.cover)i.style.backgroundImage=`url("${r.anilist.cover.replace(/"/g,'%22')}")`;const t=el('div');t.append(el('b','',r.card.title||r.name),el('span','',[r.card.platform,r.card.status].filter(Boolean).join(' · ')));b.append(i,t);b.onclick=()=>lookup(r.name,'');box.append(b);}}

 function lookup(name,episode){name=String(name||'').trim();if(!name)return;info={title:name,work:name,episode:episode||'',og:'',heads:[],desc:''};$('name').value=name;history.replaceState(null,'','#'+encodeURIComponent(JSON.stringify(info)));scrollTo(0,0);open();}

 /* ---------- settings ---------- */
 async function openSettings(){const s=await W.settings();$('key').value=s.key;$('key').type='password';$('showKey').textContent='보기';const box=$('models');box.textContent='';
  for(const [id,m] of Object.entries(W.MODELS)){const l=el('label'),r=el('input');r.type='radio';r.name='model';r.value=id;r.checked=id===s.model;const d=el('div');const b=el('b','',m.label);const sm=el('small','',m.sub);d.append(b,sm);l.append(r,d);box.append(l);}
  const month=new Date().toISOString().slice(0,7);$('spend').textContent=`이번 달 Clarity 추정 사용액: $${(s.month===month?s.spent:0).toFixed(2)} (실제 청구액은 Anthropic 콘솔에서 확인하세요)`;
  $('deleteKey').hidden=!s.key;$('settings').showModal();}
 $('openSettings').onclick=openSettings;$('setupKey').onclick=openSettings;
 $('showKey').onclick=()=>{const k=$('key');k.type=k.type==='password'?'text':'password';$('showKey').textContent=k.type==='password'?'보기':'숨기기';};
 $('saveKey').onclick=async()=>{const key=$('key').value.trim(),model=document.querySelector('input[name=model]:checked')?.value||W.DEFAULT_MODEL;
  if(key&&!/^sk-ant-/.test(key)){toast('Anthropic API 키는 sk-ant- 로 시작합니다.');return;}
  const before=await W.settings();await W.saveSettings({key,model});$('settings').close();toast(key?'저장했습니다.':'키를 지웠습니다.');
  if(key&&!before.key&&info&&!entry?.card)research(false);else if(entry)chat();};
 $('deleteKey').onclick=async()=>{await W.saveSettings({key:''});$('settings').close();toast('키를 삭제했습니다.');show('chat',false);show('composer',false);};

 $('spoilers').onchange=async e=>{await W.saveSettings({spoilers:e.target.checked});await spoilerNote();toast(e.target.checked?'스포일러를 포함해 답합니다.':'읽은 회차 이후 내용은 숨깁니다.');};
 $('find').onsubmit=e=>{e.preventDefault();const name=$('name').value.trim();if(name)lookup(name,info?.episode||'');};
 $('composer').onsubmit=e=>{e.preventDefault();send($('q').value);};
 $('q').oninput=fit;$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send($('q').value);}};
 $('retry').onclick=()=>{info?research(false):open();};
 addEventListener('pagehide',()=>ctrl?.abort());

 try{const h=decodeURIComponent(location.hash.slice(1));if(h){const v=JSON.parse(h);if(v&&typeof v==='object'&&(v.title||v.work))info={title:String(v.title||'').slice(0,200),work:String(v.work||'').slice(0,120),episode:String(v.episode||'').slice(0,20),og:String(v.og||'').slice(0,200),heads:Array.isArray(v.heads)?v.heads.slice(0,4).map(x=>String(x).slice(0,80)):[],desc:String(v.desc||'').slice(0,240)};}}catch{}
 if(info)$('name').value=W.workName(info);
 spoilerNote();open();
})();
