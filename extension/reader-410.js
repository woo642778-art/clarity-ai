(()=>{'use strict';
 if(globalThis.__clarityReader41)return;globalThis.__clarityReader41=true;
 const C=ClarityReader41,origin=location.origin;if(!C.reader(location.href))return;
 let prefs={auto:true,home:false,rows:[]},ready=false,closed=false,restoring=false,userInput=false,timer=0,restoreTimer=0,current=C.page(location.href),lastSaved=null,serial=Promise.resolve(),generation=0,activeRestore=null;
 const docEl=()=>document.scrollingElement||document.documentElement;
 const max=()=>Math.max(0,docEl().scrollHeight-innerHeight);
 const pos=()=>Math.max(0,Math.min(max(),window.scrollY||docEl().scrollTop||0));
 const finite=(x,min,max)=>Math.max(min,Math.min(max,Number.isFinite(x)?x:min));
 const isLanding=()=>C.landing(location.href);
 const marker='clarity41-home-intent';
 /* 5.7.1: pages with a saved position are listed in the site's localStorage so reader-early-571.js can hide the page before its
    first paint; reveal() shows it once the restore has landed. */
 const HINT='clarity571.pages';
 function hint(url,on){try{let l=JSON.parse(localStorage.getItem(HINT)||'[]');if(!Array.isArray(l))l=[];l=l.filter(x=>x!==url);if(on)l.unshift(url);if(l.length)localStorage.setItem(HINT,JSON.stringify(l.slice(0,40)));else localStorage.removeItem(HINT);}catch{}}
 function waiting(){return !!document.getElementById('clarity571-wait');}
 function reveal(){const st=document.getElementById('clarity571-wait');if(st)st.remove();}
 function explicitHome(){try{const t=Number(sessionStorage.getItem(marker)||0);sessionStorage.removeItem(marker);return t>0&&Date.now()-t<30000;}catch{return false;}}
 // Only comic-sized images, never the extension's overlay canvases or small thumbnails.
 function images(){return Array.from(document.images).filter(i=>{const r=i.getBoundingClientRect();return r.width>=Math.min(160,innerWidth*.45)&&r.height>=100&&!i.closest('[data-clarity-layer]');});}
 function signature(i){let raw=i.getAttribute('data-src')||i.getAttribute('data-original')||i.getAttribute('data-lazy-src')||i.currentSrc||i.getAttribute('src')||'';try{const u=new URL(raw,location.href);if(!/^https?:$/.test(u.protocol))return '';raw=u.origin+u.pathname;}catch{return '';}let h=2166136261;for(let k=0;k<raw.length;k++)h=Math.imul(h^raw.charCodeAt(k),16777619);return (h>>>0).toString(36);}
 function anchor(){const a=images(),line=innerHeight*.3;let best=null;for(let n=0;n<a.length;n++){const r=a[n].getBoundingClientRect();if(r.top<=line&&r.bottom>=line){best={index:n,count:a.length,sig:signature(a[n]),fraction:finite((line-r.top)/r.height,0,1)};break;}}return {anchor:best,count:a.length};}
 function snapshot(force=false){if(!ready||closed||restoring||isLanding()||!C.reader(location.href)||current!==C.page(location.href))return null;const y=pos(),m=max();if(m<200)return null;const a=anchor();if(!a.count)return null;if(!force&&y<12&&!userInput)return null;return {url:current,y,max:m,width:innerWidth,progress:m?y/m:0,anchor:a.anchor,at:Date.now(),title:(document.title||'').slice(0,120)};}
 function persist(row,force=false){if(!row)return Promise.resolve(false);if(!force&&lastSaved&&lastSaved.url===row.url&&Math.abs(lastSaved.y-row.y)<16&&Date.now()-lastSaved.at<30000)return Promise.resolve(false);lastSaved=row;serial=serial.catch(()=>{}).then(async()=>{const p=await C.load(origin);if(!p.auto&&!force)return false;const newer=p.rows.find(r=>r.url===row.url&&r.at>row.at);if(newer)return false;p.rows=[row,...p.rows.filter(r=>r.url!==row.url)].slice(0,30);prefs=await C.write(origin,p);hint(row.url,true);return true;});return serial.catch(()=>false);}
 function save(force=false){clearTimeout(timer);return persist(snapshot(force),force);}
 function schedule(){clearTimeout(timer);if(!ready||restoring||document.hidden||!prefs.auto)return;timer=setTimeout(()=>save(),450);}
 function stopRestore(show=true){clearTimeout(restoreTimer);restoring=false;activeRestore=null;generation++;if(show)reveal();}
 function input(e){if(!e.isTrusted)return;userInput=true;if(restoring)stopRestore();}
 function scrollToY(y){try{window.scrollTo({top:Math.max(0,y),left:0,behavior:'instant'});}catch{window.scrollTo(0,Math.max(0,y));}}
 function target(row){if(row.anchor){const a=images(),q=row.anchor;let i=q.sig?a.find(im=>signature(im)===q.sig):null;if(!i&&a.length===q.count&&Number.isInteger(q.index))i=a[q.index];if(i){const r=i.getBoundingClientRect();return {y:Math.max(0,window.scrollY+r.top+r.height*finite(q.fraction,0,1)-innerHeight*.3),anchor:true};}}return {y:row.y,anchor:false};}
 function restore(row,manual=false){if(!C.valid(row,origin)||row.url!==current||(!manual&&location.hash))return false;stopRestore(false);clearTimeout(timer);restoring=true;userInput=false;const token=generation,started=Date.now();let stable=0,lastTarget=-1;activeRestore=row;function attempt(){if(token!==generation||current!==C.page(location.href)||document.hidden){stopRestore();return;}const t=target(row),m=max(),age=Date.now()-started;let desired=t.y;if(!t.anchor&&age>=6500&&m<row.y&&Number.isFinite(row.progress))desired=finite(row.progress,0,1)*m;const attainable=desired<=m+3;const y=Math.min(m,desired);if(Math.abs(pos()-y)>4)scrollToY(y);stable=attainable&&Math.abs(lastTarget-desired)<5?stable+1:0;lastTarget=desired;if(stable>=1&&Math.abs(pos()-y)<=4)reveal();if((stable>=3&&age>=1100&&(t.anchor||!row.anchor||age>=3500))||age>=8000){stopRestore();return;}restoreTimer=setTimeout(attempt,waiting()?100:age<1500?250:500);}restoreTimer=setTimeout(attempt,manual||waiting()?0:250);return true;}
 /* 5.6.0: notice shown after the site moved to a new address. Plain card, shadow DOM, taps never reach page handlers. */
 let notice56=null;
 function closeNotice56(){if(notice56){notice56.remove();notice56=null;}}
 function notice(row,auto){closeNotice56();const host=document.createElement('div');notice56=host;host.style.cssText='all:initial!important;position:fixed!important;left:12px!important;right:12px!important;bottom:calc(16px + env(safe-area-inset-bottom,0px))!important;z-index:2147483646!important;display:block!important;';
  const sh=host.attachShadow({mode:'closed'});const title=(row.title||C.url(row.url)?.pathname||'').replace(/\s+/g,' ').trim().slice(0,60),pct=Math.round(finite(row.progress,0,1)*100);
  sh.innerHTML=`<style>:host{color-scheme:light dark}.c{background:#fff;color:#1c1c1e;border-radius:16px;padding:14px;box-shadow:0 8px 30px #0003;font:14px -apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif}b{display:block;font-size:15px;margin-bottom:2px}p{margin:0 0 12px;color:#6c6c70;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.r{display:flex;gap:8px}button{font:600 14px -apple-system,'Apple SD Gothic Neo',sans-serif;min-height:44px;border:0;border-radius:10px;flex:1;background:#7676801f;color:#1c1c1e}.go{background:#0a7cff;color:#fff;flex:1.4}@media(prefers-color-scheme:dark){.c{background:#1c1c1e;color:#f2f2f7}p{color:#98989f}button{background:#7676803d;color:#f2f2f7}.go{background:#2f8cff}}</style><div class="c"><b></b><p></p><div class="r"><button class="no"></button><button class="go">이어보기</button></div></div>`;
  sh.querySelector('b').textContent=auto?'새 주소에서 이어서 봅니다':'이전 주소에서 보던 회차가 있습니다';sh.querySelector('p').textContent=title+(pct?' · '+pct+'%':'');sh.querySelector('.no').textContent=auto?'취소':'닫기';
  let timer56=0;const go=async()=>{clearTimeout(timer56);closeNotice56();try{const p=await C.load(origin);p.pending={url:row.url,at:Date.now()};await C.write(origin,p);}catch{}hint(row.url,true);location.assign(row.url);};
  const no=()=>{clearTimeout(timer56);closeNotice56();};
  const tap=(el,fn)=>{el.addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();fn();});};
  tap(sh.querySelector('.go'),go);tap(sh.querySelector('.no'),no);
  for(const ty of ['touchstart','touchmove','touchend','touchcancel','click','mousedown','mouseup','dblclick','contextmenu','pointerdown','pointerup'])host.addEventListener(ty,e=>{e.stopPropagation();if(/^(touchend|click|mouse|dblclick|contextmenu)/.test(ty)&&e.cancelable)e.preventDefault();},{passive:false});
  const guard=e=>{if(!notice56){for(const ty of gt)window.removeEventListener(ty,guard,true);return;}if(e.target!==host)return;if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();},gt=['touchstart','touchmove','touchend','touchcancel','mousedown','mouseup','click','dblclick','contextmenu'];
  for(const ty of gt)window.addEventListener(ty,guard,{capture:true,passive:false});
  (document.body||document.documentElement).append(host);
  if(auto)timer56=setTimeout(()=>{if(notice56===host&&!userInput)go();},2600);else timer56=setTimeout(no,12000);}
 let moved56=null;
 async function moved(){if(moved56)return moved56;moved56=C.migrate(origin).catch(()=>({fresh:false}));return moved56;}
 async function refresh(o){try{await refresh0(o);}finally{if(!restoring)reveal();}}
 async function refresh0({allowHome=false,manual=false}={}){const token=++generation;try{const mv=await moved();prefs=await C.load(origin);if(prefs.auto&&!refresh0.synced){refresh0.synced=true;try{const l=prefs.rows.map(r=>r.url).slice(0,40);if(l.length)localStorage.setItem(HINT,JSON.stringify(l));}catch{}}
  if(mv.fresh&&allowHome&&!closed&&token===generation&&prefs.auto&&C.valid(mv.row,origin)&&Date.now()-mv.row.at<30*86400000&&mv.row.url!==current){const auto=isLanding()&&!explicitHome()&&!userInput;notice(mv.row,auto);ready=true;if(auto)return;}if(token!==generation||closed)return;ready=true;if(isLanding()){if(allowHome&&prefs.auto&&prefs.home&&!explicitHome()&&!userInput){const last=prefs.rows[0];if(C.valid(last,origin)&&Date.now()-last.at<30*86400000)location.replace(last.url);}return;}const requested=prefs.pending?.url===current;if(requested){prefs.pending=null;await C.write(origin,prefs);if(token!==generation)return;}if(!prefs.auto){try{localStorage.removeItem(HINT);}catch{}}if(!prefs.auto&&!manual&&!requested)return;const row=prefs.rows.find(r=>r.url===current);if(row&&!userInput&&(manual||requested||pos()<120))restore(row,manual||requested); }catch{ready=true;}}
 function navChanged(){const next=C.page(location.href);if(next===current)return false;stopRestore();clearTimeout(timer);current=next;lastSaved=null;userInput=false;refresh();return true;}
 window.addEventListener('scroll',()=>{if(navChanged())return;if(!restoring)schedule();},{passive:true});
 for(const type of ['pointerdown','touchstart','wheel','keydown'])window.addEventListener(type,input,{passive:true,capture:true});
 document.addEventListener('click',e=>{if(!e.isTrusted)return;const a=e.target?.closest?.('a[href]');if(a&&C.url(a.href)?.origin===origin&&C.landing(a.href)){try{sessionStorage.setItem(marker,String(Date.now()));}catch{}}if(!isLanding())save();},true);
 window.addEventListener('popstate',()=>navChanged());window.addEventListener('hashchange',()=>{if(location.hash)stopRestore();navChanged();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(restoring)stopRestore();else save();}else{if(!navChanged()&&ready&&prefs.auto&&pos()<12&&!userInput){const r=prefs.rows.find(q=>q.url===current);if(r&&r.y>120)restore(r);}}});
 window.addEventListener('pagehide',()=>{if(!restoring)save();else stopRestore();});
 window.addEventListener('pageshow',e=>{if(e.persisted){closed=false;if(!navChanged()&&pos()<12&&!userInput)refresh();}});
 const a=globalThis.browser||globalThis.chrome;
 a?.storage?.onChanged?.addListener((changes,area)=>{if(area!=='local'||!changes[C.key(origin)])return;C.load(origin).then(p=>{prefs=p;if(!p.auto){stopRestore();clearTimeout(timer);try{localStorage.removeItem(HINT);}catch{}}}).catch(()=>{});});
 a?.runtime?.onMessage?.addListener((m,s,reply)=>{if(m?.type!=='clarity41-reader')return;const run=async()=>{if(!ready){prefs=await C.load(origin);ready=true;}switch(m.action){case 'status':return {ok:true,reader:true,restoring,y:pos(),max:max(),progress:max()?pos()/max():0};case 'save':return {ok:await save(true)};case 'go':{const r=(await C.load(origin)).rows.find(q=>q.url===current);if(!r)return {ok:false,error:'저장된 위치 없음'};return {ok:restore(r,true)};}case 'top':stopRestore();userInput=true;scrollToY(0);schedule();return {ok:true};case 'bottom':stopRestore();userInput=true;scrollToY(max());schedule();return {ok:true};default:return {ok:false,error:'지원하지 않는 동작'};}};run().then(reply,e=>reply({ok:false,error:String(e.message||e)}));return true;});
 refresh({allowHome:true});
})();
