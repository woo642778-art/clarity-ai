/* Clarity 5.11.0: panel entry to the work information page (5.21.0: and to the read-aloud player).
   5.22.1: both buttons say what happened. The panel stays open whenever something fails, with the step that failed, so a report
   from the device shows whether the page answered, whether a tab could be opened, or whether no text was found. */
(()=>{'use strict';const $=id=>document.getElementById(id),C=ClarityReader41;
 const say=t=>{const m=$('message');if(m)m.textContent=t;};
 const api=()=>globalThis.browser||globalThis.chrome;
 const call=(o,k,arg)=>globalThis.browser?o[k](arg):new Promise((res,rej)=>o[k](arg,v=>api().runtime.lastError?rej(Error(api().runtime.lastError.message)):res(v)));
 const callU=(id,arg)=>globalThis.browser?api().tabs.update(id,arg):new Promise((res,rej)=>api().tabs.update(id,arg,v=>api().runtime.lastError?rej(Error(api().runtime.lastError.message)):res(v)));
 const within=(p,ms,what)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Error(what+' 응답 없음')),ms))]);
 async function current(){let tab=null;try{[tab]=await ClarityAPI.tabs();}catch{}return tab;}
 /* 5.21.0: read-aloud player on the current page */
 $('openTts').onclick=async()=>{const b=$('openTts');b.disabled=true;say('페이지에 읽어 주기를 요청하는 중…');try{const tab=await current();if(!tab||!/^https?:/.test(tab.url||''))throw Error('웹페이지에서만 쓸 수 있습니다.');
  let r=null,err='';try{r=await ClarityAPI.tabMessage(tab.id,{type:'clarity521-tts',action:'open'},6000);}catch(e){err=e?.message||String(e);}
  if(r?.ok){say(`${r.count}문장을 찾았습니다. 페이지 위쪽의 플레이어를 쓰세요.`);setTimeout(()=>window.close(),700);return;}
  say(r?.reason==='no-text'?'이 페이지에서 소설 본문을 읽지 못했습니다. 사이트가 본문을 읽을 수 없는 방식으로 넣고 있을 수 있습니다. 문제 해결 → 조용한 화면 진단 복사 결과를 보내 주세요.':r?'읽어 주기를 열지 못했습니다: '+(r.reason||'알 수 없는 이유'):'페이지가 응답하지 않습니다'+(err?` (${err})`:'')+'. 페이지를 새로고침한 뒤 다시 눌러 주세요.');}
  catch(e){say(e.message||String(e));}finally{b.disabled=false;}};
 $('openWork').onclick=async()=>{const b=$('openWork');b.disabled=true;say('작품을 확인하는 중…');try{const tab=await current();let w=null,step='';
  if(tab&&/^https?:/.test(tab.url||'')){try{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity41-reader',action:'work511'},2500);if(r?.ok)w=r;}catch{}if(!w){w={title:tab.title||'',...C.split595(tab.title||'')};step='(페이지 응답 없음, 탭 제목 사용) ';}}
  const base=ClarityAPI.url('work-511.html');const url=w&&(w.work||w.title)?base+'#'+encodeURIComponent(JSON.stringify({title:w.title||'',work:w.work||'',episode:w.episode||'',kind:w.kind||'',og:w.og||'',heads:w.heads||[],desc:w.desc||''})):base;
  say(step+'작품 정보 탭을 여는 중…');let opened=null,why='';
  try{opened=(await within(call(api().tabs,'create',{url,active:true}),3000,'새 탭'))||true;}catch(e){why=e?.message||String(e);}
  if(!opened&&tab){try{opened=(await within(callU(tab.id,{url}),3000,'현재 탭'))||true;why='';}catch(e){why+=(why?' / ':'')+(e?.message||String(e));}}
  if(!opened){say('작품 정보를 열지 못했습니다: '+(why||'브라우저가 탭 열기를 거절했습니다'));return;}
  say(step+'작품 정보를 열었습니다.');setTimeout(()=>window.close(),700);}catch(e){say('작품 정보를 열지 못했습니다: '+(e.message||e));}finally{b.disabled=false;}};
})();
