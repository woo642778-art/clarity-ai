/* Clarity 5.30.0: 유리 투명도 (settings.glass530, 0 = frosted, 100 = clearest) for Clarity's own pages, and the panel's slider. */
(()=>{const api=(()=>{try{return globalThis.browser||globalThis.chrome;}catch{return null;}})();const D=72;
 const put=v=>{const n=Number.isFinite(+v)?Math.max(0,Math.min(100,+v)):D;document.documentElement.style.setProperty('--clear',String(n/100));const r=document.getElementById('glass530');if(r&&+r.value!==n){r.value=String(n);}if(r)r.style.setProperty('--p',n+'%');};
 const read=()=>{try{const p=api?.storage?.local?.get(['settings'],v=>put(v?.settings?.glass530));if(p&&p.then)p.then(v=>put(v?.settings?.glass530)).catch(()=>{});}catch{put(D);}};
 read();try{api?.storage?.onChanged?.addListener((c,a)=>{if(a==='local'&&c.settings)put(c.settings.newValue?.glass530);});}catch{}
 addEventListener('DOMContentLoaded',()=>{const r=document.getElementById('glass530');if(!r)return;read();let t=0;
  r.addEventListener('input',()=>{put(r.value);clearTimeout(t);t=setTimeout(async()=>{try{const g=api.storage.local.get(['settings']);const v=g&&g.then?await g:await new Promise(res=>api.storage.local.get(['settings'],res));const settings={...(v?.settings||{}),glass530:+r.value};const s=api.storage.local.set({settings});if(s&&s.then)await s;}catch{}},250);});});})();
