/* Clarity 5.11.0: panel entry to the work information page. */
(()=>{'use strict';const $=id=>document.getElementById(id),C=ClarityReader41;
 const create=url=>{const a=globalThis.browser||globalThis.chrome;return globalThis.browser?a.tabs.create({url}):new Promise((res,rej)=>a.tabs.create({url},v=>a.runtime.lastError?rej(Error(a.runtime.lastError.message)):res(v)));};
 /* 5.21.0: read-aloud player on the current page */
 $('openTts').onclick=async()=>{const b=$('openTts'),m=$('message');b.disabled=true;try{let tab=null;try{[tab]=await ClarityAPI.tabs();}catch{}if(!tab||!/^https?:/.test(tab.url||''))throw Error('웹페이지에서만 쓸 수 있습니다.');
  let r=null;try{r=await ClarityAPI.tabMessage(tab.id,{type:'clarity521-tts',action:'open'},6000);}catch{}
  if(r?.ok){window.close();return;}if(m)m.textContent=r?.reason==='no-text'?'이 페이지에서 소설 본문을 찾지 못했습니다. 소설 회차 페이지에서 눌러 주세요.':'이 페이지에서 Clarity가 응답하지 않습니다. 새로고침한 뒤 다시 눌러 주세요.';}catch(e){if(m)m.textContent=e.message||String(e);}finally{b.disabled=false;}};
 $('openWork').onclick=async()=>{const b=$('openWork');b.disabled=true;try{let tab=null;try{[tab]=await ClarityAPI.tabs();}catch{}let w=null;
  if(tab&&/^https?:/.test(tab.url||'')){try{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity41-reader',action:'work511'},2000);if(r?.ok)w=r;}catch{}if(!w)w={title:tab.title||'',...C.split595(tab.title||'')};}
  const base=ClarityAPI.url('work-511.html');const url=w&&(w.work||w.title)?base+'#'+encodeURIComponent(JSON.stringify({title:w.title||'',work:w.work||'',episode:w.episode||'',kind:w.kind||'',og:w.og||'',heads:w.heads||[],desc:w.desc||''})):base;
  try{await create(url);}catch(e){/* 5.19.3: some browsers refuse new tabs from the panel; use the current tab */const a=globalThis.browser||globalThis.chrome;if(!tab)throw e;if(globalThis.browser)await a.tabs.update(tab.id,{url});else await new Promise((res,rej)=>a.tabs.update(tab.id,{url},v=>a.runtime.lastError?rej(Error(a.runtime.lastError.message)):res(v)));}
  window.close();}catch(e){const m=$('message');if(m)m.textContent='작품 정보를 열지 못했습니다: '+(e.message||e);}finally{b.disabled=false;}};
})();
