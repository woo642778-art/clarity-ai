/* Dedicated extension-origin worker; all models packaged locally. */
const root=new URL('./models/',self.location.href).href;
const gpu=!!self.navigator?.gpu;
importScripts(root+'ort/'+(gpu?'ort.webgpu.min.js':'ort.wasm.min.js'),new URL('./neural-core-400.js',self.location.href).href);
const engine=ClarityNeuralCore(ort,async kind=>{const r=await fetch(root+kind+'.onnx');if(!r.ok)throw Error('model HTTP '+r.status);return new Uint8Array(await r.arrayBuffer());},root+'ort/',gpu);
self.onmessage=async e=>{const {id,kind,rgba,w,h,quality,scale=2}=e.data;try{const result=kind==='lama'?await engine.repair(rgba,quality):kind==='detect'?await engine.detect(rgba,w,h):await engine.esr(rgba,w,h,gpu,quality,scale);self.postMessage({id,ok:true,...result},result.data?[result.data.buffer]:[]);}catch(error){self.postMessage({id,ok:false,error:String(error.message||error)});}};
