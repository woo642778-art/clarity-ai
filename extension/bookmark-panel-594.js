/* Clarity 5.9.4: bookmarks with reading position, one list for every site. */
(()=>{'use strict';
 const C=ClarityReader41,$=id=>document.getElementById(id);let tab=null,filter='';
 const note=t=>{const m=$('message');if(m)m.textContent=t;};
 const when=t=>{const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?d.toTimeString().slice(0,5):(d.getMonth()+1)+'/'+d.getDate();};
 async function render(){const list=await C.bookmarks(),ul=$('bookmarkList');ul.textContent='';$('bookmarkSearch').hidden=list.length<6;
  const q=filter.trim().toLowerCase(),shown=q?list.filter(b=>(b.title+' '+b.host).toLowerCase().includes(q)):list;$('bookmarkEmpty').hidden=shown.length>0;$('bookmarkEmpty').textContent=list.length?'찾는 북마크가 없습니다':'아직 북마크가 없습니다';
  for(const b of shown){const li=document.createElement('li'),open=document.createElement('button'),del=document.createElement('button'),t=document.createElement('span'),m=document.createElement('span'),bar=document.createElement('div'),fill=document.createElement('span');
   open.className='open';open.type='button';t.className='t';m.className='m';t.textContent=b.title||b.url;const pct=Number.isFinite(b.progress)?Math.round(b.progress*100):null;
   m.textContent=b.host+(pct!==null?' · '+pct+'%':' · 위치 없음')+' · '+when(b.at);bar.className='bar';fill.style.width=(pct||0)+'%';bar.append(fill);open.append(t,m,bar);
   del.className='del';del.type='button';del.setAttribute('aria-label','북마크 삭제');del.textContent='×';
   open.onclick=()=>go(b);del.onclick=async()=>{await C.removeBookmark(b.id);note('북마크를 삭제했습니다.');render();};li.append(open,del);ul.append(li);}}
 async function go(b){try{const target=await C.bookmarkTarget(b);await C.setBookmarkPending(b,target);const api=globalThis.browser||globalThis.chrome;
  if(globalThis.browser)await api.tabs.update(tab.id,{url:target});else await new Promise((res,rej)=>api.tabs.update(tab.id,{url:target},v=>api.runtime.lastError?rej(Error(api.runtime.lastError.message)):res(v)));
  if(target!==b.url)note('사이트 주소가 바뀌어 새 주소로 엽니다.');window.close();}catch(e){note('열지 못했습니다: '+(e.message||e));}}
 $('addBookmark').onclick=async()=>{const el=$('addBookmark');el.disabled=true;try{if(!tab||!/^https?:/.test(tab.url||''))throw Error('웹페이지에서만 북마크할 수 있습니다.');let snap=null;
   try{snap=await ClarityAPI.tabMessage(tab.id,{type:'clarity41-reader',action:'bookmark'},3000);}catch{}
   if(!snap?.ok)snap={url:tab.url,title:tab.title||''};
   const r=await C.addBookmark(snap);note(r.updated?'북마크 위치를 지금 위치로 바꿨습니다.':Number.isFinite(r.bookmark.y)?'북마크했습니다.':'북마크했습니다. 이 페이지에서는 위치를 읽지 못해 처음부터 열립니다.');await render();}catch(e){note(e.message||String(e));}finally{el.disabled=false;}};
 $('openBookmarks').onclick=async()=>{const api=globalThis.browser||globalThis.chrome,url=api.runtime.getURL('bookmarks-595.html');try{if(globalThis.browser)await api.tabs.create({url});else await new Promise((res,rej)=>api.tabs.create({url},v=>api.runtime.lastError?rej(Error(api.runtime.lastError.message)):res(v)));window.close();}catch(e){try{await (globalThis.browser?api.tabs.update(tab.id,{url}):new Promise(r=>api.tabs.update(tab.id,{url},r)));window.close();}catch{note('북마크 화면을 열지 못했습니다: '+(e.message||e));}}};
 $('bookmarkSearch').oninput=e=>{filter=e.target.value;render();};
 (async()=>{try{[tab]=await ClarityAPI.tabs();}catch{}$('addBookmark').disabled=!tab||!/^https?:/.test(tab?.url||'');await render();})();
})();
