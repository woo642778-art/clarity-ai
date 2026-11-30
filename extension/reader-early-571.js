/* Clarity 5.7.1: runs at document_start, before the first paint. If this exact page has a saved reading position, the page is
   kept invisible until reader-410.js has scrolled there (or 1.2 s at most), so the top of the chapter is never shown first.
   The hint is a list of page addresses in this site's own localStorage, written by reader-410.js; it holds no positions. */
(()=>{'use strict';try{
 if(window!==top||!/^https?:$/.test(location.protocol)||location.hash)return;
 const nav=performance.getEntriesByType?.('navigation')?.[0];if(nav&&nav.type==='back_forward')return;
 const u=new URL(location.href);u.hash='';
 let list=[];try{list=JSON.parse(localStorage.getItem('clarity571.pages')||'[]');}catch{}
 if(!Array.isArray(list)||!list.includes(u.href))return;
 const st=document.createElement('style');st.id='clarity571-wait';st.textContent='html{visibility:hidden!important}';
 // At document_start the <html> element may not exist yet: attach the style as soon as it does.
 const put=()=>{const root=document.head||document.documentElement;if(!root)return false;if(!st.isConnected)root.append(st);return true;};
 if(!put()){const mo=new MutationObserver(()=>{if(put())mo.disconnect();});mo.observe(document,{childList:true,subtree:true});setTimeout(()=>mo.disconnect(),1200);}
 setTimeout(()=>st.remove(),1200);
}catch{}})();
