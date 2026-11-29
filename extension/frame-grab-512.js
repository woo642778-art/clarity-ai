/* Clarity 5.1.4: same-origin original reader for hotlink-protected images.
   Runs only inside a hidden frame that the Clarity engine opened on an image URL it already displays
   (marked by a random #clarity512=<token> fragment). The frame is same-origin with the image, so the
   pixels are readable here. Results go to the top frame by window message and, when that is not
   acknowledged, through the extension background in chunks. Does nothing anywhere else. */
(()=>{'use strict';try{if(window===top)return;const m=/^#clarity512=([0-9a-f]{32})$/.exec(location.hash);if(!m)return;const token=m[1];if(globalThis.__clarity512===token)return;globalThis.__clarity512=token;
const api=globalThis.browser||globalThis.chrome;
const rt=msg=>new Promise(res=>{try{if(globalThis.browser){const p=api.runtime.sendMessage(msg);p&&p.then?p.then(res,()=>res(null)):res(null);}else api.runtime.sendMessage(msg,r=>{void api.runtime.lastError;res(r||null);});}catch{res(null);}setTimeout(()=>res(null),6000);});
const ct=document.contentType||'';rt({type:'clarity512-alive',token,ct});
let acked=false;addEventListener('message',e=>{if(e?.data&&e.data.clarity512Ack===token)acked=true;});
const post=(msg,transfer)=>{try{parent.postMessage({clarity512:token,...msg},'*',transfer||[]);return true;}catch{try{parent.postMessage({clarity512:token,...msg},'*');return true;}catch{return false;}}};
const fail=error=>{error=String(error).slice(0,160);post({ok:false,error});rt({type:'clarity512-fail',token,error});};
if(!/^image\//i.test(ct)){fail('not an image document ('+(ct||'?')+')');return;}
const url=location.href.split('#')[0];
const read=async()=>{try{const r=await fetch(url,{cache:'force-cache',credentials:'include'});if(!r.ok)throw Error('HTTP '+r.status);const b=await r.blob();if(b.type&&!/^image\//i.test(b.type))throw Error('type '+b.type);return b;}catch(e){const img=document.images[0];if(!img)throw Error('no image element / '+String(e?.message||e));if(!img.complete||!img.naturalWidth)await new Promise((res,rej)=>{img.addEventListener('load',res,{once:true});img.addEventListener('error',()=>rej(Error('image error')),{once:true});});const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);const b=await new Promise((res,rej)=>c.toBlob(x=>x?res(x):rej(Error('encode')),'image/png'));c.width=c.height=1;return b;}};
(async()=>{try{const blob=await read();if(blob.size>12*1024*1024)throw Error('input-limit');const type=/^image\//i.test(blob.type)?blob.type:'image/png';const buf=await blob.arrayBuffer();post({ok:true,type,buffer:buf.slice(0)},[]);
await new Promise(r=>setTimeout(r,1200));if(acked)return;
const data=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(String(f.result).replace(/^data:[^;,]*/,'data:'+type));f.onerror=()=>rej(Error('FileReader'));f.readAsDataURL(new Blob([buf],{type}));});
const STEP=256*1024,total=Math.ceil(data.length/STEP);if(total>64)throw Error('too large for relay');
for(let i=0;i<total;i++){if(acked)return;const r=await rt({type:'clarity512-put',token,index:i,total,data:data.slice(i*STEP,(i+1)*STEP)});if(!r?.ok)throw Error('relay '+(r?.error||'no response'));}}
catch(e){fail(e?.message||e);}})();}catch{}})();
