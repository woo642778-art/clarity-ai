/* Clarity 5.9.5: separate bookmark page, cards with cover, title, episode, site and reading progress. */
(()=>{'use strict';const C=ClarityReader41,$=id=>document.getElementById(id);let all=[],toastT=0;
 const toast=t=>{const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,2600);};
 const when=t=>{const d=new Date(t),n=new Date(),diff=(n-d)/1000;if(diff<3600)return Math.max(1,Math.round(diff/60))+'분 전';if(diff<86400)return Math.round(diff/3600)+'시간 전';if(diff<86400*7)return Math.round(diff/86400)+'일 전';return (d.getMonth()+1)+'/'+d.getDate();};
 const trash='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z"/></svg>';
 function card(b){const el=document.createElement('article');el.className='card';const pct=Number.isFinite(b.progress)?Math.round(b.progress*100):null;const work=b.work||b.title||b.host,ep=b.episode||'';
  const cover=document.createElement('button');cover.className='cover';cover.type='button';cover.setAttribute('aria-label',work+' 이어 읽기');
  if(b.thumb||b.thumbUrl){const im=document.createElement('img');im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';im.src=b.thumb||b.thumbUrl;im.onerror=()=>{im.remove();cover.prepend(ph(work));};cover.append(im);}else cover.append(ph(work));
  const site=document.createElement('span');site.className='chip site';site.textContent=b.host;cover.append(site);
  if(pct!==null){const p=document.createElement('span');p.className='chip pct';p.textContent=pct+'%';cover.append(p);const bar=document.createElement('div');bar.className='prog';const f=document.createElement('span');f.style.width=pct+'%';bar.append(f);cover.append(bar);}
  const body=document.createElement('div');body.className='body';const t=document.createElement('button');t.className='title';t.type='button';t.textContent=work;const e=document.createElement('div');e.className='ep';e.textContent=ep||(pct!==null?'읽던 위치 저장됨':'위치 없음');
  const foot=document.createElement('div');foot.className='foot';const w=document.createElement('span');w.textContent=when(b.at);const del=document.createElement('button');del.className='del';del.type='button';del.innerHTML=trash+'<span>삭제</span>';
  del.onclick=async()=>{await C.removeBookmark(b.id);all=all.filter(x=>x.id!==b.id);render();toast('북마크를 삭제했습니다.');};foot.append(w,del);body.append(t,e,foot);
  cover.onclick=t.onclick=()=>open(b);el.append(cover,body);return el;}
 function ph(work){const d=document.createElement('span');d.className='ph';d.textContent=(work||'?').trim().charAt(0)||'?';return d;}
 async function open(b){try{const target=await C.bookmarkTarget(b);await C.setBookmarkPending(b,target);if(target!==b.url)toast('사이트 주소가 바뀌어 새 주소로 엽니다.');location.href=target;}catch(e){toast('열지 못했습니다: '+(e.message||e));}}
 function render(){const q=$('q').value.trim().toLowerCase(),sort=$('sort').value;let list=all.filter(b=>!q||((b.work||'')+' '+(b.title||'')+' '+b.host).toLowerCase().includes(q));
  if(sort==='title')list=[...list].sort((a,b)=>(a.work||a.title||'').localeCompare(b.work||b.title||'','ko'));else if(sort==='site')list=[...list].sort((a,b)=>a.host.localeCompare(b.host)||b.at-a.at);
  const g=$('grid');g.textContent='';for(const b of list)g.append(card(b));$('empty').hidden=all.length>0;$('count').textContent=all.length?(q?list.length+' / ':'')+all.length+'개':'';$('clearAll').disabled=!all.length;if(all.length&&!list.length)$('count').textContent='찾는 북마크가 없습니다';}
 $('q').oninput=render;$('sort').onchange=render;
 $('clearAll').onclick=async()=>{if(!all.length||!confirm('북마크 '+all.length+'개를 모두 지울까요?'))return;await C.clearBookmarks();all=[];render();toast('북마크를 비웠습니다.');};
 (async()=>{try{all=await C.bookmarks();}catch{all=[];}render();})();
})();
