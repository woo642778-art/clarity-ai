(()=>{'use strict';
const domains=new Set(["ad-brix.com", "ad-maven.com", "ad.daum.net", "ad.naver.com", "adblade.com", "adcash.com", "adcash.net", "adcolony.com", "adcr.naver.com", "adfit.kakao.com", "adform.net", "adition.com", "adlooxtracking.com", "admaven.com", "adnami.io", "adnxs.com", "adroll.com", "adroll.mgr.consensu.org", "ads-api.twitter.com", "ads.naver.com", "ads.yahoo.com", "adsafeprotected.com", "adserver.yahoo.com", "adservice.google.co.kr", "adservice.google.com", "adskeeper.com", "adsrvr.org", "adsterra.com", "adtech.de", "adtechus.com", "adtelligent.com", "advertising.com", "advertising.yahoo.com", "applovin.com", "bidvertiser.com", "casalemedia.com", "chartboost.com", "clickadu.com", "contextweb.com", "criteo.com", "criteo.net", "doubleclick.net", "doubleverify.com", "ero-advertising.com", "exoclick.com", "exosrv.com", "freewheel.tv", "googleadservices.com", "googlesyndication.com", "hilltopads.com", "hilltopads.net", "indexexchange.com", "inmobi.com", "juicyads.com", "lijit.com", "media.net", "mgid.com", "moatads.com", "monetag.com", "openx.com", "openx.net", "outbrain.com", "outbrainimg.com", "plugrush.com", "popads.net", "popcash.net", "popmyads.com", "popunder.net", "propeller-tracking.com", "propellerads.com", "pubmatic.com", "revcontent.com", "rubiconproject.com", "serving-sys.com", "sharethrough.com", "sizmek.com", "smartadserver.com", "sovrn.com", "spotx.tv", "spotxchange.com", "taboola.com", "teads.com", "teads.tv", "trafficjunky.com", "trafficjunky.net", "trafficstars.com", "triplelift.com", "undertone.com", "unityads.unity3d.com", "videoamp.com", "vungle.com", "yieldmo.com"]);
const defaults={adblock:true,popupGuard:true,webtoonGuard:true,strictAll:false,risky570:false};
function parse(value,base=document.baseURI||location.href){try{return new URL(value,base);}catch{return null;}}
function adHost(host){let h=String(host||'').toLowerCase().replace(/\.$/,'');while(h){if(domains.has(h))return true;const i=h.indexOf('.');if(i<0)break;h=h.slice(i+1);}return false;}
function webtoon(url){return !!url&&(/(?:^|\.)(?:blacktoon|newtoki|manatoki|booktoki|toonkor|marumaru|copytoon|toonsarang|funbe|wfwf|jmana|toki\d+(?=\.)|webtoon|webtoons|toontoki|toonily|mangadex|mangatoon|mangakakalot|manganato|mangafire|mangareader)[a-z0-9-]*\./i.test(url.hostname)||/\/(?:webtoon|webtoons|manga|manhwa|comic|comics)(?:\/|$)/i.test(url.pathname));}
/* 5.7.1: risky570 marks a site that showed harmful-ad behaviour (popunder ad scripts, a popup without a tap, repeated gambling ads), so the strict guard covers sites outside the name list. */function strict(settings,url=parse(location.href)){return !!(settings.popupGuard&&(settings.strictAll||(settings.webtoonGuard&&(webtoon(url)||settings.risky570))));}
function external(url,base=parse(location.href)){return !!(url&&base&&/^https?:$/.test(url.protocol)&&url.hostname.replace(/^www\./,'')!==base.hostname.replace(/^www\./,'')&&!url.hostname.endsWith('.'+base.hostname));}
function targetURL(value){return parse(value);}
function isAd(value){const u=targetURL(value);return !!u&&adHost(u.hostname);}
function anchor(e){return e.composedPath().find(n=>n instanceof Element&&n.matches('a[href],area[href]'))||null;}
function navIntent(el){if(!el||!el.matches?.('a,area,button,[role=button],input[type=button]'))return false;const t=[(el.textContent||'').trim().slice(0,100),el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('rel'),el.id,typeof el.className==='string'?el.className:''].filter(Boolean).join(' ');return /(?:다음\s*(?:화|회차|편|장|페이지)|이전\s*(?:화|회차|편|장|페이지)|다음화|이전화|회차\s*목록|목록으로|(?:^|[\s_-])(?:next|prev|previous)(?:[\s_-]|$)|(?:next|prev|previous)(?:chapter|episode|page)|(?:chapter|episode)[_-]?(?:next|prev)|^(?:홈|목록|회차|다음|이전)$)/i.test(t);}
function navigationSafe(el){if(!navIntent(el))return false;const raw=el.getAttribute('href');if(raw===null||raw.trim()===''||raw.trim().startsWith('#')||/^javascript:/i.test(raw.trim()))return true;const u=parse(raw);return !!u&&/^https?:$/.test(u.protocol)&&!external(u)&&!isAd(raw);}
function navElement(e){return (e.composedPath?.()||[]).find(n=>n instanceof Element&&navigationSafe(n))||null;}
globalThis.ClarityGuard=Object.freeze({defaults,parse,adHost,webtoon,strict,external,isAd,anchor,navIntent,navigationSafe,navElement});
})();

(()=>{'use strict';
const G=globalThis.ClarityGuard,originalOpen=window.open;
let cfg={...G.defaults},lastClick=null;
/* the reason travels in the event name: event details do not cross from the page world into the extension's world */const report=(kind='')=>{document.dispatchEvent(new Event('clarity-guard-popup-v26'));if(kind)document.dispatchEvent(new Event('clarity-guard-popup-'+kind+'-v571'));};
document.addEventListener('clarity-guard-config-v26',e=>{try{const v=JSON.parse(e.detail);for(const k of Object.keys(G.defaults))if(typeof v[k]==='boolean')cfg[k]=v[k];}catch{}},true);
function remember(e){if(!e.isTrusted)return;const a=G.anchor(e),n=G.navElement(e);lastClick=(a||n)?{url:a?G.parse(a.href)?.href:null,nav:!!n,at:performance.now()}:null;}
window.addEventListener('click',remember,true);window.addEventListener('auxclick',remember,true);
function guardedOpen(url,target,features){
 const raw=String(url??''),name=String(target??'_blank').toLowerCase(),u=G.parse(raw),sameTarget=['_self','_parent','_top'].includes(name),strict=G.strict(cfg);
 if(cfg.adblock&&G.isAd(raw)){report('ad');return null;}
 if(cfg.popupGuard){
  const recent=lastClick&&performance.now()-lastClick.at<850,gesture=!!navigator.userActivation?.isActive||!!recent,explicit=recent&&lastClick.url===u?.href;
  if(recent&&lastClick.nav&&u&&/^https?:$/.test(u.protocol)&&!G.external(u))return Reflect.apply(originalOpen,this,arguments);
  const external=G.external(u),unsafe=!!raw&&(!u||!/^https?:$/.test(u.protocol));
  /* 5.7.1: on ordinary sites a popup the user tapped for (share, sign-in windows) is allowed; untapped popups and unsafe URLs stay blocked everywhere, and harmful sites keep the full rule. */const block=strict?((external||unsafe||!raw)||(!sameTarget&&(!gesture||(!explicit&&(external||unsafe||!raw))))):(!sameTarget&&(!gesture||unsafe));if(block){report(gesture?'':'nogesture');return null;}
 }
 return Reflect.apply(originalOpen,this,arguments);
}
try{window.open=guardedOpen;}catch{}
})();
