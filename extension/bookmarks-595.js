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
 /* 5.20.0: complete backup (bookmarks with covers, reading positions of every site, the site address index) and its import.
    Import only adds what is missing; nothing is removed or overwritten. */
 const KEEP=k=>k==='clarityBookmarks594'||/^clarityReader41:/.test(k)||/^clarityFamily56:/.test(k);
 async function exportText(){const everything=(await C.storage('get',null))||{};const data={};for(const [k,v] of Object.entries(everything))if(KEEP(k))data[k]=v;return JSON.stringify({kind:'clarity-backup',v:1,at:Date.now(),data});}
 async function importText(text){let j;try{j=JSON.parse(String(text||'').trim());}catch{throw Error('백업 글을 읽지 못했습니다. 복사한 글 전체를 붙여 넣었는지 확인하세요.');}
  if(j?.kind!=='clarity-backup'||!j.data)throw Error('Clarity 백업이 아닙니다.');const cur=(await C.storage('get',Object.keys(j.data).filter(KEEP)))||{};const out={};let nb=0,nr=0;
  for(const [k,v] of Object.entries(j.data)){if(!KEEP(k))continue;
   if(k==='clarityBookmarks594'){const list=Array.isArray(cur[k])?cur[k]:[],have=new Set(list.map(b=>C.page(b.url)));const add=(Array.isArray(v)?v:[]).filter(b=>b&&C.url(b.url)&&!have.has(C.page(b.url)));nb=add.length;if(add.length)out[k]=[...list,...add].sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,300);}
   else if(/^clarityReader41:/.test(k)){const c=cur[k]&&typeof cur[k]==='object'?cur[k]:{};const rows=Array.isArray(c.rows)?c.rows:[],known=new Set(rows.map(r=>r.url));const add=(Array.isArray(v?.rows)?v.rows:[]).filter(r=>r&&typeof r.url==='string'&&!known.has(r.url));nr+=add.length;if(add.length||!cur[k])out[k]={...v,...c,rows:[...rows,...add].sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,30)};}
   else if(/^clarityFamily56:/.test(k)){const c=cur[k]?.origins||{};out[k]={...(v||{}),...(cur[k]||{}),origins:{...(v?.origins||{}),...c}};}}
  if(Object.keys(out).length)await C.storage('set',out);return {nb,nr};}
 const after=r=>{toast(r.nb||r.nr?`북마크 ${r.nb}개, 읽던 위치 ${r.nr}개를 가져왔습니다.`:'이미 모두 들어 있습니다.');C.bookmarks().then(l=>{all=l;render();});};
 $('backupBtn').onclick=()=>{$('backup').hidden=!$('backup').hidden;};
 $('exportFile').onclick=async()=>{try{const t=await exportText();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));a.download='clarity-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);toast('백업 파일을 저장했습니다. 저장 창이 안 뜨면 복사를 쓰세요.');}catch(e){toast('저장하지 못했습니다: '+(e.message||e));}};
 $('exportCopy').onclick=async()=>{try{const t=await exportText();try{await navigator.clipboard.writeText(t);toast('백업을 복사했습니다. 메모 앱 등에 붙여 넣어 보관하세요.');}catch{const p=$('pasteBox');p.hidden=false;p.value=t;p.select();toast('아래 글을 길게 눌러 전체 선택한 뒤 복사하세요.');}}catch(e){toast('복사하지 못했습니다: '+(e.message||e));}};
 $('importFile').onclick=()=>$('importInput').click();
 $('importInput').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{after(await importText(await f.text()));}catch(err){toast(err.message||String(err));}e.target.value='';};
 $('importPaste').onclick=()=>{const p=$('pasteBox');p.hidden=false;p.value='';$('pasteGo').hidden=false;p.focus();};
 $('pasteGo').onclick=async()=>{try{after(await importText($('pasteBox').value));$('pasteBox').value='';$('pasteBox').hidden=true;$('pasteGo').hidden=true;}catch(err){toast(err.message||String(err));}};
 (async()=>{try{all=await C.bookmarks();}catch{all=[];}render();})();
})();
