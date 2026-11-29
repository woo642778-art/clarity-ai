/* Clarity 5.1.3: same-origin original reader for hotlink-protected images.
   Runs only inside a hidden frame that the Clarity engine opened on an image URL it already displays
   (marked by a random #clarity512=<token> fragment). The frame is same-origin with the image, so the
   pixels are readable here; the encoded bytes are handed to the top frame. Does nothing anywhere else. */
(()=>{'use strict';try{if(window===top)return;const m=/^#clarity512=([0-9a-f]{32})$/.exec(location.hash);if(!m)return;const token=m[1];
const done=(msg,transfer)=>{try{parent.postMessage({clarity512:token,...msg},'*',transfer||[]);}catch(e){try{parent.postMessage({clarity512:token,ok:false,error:'post '+String(e?.message||e)},'*');}catch{}}};
if(!/^image\//i.test(document.contentType||'')){done({ok:false,error:'not an image document ('+(document.contentType||'?')+')'});return;}
const url=location.href.split('#')[0];
(async()=>{try{let buf=null,type='';try{const r=await fetch(url,{cache:'force-cache',credentials:'include'});if(!r.ok)throw Error('HTTP '+r.status);const b=await r.blob();if(!/^image\//i.test(b.type||'image/'))throw Error('type '+b.type);buf=await b.arrayBuffer();type=b.type;}catch(e){const img=document.images[0];if(!img)throw Error('no image element / '+String(e?.message||e));if(!img.complete||!img.naturalWidth)await new Promise((res,rej)=>{img.addEventListener('load',res,{once:true});img.addEventListener('error',()=>rej(Error('image error')),{once:true});});const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);const b=await new Promise((res,rej)=>c.toBlob(x=>x?res(x):rej(Error('encode')),'image/png'));c.width=c.height=1;buf=await b.arrayBuffer();type='image/png';}
done({ok:true,type,buffer:buf},[buf]);}catch(e){done({ok:false,error:String(e?.message||e).slice(0,160)});}})();}catch{}})();
