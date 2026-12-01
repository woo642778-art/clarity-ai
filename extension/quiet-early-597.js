/* Clarity 5.9.7: runs at document_start, before the first paint. On a site where the quiet view was active, the page is kept
   dark (the quiet view's own background) until quiet-596.js has applied itself or decided not to, at most 3 s, so moving to
   the next chapter never shows the site's own layout for a moment. The flag lives in this site's localStorage. */
(()=>{'use strict';try{
 if(window!==top||!/^https?:$/.test(location.protocol))return;
 if(localStorage.getItem('clarity597.quiet')!=='1')return;
 const st=document.createElement('style');st.id='cq-early';st.textContent='html{background:#08080a!important}body{opacity:0!important}';
 const put=()=>{const r=document.head||document.documentElement;if(!r)return false;if(!st.isConnected)r.append(st);return true;};
 if(!put()){const mo=new MutationObserver(()=>{if(put())mo.disconnect();});mo.observe(document,{childList:true,subtree:true});setTimeout(()=>mo.disconnect(),3000);}
 setTimeout(()=>st.remove(),3000);
}catch{}})();
