(()=>{'use strict';
const $=id=>document.getElementById(id);
const BUILD='5.32.2';
// Ad, popup and redirect protection is always on: it has no switch in the panel any more.
const ALWAYS={adblock:true,popupGuard:true,webtoonGuard:true,colorGrade:false,restore:false};
const defaults={enabled:true,upscale:true,mode:'uhd',instant513:true,displayFallback:false,strictAll:false,quiet596:false,quietNewtoki527:true,autoNext525:true,...ALWAYS};
const MODES={'uhd-live':'가장 빠르게 4K로 표시합니다. 빠르게 넘겨 볼 때 좋습니다.',uhd:'스크롤을 따라가며 4K로 표시합니다. 대부분의 경우 이 설정이 좋습니다.','uhd-detail':'선과 글자를 가장 정밀하게 복원합니다. 처리가 조금 느립니다.'};
// Modes removed from the panel in 5.10.0 map to the nearest remaining one.
const LEGACY={fast:'uhd-live',ai:'uhd',strong:'uhd'};
let settings={...defaults},tab,busy=false,noteUntil=0,connected=false,healTried=false;

function storageCall(method,arg){return new Promise((resolve,reject)=>{const api=globalThis.browser||globalThis.chrome,t=setTimeout(()=>reject(Error('설정 응답 없음')),3000);const done=v=>{clearTimeout(t);const e=api.runtime?.lastError;e?reject(Error(e.message)):resolve(v);};try{const r=globalThis.browser?api.storage.local[method](arg):api.storage.local[method](arg,done);if(r?.then)r.then(done,e=>{clearTimeout(t);reject(e);});else if(r!==undefined)done(r);}catch(e){clearTimeout(t);reject(e);}});}
function note(text){noteUntil=Date.now()+5000;$('message').textContent=text;}
async function save(){/* 5.32.0: keep the 유리 투명도 slider's value (glass-530.js saves it on its own) */const gl=document.getElementById('glass530');if(gl)settings.glass530=+gl.value;try{await ClarityAPI.set({settings:{...settings,...ALWAYS}});}catch(e){note('설정 저장 실패: '+e.message);}}

function render(){
 const on=settings.enabled;
 $('enabled').checked=on;$('upscale').checked=!!settings.upscale;$('instant513').checked=!!settings.instant513;$('quiet596').checked=!!settings.quiet596;$('quiet596').disabled=!on;$('quietNewtoki527').checked=settings.quietNewtoki527!==false;$('quietNewtoki527').disabled=!on;$('autoNext525').checked=settings.autoNext525!==false;$('autoNext525').disabled=!on;
 $('upscale').disabled=!on;
 document.querySelectorAll('[name=mode]').forEach(r=>{r.checked=r.value===settings.mode;r.disabled=!on||!settings.upscale;});
 /* 5.32.0: 선명도 */const tune=['natural','clear','strong'].includes(settings.tune532)?settings.tune532:'natural';document.querySelectorAll('[name=tune]').forEach(r=>{r.checked=r.value===tune;r.disabled=!on||!settings.upscale;});{const th=document.getElementById('tuneHelp');if(th)th.textContent={natural:'원본 느낌을 살려 가볍게 선명하게 합니다.',clear:'선과 글자를 조금 더 또렷하게 합니다.',strong:'5.32.0까지의 강한 선명도와 대비입니다.'}[tune];}
 $('modeHelp').textContent=settings.upscale?MODES[settings.mode]||'':'화질 개선이 꺼져 있습니다. 원본 그대로 표시합니다.';
 $('recheckSR').disabled=!on||!settings.upscale;
 $('selectRegion').disabled=$('undoRepair').disabled=!on||!connected;
}

async function handshake(){const nonce=Math.random().toString(36).slice(2),d=await ClarityAPI.tabMessage(tab.id,{type:'clarity40-diag',nonce},2500);if(d?.build!==BUILD||d.nonce!==nonce)throw Error(d?.build?'이전 버전('+d.build+')이 실행 중':'새 엔진 미연결');return d;}

function headline(d){
 if(!settings.enabled)return ['off','꺼져 있음','오른쪽 위 스위치로 켤 수 있습니다.'];
 const shown=d.srVisible504||0,done=(d.done||0)+(d.captureCount||0);
 if(!settings.upscale)return ['live','화질 개선 꺼짐','광고 차단과 워터마크 지우기는 계속 동작합니다.'];
 if(shown)return ['live','선명하게 보는 중','이 화면의 이미지 '+shown+'개를 4K로 표시하고 있습니다.'];
 if(d.blocked&&!d.captureAllowed505)return ['warn','원본을 읽을 수 없음','문제 해결에서 화면 기반 처리를 켜 주세요.'];
 if(done||d.neuralQueued)return ['live','처리 중','이미지를 선명하게 만드는 중입니다.'];
 return ['live','준비됨','이미지가 보이면 자동으로 선명하게 표시합니다.'];
}

function details(d){
 const lines=[];
 const sr=(d.srEntries504||[]).filter(e=>e.scaled).slice(0,2).map(e=>`${e.route} · ${e.input.join('×')} → ${e.output.join('×')} · ${e.backend||'처리'}`);
 if(sr.length)lines.push('최근 확대: '+sr.join(' / '));
 if(d.enhance520)lines.push('자동 보정: '+d.enhance520);
 if(d.fastShown513)lines.push('즉시 표시 '+d.fastShown513+'장 · '+(d.fastMs513||0)+'ms'+(d.fastTimeout513?' · 대기 초과 '+d.fastTimeout513:''));
 if(d.fastError513)lines.push('즉시 표시 오류: '+d.fastError513);
 if(d.failed)lines.push('처리 실패 '+d.failed+' · 자동 재시도 '+(d.retries513||0)+(d.lastFail513?' · '+d.lastFail513:''));
 if(!lines.length)lines.push(d.esrStatus||d.captureState||'처리 대기');
 return lines.join('\n');
}

function capture(d){
 const p=['화면 기반 처리 '+(d.captureAllowed505?'허용':'꺼짐')];
 if(d.captureAttempts)p.push('요청 '+d.captureAttempts+' / 수신 '+(d.captureReplies||0));
 if(d.blocked)p.push('원본 거부(403) '+d.blocked+'건');
 if(d.frameState512)p.push('프레임 원본: '+d.frameState512+(d.frameOriginals512?' ('+d.frameOriginals512+'건)':''));
 if(d.sourceRoute512)p.push('원본 경로: '+d.sourceRoute512);
 if(d.captureFailedStage506)p.push('실패 단계 '+d.captureFailedStage506);
 if(d.fetchErrors?.length)p.push('원본 오류: '+d.fetchErrors.join(' | ').slice(0,160));
 return p.join(' · ');
}

async function status(){
 if(!tab||busy)return;busy=true;
 try{
  const d=await handshake();connected=true;
  const [tone,label,sub]=headline(d);
  $('statusDot').className=tone==='off'?'':tone;$('statusLabel').textContent=label;$('shortState').textContent=sub;$('reloadMain').hidden=true;
  const progress=/ONNX 타일 (\d+)\/(\d+)/.exec(d.esrStatus||'');
  $('srProgress').hidden=!progress||!settings.upscale;$('srProgressBar').style.width=progress?Math.min(100,+progress[1]/+progress[2]*100)+'%':'0%';
  const repair=d.manualRepair40||'';$('repairState').textContent=repair;$('repairState').hidden=!repair;
  $('srStatus').textContent=settings.upscale?details(d):'화질 개선 꺼짐';
  $('captureStatus505').textContent=capture(d);
  if(Date.now()>noteUntil)$('message').textContent=d.hidden||d.links||d.popups?'광고·팝업 '+((d.hidden||0)+(d.links||0)+(d.popups||0))+'건 차단 · 화질·광고 처리는 기기 안에서':'화질·광고 처리는 기기 안에서 이루어집니다';
  $('diag').textContent=`${d.build} | 원본 ${d.pixels||0} | 화면 ${d.captureCount||0} | 표시 ${d.tileVisible||0} | 403 ${d.blocked||0} | ${d.backend||'대기'}${d.anime4kGPU?' | GPU 대체 경로':''} | 입력 ${d.lastInput50||'-'} | 출력 ${d.lastOutput50||'-'} | 배율 ${d.lastScale50||'-'} | 대기 ${d.neuralQueued||0} | 재시도 ${d.neuralRetries||0} | 확대 ${d.scaled||0} | 캐시 ${d.neuralCacheHits||0} | 직접 표시 ${d.directVisible501||0} | 광고 ${d.hidden||0}/${d.links||0}/${d.popups||0}${d.lamaStatus?' | 복원: '+d.lamaStatus:''}${d.esrStatus?' | '+d.esrStatus:''}${d.captureState?' | '+d.captureState:''}${d.manualSource451?' | 수동 원본: '+d.manualSource451:''}${d.harmful570?' | 유해 광고 사이트: '+d.harmful570:''}${d.wall591?' | 배너 차단 '+d.wall591:''}${d.healed571?' | '+d.healed571:''}${d.error?' | '+d.error:''}`;
 }catch(e){
  connected=false;
  /* 5.7.1: the page has no Clarity script (site opened after iOS discarded the extension, or permission granted late): inject once before asking for a reload. */
  if(!healTried&&tab&&/^https?:/.test(tab.url||'')&&!/이전 버전/.test(e.message)){healTried=true;$('statusDot').className='';$('statusLabel').textContent='연결하는 중';$('shortState').textContent='이 페이지에 Clarity를 다시 연결하고 있습니다.';try{await ClarityAPI.inject(tab.id);setTimeout(()=>{busy=false;status();},700);return;}catch(x){$('diag').textContent='자동 연결 실패: '+(x?.message||x);}}
  $('statusDot').className='warn';$('statusLabel').textContent='이 페이지에 아직 적용되지 않음';
  $('shortState').textContent=/이전 버전/.test(e.message)?'이전 Clarity가 실행 중입니다. 이전 버전을 지우고 페이지를 새로고침하세요.':'페이지를 새로고침하면 적용됩니다.';
  $('reloadMain').hidden=!tab||!/^https?:/.test(tab.url||'');
  $('diag').textContent=e.message;
 }finally{busy=false;render();}
}

async function consentInit(){
 if(!tab?.url)return;const u=new URL(tab.url),el=$('captureConsent'),prefs=await storageCall('get',['captureSites']);
 const reader=/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|marumaru|copytoon|toonsarang|funbe|wfwf|jmana|toki\d+(?=\.)|webtoon|webtoons|toontoki|toonily|mangadex|mangatoon|mangakakalot|manganato|mangafire|mangareader)[a-z0-9-]*\./i.test(u.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics)(?:\/|$)/i.test(u.pathname);
 el.checked=reader?prefs?.captureSites?.[u.origin]!==false:prefs?.captureSites?.[u.origin]===true;el.disabled=!/^https?:$/.test(u.protocol);
 el.onchange=async()=>{el.disabled=true;try{const cur=await storageCall('get',['captureSites']);await storageCall('set',{captureSites:{...cur?.captureSites,[u.origin]:el.checked}});await ClarityAPI.tabMessage(tab.id,{type:'clarity40-consent'},5000);}catch(e){$('diag').textContent=e.message;}finally{el.disabled=false;}};
}

async function reload(){try{await ClarityAPI.reload(tab.id);window.close();}catch(e){$('diag').textContent=e.message;}}
async function act(fn){try{await fn();}catch(e){note(e.message);}}

(async()=>{
 try{
  const stored=(await ClarityAPI.get())?.settings||{};
  settings={...defaults,...stored,...ALWAYS};
  if(LEGACY[settings.mode])settings.mode=LEGACY[settings.mode];
  if(!MODES[settings.mode])settings.mode='uhd';
  if(stored.mode!==settings.mode||stored.adblock===false||stored.popupGuard===false||stored.webtoonGuard===false)save();
 }catch{}
 render();
 for(const k of ['enabled','upscale','instant513','quiet596','quietNewtoki527','autoNext525'])$(k).onchange=()=>{settings[k]=$(k).checked;render();save();status();};
 document.querySelectorAll('[name=mode]').forEach(r=>r.onchange=()=>{settings.mode=r.value;render();save();});
 document.querySelectorAll('[name=tune]').forEach(r=>r.onchange=()=>{settings.tune532=r.value;render();save();});
 $('reloadMain').onclick=$('reloadTab').onclick=reload;
 $('retry').onclick=async()=>{try{await handshake();await ClarityAPI.tabMessage(tab.id,{type:'clarity40-retry'});}catch{try{await ClarityAPI.inject(tab.id);}catch(e){$('diag').textContent=e.message;}}await status();};
 $('selectRegion').onclick=()=>act(async()=>{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity40-select-region'},2500);if(!r?.ok)throw Error(r?.error||'선택을 시작하지 못했습니다.');window.close();});
 $('undoRepair').onclick=()=>act(async()=>{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity43-undo-manual'},2500);if(!r?.ok)throw Error(r?.error||'되돌릴 내용이 없습니다.');note('마지막 지우기를 되돌렸습니다.');await status();});
 $('recheckSR').onclick=()=>act(async()=>{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity501-recheck-sr'},5000);if(!r?.ok)throw Error(r?.error||'다시 처리하지 못했습니다.');note(r.count?'이미지 '+r.count+'개를 다시 처리합니다.':'지금 화면에 처리할 이미지가 없습니다.');await status();});
 $('recheck').onclick=()=>act(async()=>{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity40-recheck-visible'},10000);if(!r?.ok)throw Error(r?.error||'다시 검사하지 못했습니다.');note(r.count?'화면 영역 '+r.count+'개를 다시 검사합니다.':'처리할 화면 영역이 없습니다.');});
 $('captureRetry505').onclick=()=>act(async()=>{if(!tab?.url)throw Error('현재 탭을 확인할 수 없습니다.');const u=new URL(tab.url);if(!/^https?:$/.test(u.protocol))throw Error('웹페이지에서 실행하세요.');const cur=await storageCall('get',['captureSites']);await storageCall('set',{captureSites:{...cur?.captureSites,[u.origin]:true}});$('captureConsent').checked=true;const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity40-consent'},5000);if(!r?.allowed)throw Error('화면 기반 처리를 켜지 못했습니다.');const s=await ClarityAPI.tabMessage(tab.id,{type:'clarity506-foreground'},5000);if(!s?.ok)throw Error(s?.error||'시작 버튼을 만들지 못했습니다.');window.close();});
 /* 5.18.0: same flow for the quiet view: what the page holds, so a site where it does not start can be fixed from the report */
$('quietReport').onclick=async()=>{const el=$('quietReport'),ta=$('adReportText');el.disabled=true;try{let r;try{r=await ClarityAPI.tabMessage(tab.id,{type:'clarity518-quiet-diag'},5000);}catch{r=null;}const text=r?.ok?r.text:'조용한 화면 스크립트가 이 페이지에서 응답하지 않습니다 ('+(tab?.url?new URL(tab.url).host:'?')+'). 페이지를 새로고침한 뒤 다시 눌러 주세요.';ta.value=text;ta.hidden=false;let copied=false;try{await navigator.clipboard.writeText(text);copied=true;}catch{try{ta.focus();ta.select();copied=document.execCommand('copy');}catch{}}note(copied?'진단 내용을 복사했습니다. 대화창에 붙여 넣어 보내 주세요.':'아래 글을 길게 눌러 전체 선택한 뒤 복사해 보내 주세요.');}finally{el.disabled=false;}};
$('adReport').onclick=async()=>{const el=$('adReport'),ta=$('adReportText');el.disabled=true;try{let r;try{r=await ClarityAPI.tabMessage(tab.id,{type:'clarity592-ad-report'},5000);}catch{r=null;}const text=r?.ok?r.text:'Clarity가 이 페이지에서 실행되지 않고 있습니다 ('+(tab?.url?new URL(tab.url).host:'?')+'). 사이트 접근 권한이 이 사이트에 허용돼 있는지 확인이 필요합니다.';ta.value=text;ta.hidden=false;let copied=false;try{await navigator.clipboard.writeText(text);copied=true;}catch{try{ta.focus();ta.select();copied=document.execCommand('copy');}catch{}}note(copied?'진단 내용을 복사했습니다. 대화창에 붙여 넣어 보내 주세요.':'아래 글을 길게 눌러 전체 선택한 뒤 복사해 보내 주세요.');}finally{el.disabled=false;}};
 $('modelTest').onclick=async()=>{const el=$('modelTest'),out=$('modelTestResult');el.disabled=true;out.textContent='모델 실행 중';try{const r=await ClarityAPI.tabMessage(tab.id,{type:'clarity45-model-test'},75000);if(!r?.ok)throw Error(r?.error||'모델 확인 실패');out.textContent=`정상 · ${r.model} · ${r.backend} · 64×64 → ${r.w}×${r.h} · ${r.ms}ms`;}catch(e){out.textContent=e.message;}finally{el.disabled=false;}};
 try{[tab]=await ClarityAPI.tabs();$('host').textContent=new URL(tab.url).hostname;await consentInit();}catch(e){$('diag').textContent=e.message;}
 await status();setInterval(status,1800);
})();
})();
