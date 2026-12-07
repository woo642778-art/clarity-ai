/* Clarity 5.21.0, page world, injected at document_start on webtoon and novel sites only.
   Some novel sites write the chapter text into a closed shadow root, where no extension script can read it, so neither the quiet
   view nor the read-aloud player could find the text. Shadow roots created on these sites are made open instead; nothing else
   about them changes. */
(()=>{'use strict';try{const E=Element.prototype,orig=E.attachShadow;if(!orig||orig.__clarity521)return;
 const patched=function(init){const d=document.documentElement;if(d)d.setAttribute('data-clarity-shadow-n',String((+d.getAttribute('data-clarity-shadow-n')||0)+1));if(init&&init.mode==='closed')d.setAttribute('data-clarity-shadow-c',String((+d.getAttribute('data-clarity-shadow-c')||0)+1));const o=init&&typeof init==='object'?{...init,mode:'open'}:{mode:'open'};return orig.call(this,o);};
 patched.__clarity521=true;Object.defineProperty(E,'attachShadow',{value:patched,writable:true,configurable:true});
 document.documentElement&&document.documentElement.setAttribute('data-clarity-shadow','open');}catch{}})();
