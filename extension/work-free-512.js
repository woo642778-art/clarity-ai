/* Clarity 5.12.0: work information without an API key (5.15.0: the only mode; 5.17.0: manga and novels as well as webtoons).
   Public sources that need no key and accept requests from a browser: AniList (GraphQL; webtoons, manga, manhua, web novels and
   light novels), Kitsu (Korean titles, abbreviations, its own rating), Wikidata (the medium in Korean, the AniList id, Korean names
   of authors and publishers, volume count, official site) and Korean Wikipedia (Korean synopsis), plus the reading site's own
   description. A Korean title found in one source is used to look the work up in the others. MangaUpdates refuses requests that
   carry an Origin header and MangaDex puts browsers through a bot check, so neither can be used from an extension. A work is
   shown only when one of its titles matches the cleaned work name exactly or closely (one contains the other); otherwise the
   closest titles are offered to pick from. Also: title search, trending new works, rankings by genre and the rating summary. */
var ClarityWorkFree=(()=>{'use strict';
 const norm=t=>String(t||'').toLowerCase().normalize('NFKC').replace(/\((?:소설|novel|웹툰|webtoon|만화|manhwa|manga|라이트\s*노벨|light novel)\)/g,'').replace(/(?:\s|^)(?:완결|최신화|무료|웹툰)$/,'').replace(/[\s\-–—:|·.,!?'"“”‘’()[\]{}<>~]/g,'');
 const STATUS={RELEASING:'연재 중',FINISHED:'완결',HIATUS:'휴재',NOT_YET_RELEASED:'연재 예정',CANCELLED:'연재 중단'};
 const GENRE={Action:'액션',Adventure:'모험',Comedy:'코미디',Drama:'드라마',Ecchi:'에치',Fantasy:'판타지',Horror:'공포',Mahou:'마법소녀','Mahou Shoujo':'마법소녀',Mecha:'메카',Music:'음악',Mystery:'미스터리',Psychological:'심리',Romance:'로맨스','Sci-Fi':'SF','Slice of Life':'일상',Sports:'스포츠',Supernatural:'초자연',Thriller:'스릴러',Josei:'여성향',Seinen:'청년',Shoujo:'소녀',Shounen:'소년','Martial Arts':'무협',Historical:'시대극','School Life':'학원',Tragedy:'비극',Yaoi:'BL',Yuri:'GL','Shounen Ai':'BL','Shoujo Ai':'GL',Harem:'하렘',Gender_Bender:'성전환','Gender Bender':'성전환',Mature:'성인',Adult:'성인',Smut:'성인',Hentai:'성인'};
 const PLATFORM={'Naver Webtoon':'네이버웹툰','Naver Series':'네이버 시리즈','Kakao Webtoon':'카카오웹툰','KakaoPage':'카카오페이지','Kakao Page':'카카오페이지','Daum Webtoon':'다음웹툰','Lezhin':'레진코믹스','Lezhin Comics':'레진코믹스','Ridibooks':'리디','RIDI':'리디','Bomtoon':'봄툰','Toptoon':'탑툰','Mr. Blue':'미스터블루','Toomics':'투믹스','KToon':'케이툰','Ktoon':'케이툰','ONESTORE':'원스토어','Bufftoon':'버프툰','Peanutoon':'피너툰','Munpia':'문피아','Joara':'조아라','Novelpia':'노벨피아'};
 const TAG={'Time Manipulation':'시간 조작',Survival:'생존',Apocalypse:'종말','Post-Apocalyptic':'포스트 아포칼립스',Reincarnation:'환생',Isekai:'이세계',Regression:'회귀','Time Loop':'타임 루프',Revenge:'복수','Video Games':'게임',Dungeon:'던전','Male Protagonist':'남자 주인공','Female Protagonist':'여자 주인공',Villainess:'악역 영애',Magic:'마법',Murim:'무림',Cultivation:'수련','Office Lady':'직장','Workplace':'직장',Gods:'신',Monsters:'몬스터','Super Power':'초능력',Swordplay:'검술',Tragedy:'비극','Love Triangle':'삼각관계',Josei:'여성향',Nobility:'귀족',Royalty:'왕족','School':'학교',Gangs:'조폭',Crime:'범죄',Zombie:'좀비',Military:'군대',Politics:'정치','Coming of Age':'성장','Found Family':'유사 가족','Kingdom Management':'영지 경영',Mythology:'신화',Writing:'작가','Fake Relationship':'계약 연애',Rehabilitation:'재활','Contract':'계약',Demons:'악마',Ninja:'닌자',Pirates:'해적',Samurai:'사무라이',Shounen:'소년','Shounen Ai':'BL',Detective:'탐정',Idol:'아이돌',Cooking:'요리',Medicine:'의학','Urban Fantasy':'현대 판타지',Wuxia:'무협',Vampire:'뱀파이어'};
 const ROLE=r=>/original/i.test(r)?'원작':/story\s*&\s*art/i.test(r)?'글·그림':/story/i.test(r)?'글':/art|illustration/i.test(r)?'그림':'';
 const clip=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n).replace(/[^.!?。다요]*$/,'').trim()||t.slice(0,n):t;};
 const sentences=(t,n)=>{const parts=String(t||'').replace(/\s+/g,' ').trim().match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)||[];return parts.slice(0,n).join(' ').trim();};
 async function json(url,opt,signal){const r=await fetch(url,{...opt,signal});if(!r.ok)throw Error(new URL(url).hostname+' '+r.status);return r.json();}
 const soft=e=>{if(e?.name==='AbortError')throw e;};
 const HANGUL=/[가-힣]/;

 /* ---------- kinds (5.17.0) ---------- */
 const isNovel=f=>f==='NOVEL';
 function kindLabel(format,country){if(isNovel(format))return country==='KR'?'웹소설':country==='JP'?'라이트 노벨':country==='CN'?'중국 소설':'소설';return country==='KR'?'웹툰':country==='JP'?'만화':country==='CN'?'중국 만화':country==='TW'?'대만 만화':'만화';}
 const kindOf=format=>isNovel(format)?'novel':'comic';
 // Korean readers know Japanese and Chinese works by their Korean names: a Hangul synonym first, then the English title.
 const displayTitle=m=>{const t=m?.title||{};if(m?.countryOfOrigin==='KR')return t.native||t.english||t.romaji||'';return (m?.synonyms||[]).find(x=>HANGUL.test(x))||t.english||t.romaji||t.native||'';};
 // Rankings and new works per kind. AniList lists no Korean web novels and Kitsu only a handful, so there is no web-novel ranking.
 const KINDS={webtoon:{label:'웹툰',country:'KR',fmt:['MANGA','ONE_SHOT']},manga:{label:'만화',country:'JP',fmt:['MANGA','ONE_SHOT']},manhua:{label:'중국 만화',country:'CN',fmt:['MANGA','ONE_SHOT']},lnovel:{label:'라노벨',country:'JP',fmt:['NOVEL']}};

 /* ---------- AniList ---------- */
 const MF=`id siteUrl countryOfOrigin format status chapters volumes averageScore meanScore popularity startDate{year} endDate{year} title{romaji english native} synonyms genres description(asHtml:false) coverImage{large color} externalLinks{url site language type} tags{name rank isMediaSpoiler isGeneralSpoiler} staff(perPage:6){edges{role node{name{full native} siteUrl}}} relations{edges{relationType node{type format status countryOfOrigin synonyms title{native english romaji} siteUrl}}} recommendations(perPage:6,sort:RATING_DESC){nodes{rating mediaRecommendation{title{native english romaji} synonyms siteUrl countryOfOrigin format}}}`;
 const AQ=`query($s:String,$fmt:[MediaFormat]){Page(perPage:8){media(search:$s,type:MANGA,format_in:$fmt,sort:SEARCH_MATCH){${MF}}}}`;
 const AQID=`query($id:Int){Media(id:$id,type:MANGA){${MF}}}`;
 const gql=(query,variables,signal)=>json('https://graphql.anilist.co',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({query,variables})},signal);
 async function anilist(name,fmt,signal,retry=true){let j;try{j=await gql(AQ,{s:name,fmt:fmt||undefined},signal);}catch(e){/* rate limit: one retry after a short pause */if(retry&&/ 429$/.test(e?.message||'')){await new Promise(r=>setTimeout(r,2000));return anilist(name,fmt,signal,false);}throw e;}return j?.data?.Page?.media||[];}
 async function anilistById(id,signal){const j=await gql(AQID,{id:Number(id)},signal);return j?.data?.Media||null;}
 const aniTitles=m=>[m.title?.native,m.title?.english,m.title?.romaji,...(m.synonyms||[])].filter(Boolean);

 /* ---------- Korean Wikipedia ---------- */
 const WH={};/* no custom header: it would need a CORS preflight, which Wikimedia does not answer while it rate-limits */
 const wikiQ=params=>'https://ko.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',prop:'extracts|info',exintro:'1',explaintext:'1',exlimit:'4',inprop:'url',format:'json',formatversion:'2',origin:'*',...params});
 async function wikipedia(name,signal){const j=await json(wikiQ({generator:'search',gsrsearch:name,gsrlimit:'4'}),WH,signal);return (j?.query?.pages||[]).sort((a,b)=>(a.index||0)-(b.index||0));}
 async function wikipediaTitle(title,signal){const j=await json(wikiQ({titles:title,redirects:'1'}),WH,signal);return (j?.query?.pages||[]).find(p=>p.extract)||null;}

 /* ---------- Wikidata (5.17.0) ---------- */
 const WD='https://www.wikidata.org/w/api.php';
 const WANT={comic:/웹툰|만화|만화책|manhwa|manga|manhua|comic|코믹/i,novel:/소설|노벨|novel/i,any:/웹툰|만화|소설|노벨|manhwa|manga|manhua|comic|novel/i};
 const NOT=/애니메이션|영화|드라마|게임|음반|노래|방송|에피소드|등장인물|캐릭터|video game|film|television|anime|character/i;
 async function wdFind(name,kind,signal){const p=new URLSearchParams({action:'wbsearchentities',search:name,language:'ko',uselang:'ko',type:'item',limit:'7',format:'json',origin:'*'});
  const j=await json(WD+'?'+p,WH,signal);const n=norm(name),want=WANT[kind]||WANT.any;
  return (j?.search||[]).find(x=>(norm(x.label)===n||norm(x.match?.text)===n)&&want.test(x.description||'')&&!NOT.test(x.description||''))||null;}
 async function wdEntities(ids,props,signal){if(!ids.length)return {};const p=new URLSearchParams({action:'wbgetentities',ids:ids.slice(0,30).join('|'),props,languages:'ko|en|ja',sitefilter:'kowiki',format:'json',origin:'*'});return (await json(WD+'?'+p,WH,signal))?.entities||{};}
 const claim=(e,p)=>(e?.claims?.[p]||[]).map(s=>s.mainsnak?.datavalue?.value).filter(v=>v!=null);
 const qids=(e,p)=>claim(e,p).map(v=>v?.id).filter(Boolean);
 async function wikidata(name,kind,signal){const hit=await wdFind(name,kind,signal);if(!hit)return null;const e=(await wdEntities([hit.id],'claims|labels|sitelinks',signal))[hit.id];if(!e)return null;
  const people={author:qids(e,'P50'),art:qids(e,'P110'),creator:qids(e,'P170'),pub:qids(e,'P123')};
  let names={};try{const ents=await wdEntities([...new Set(Object.values(people).flat())],'labels',signal);for(const [id,x] of Object.entries(ents))names[id]=x.labels?.ko?.value||x.labels?.en?.value||'';}catch(err){soft(err);}
  const label=id=>names[id]||'';const vol=claim(e,'P2635')[0]?.amount;const date=claim(e,'P577')[0]?.time||'';
  return {id:hit.id,url:'https://www.wikidata.org/wiki/'+hit.id,label:e.labels?.ko?.value||hit.label||'',description:hit.description||'',anilist:claim(e,'P8731')[0]||'',
   authors:[...people.creator.map(id=>({role:'글·그림',name:label(id)})),...people.author.filter(id=>!people.creator.includes(id)).map(id=>({role:people.art.includes(id)?'글·그림':'글',name:label(id)})),...people.art.filter(id=>!people.author.includes(id)&&!people.creator.includes(id)).map(id=>({role:'그림',name:label(id)}))].filter(a=>a.name),
   publishers:people.pub.map(label).filter(Boolean),volumes:vol?Math.round(Math.abs(Number(vol))):0,year:/^[+-]?(\d{4})/.exec(date)?.[1]||'',official:claim(e,'P856')[0]||'',wiki:e.sitelinks?.kowiki?.title||''};}

 /* ---------- Kitsu (5.14.0) ---------- */
 const KT='https://kitsu.io/api/edge/manga',KH={headers:{accept:'application/vnd.api+json'}};
 async function kitsu(name,signal){const p=new URLSearchParams();p.append('filter[text]',name);p.append('page[limit]','6');p.append('include','categories');p.append('fields[categories]','title');
  const j=await json(KT+'?'+p,KH,signal);const cats={};for(const x of j?.included||[])if(x.type==='categories')cats[x.id]=x.attributes?.title||'';
  return (j?.data||[]).map(x=>({...x,genres:(x.relationships?.categories?.data||[]).map(c=>cats[c.id]).filter(Boolean)}));}
 const ktTitles=k=>{const a=k?.attributes||{};return [...Object.values(a.titles||{}),a.canonicalTitle,...(a.abbreviatedTitles||[])].filter(Boolean);};
 const ktKind=k=>/novel/i.test(k?.attributes?.subtype||'')?'novel':'comic';

 /* ---------- what readers say (5.18.0) ---------- */
 const RVQ=`query($id:Int){Media(id:$id){reviews(perPage:3,sort:RATING_DESC){pageInfo{total} nodes{summary score rating ratingAmount siteUrl}}}}`;
 async function reviews(id,signal){const r=(await gql(RVQ,{id:Number(id)},signal))?.data?.Media?.reviews;return {total:r?.pageInfo?.total||0,items:(r?.nodes||[]).filter(n=>n.summary).map(n=>({text:String(n.summary).slice(0,300),score:n.score,helpful:n.rating||0,votes:n.ratingAmount||0,url:n.siteUrl}))};}
 async function reactions(k,signal){const p=new URLSearchParams();p.append('filter[mangaId]',k.id);p.append('sort','-upVotesCount');p.append('page[limit]','5');const j=await json('https://kitsu.io/api/edge/media-reactions?'+p,KH,signal);
  const url='https://kitsu.app/manga/'+(k.attributes?.slug||k.id)+'/reactions';return {total:j?.meta?.count||0,url,items:(j?.data||[]).filter(x=>x.attributes?.reaction).map(x=>({text:String(x.attributes.reaction).slice(0,300),votes:x.attributes.upVotesCount||0}))};}

 /* ---------- names to try ---------- */
 /* 5.13.0: reading sites put their own name, episode numbers and tags like [완결] around the title, so several cleaned
    names are tried in turn (the detected name, og:title, headings, each part of the page title). */
 const NOISE=/^(?:완결|연재|연재중|휴재|최신|최신화|무료|성인|19|19금|19세|15|15세|bl|gl|단편|웹툰|만화|소설|웹소설|라노벨|신작|추천|인기|hot|new|up|수정본|수정판|개정판|개정본|리마스터|리메이크|완전판|무삭제|무삭제판|연재본|단행본|성인판|19금판|컬러|컬러판|흑백|공식|정식)$/i;
 const SITE=/(?:토끼|툰|코믹|마루|망가|웹툰|만화|소설|노벨|사이트|보기|다시보기|tv)$/i;
 function cleanName(t){t=String(t||'').normalize('NFKC').replace(/\s+/g,' ').trim();
  t=t.replace(/[\[(【〔]\s*([^\])】〕]{0,12})\s*[\])】〕]/g,(m,x)=>NOISE.test(x.trim())?' ':m).trim();
  t=t.replace(/\s*(?:제\s*)?\d+(?:\.\d+)?\s*(?:화|회|話|편|장|권)(?![가-힣]).*$/,'').replace(/\s*(?:ep|episode|chapter|ch|vol)\.?\s*\d+.*$/i,'').trim();
  t=t.replace(/^[\[(【].*?[\])】]\s*/,m=>/[가-힣a-z]{3,}/i.test(m)&&!NOISE.test(m.replace(/[\[\]()【】]/g,'').trim())?m:'').trim();
  return t.replace(/[\s\-–|:>·]+$/,'').trim();}
 function names(info,name){const out=[];const add=t=>{t=cleanName(t);if(t.length>=2&&t.length<=60&&!out.some(x=>norm(x)===norm(t)))out.push(t);};
  const season=t=>String(t||'').replace(/\s*(?:시즌|season|s)\s*\d+\s*$/i,'').replace(/\s*(?:외전|번외편?|특별편)\s*$/,'').trim();
  add(name);add(season(cleanName(name)));for(const t of [name,info?.og,...(info?.heads||[]),info?.title]){if(!t)continue;add(t);const parts=String(t).split(/\s+[|\-–>:]{1,2}\s+|\s*[|>]\s*/).map(x=>x.trim()).filter(Boolean);
   for(const x of parts)if(!(parts.length>1&&SITE.test(x.replace(/\s+/g,''))&&x.length<=8)){add(x);add(season(cleanName(x)));}}
  return out.slice(0,5);}
 // A title with a subtitle ("무직전생 〜다른 세계 가면 진심 낸다〜", "Re:ZERO -Starting Life…-") also matches its main part.
 const main=t=>String(t||'').split(/\s*[〜~～]\s*|[：:]\s+|\s+[-–—(（]\s*/)[0];
 const same=(titles,n)=>titles.some(t=>norm(t)===n||(norm(main(t)).length>=3&&norm(main(t))===n));
 // Close enough: one name contains the other and the shorter is at least 60 % of the longer (a site name or a season tag around it).
 const near=(titles,n)=>titles.some(t=>{const k=norm(t);if(k.length<3||n.length<3)return false;const [a,b]=k.length<n.length?[k,n]:[n,k];return b.includes(a)&&a.length/b.length>=.6;});
 // Among works with the same title, the requested kind wins; without one, comics come before novels.
 const pick=(list,test,kind)=>{const hits=list.filter(test);return hits.find(m=>kindOf(m.format)===(kind||'comic'))||(kind?null:hits[0])||null;};

 /* ---------- gather ---------- */
 async function gather(info,name,signal){const kind=info?.kind==='novel'?'novel':info?.kind==='comic'?'comic':'';const fmt=kind==='novel'?['NOVEL']:kind==='comic'?['MANGA','ONE_SHOT']:null;
  const tries=names(info,name);const failed=[];let A=[],a=null,used=tries[0]||name,fuzzy=false;
  for(const t of tries.slice(0,4)){let list=[];try{list=await anilist(t,fmt,signal);}catch(e){soft(e);failed.push('AniList');break;}
   if(!A.length)A=list;const n=norm(t);a=pick(list,m=>same(aniTitles(m),n),kind);if(a){used=t;break;}}
  if(!a){for(const t of tries.slice(0,4)){const n=norm(t);a=pick(A,m=>near(aniTitles(m),n),kind);if(a){used=t;fuzzy=true;break;}}}
  const best=a?(a.countryOfOrigin==='KR'?a.title?.native:HANGUL.test(used)?used:displayTitle(a)):used;const want=kind||(a?kindOf(a.format):'');
  const [wikiR,ktR,wdR]=await Promise.allSettled([wikipedia(best,signal),kitsu(best,signal),wikidata(best,want,signal)]);
  for(const r of [wikiR,ktR,wdR])if(r.status==='rejected')soft(r.reason);
  if(wikiR.status==='rejected')failed.push('위키백과');if(ktR.status==='rejected')failed.push('Kitsu');
  const d=wdR.status==='fulfilled'?wdR.value:null;
  const wn=new Set([norm(best),norm(d?.label),...tries.map(norm)].filter(Boolean));
  const K=wikiR.status==='fulfilled'?wikiR.value:[];
  const wikiKind=p=>/\((?:만화|웹툰)\)/.test(p.title)?'comic':/\((?:소설|라이트 노벨|웹소설)\)/.test(p.title)?'novel':'';
  let w=K.find(p=>wn.has(norm(String(p.title||'').replace(/\s*\(.*?\)\s*$/,'')))&&(!want||!wikiKind(p)||wikiKind(p)===want))||null;
  // Wikidata names the Korean Wikipedia article of exactly this work.
  if(!w&&d?.wiki){try{w=await wikipediaTitle(d.wiki,signal);}catch(e){soft(e);}}
  const k=(ktR.status==='fulfilled'?ktR.value:[]).find(x=>[...wn].some(n=>same(ktTitles(x),n))&&(!want||ktKind(x)===want))||null;
  // Wikidata links the AniList entry by id: the surest way to the right entry for a Korean title of a Japanese work.
  if(d?.anilist&&!failed.includes('AniList')&&(!a||String(a.id)!==String(d.anilist))&&(!a||fuzzy)){try{const m=await anilistById(d.anilist,signal);if(m&&(!kind||kindOf(m.format)===kind)){a=m;fuzzy=false;}}catch(e){soft(e);}}
  // A Korean title another source knows (an abbreviation, a translated title): search AniList once more under it.
  if(!a&&!failed.includes('AniList'))for(const t of [d?.label,k?.attributes?.titles?.ko_kr,w&&String(w.title).replace(/\s*\(.*?\)\s*$/,'')]){if(!t||tries.slice(0,4).some(x=>norm(x)===norm(t)))continue;try{a=pick(await anilist(t,fmt,signal),m=>same(aniTitles(m),norm(t)),kind);}catch(e){soft(e);}if(a)break;}
  const KL=ktR.status==='fulfilled'?ktR.value:[];
  const candidates=[];if(!a&&!w&&!k&&!d){const seen=new Set();const push=(t,kd,label)=>{const key=norm(t)+kd;if(!t||seen.has(key)||candidates.length>=6)return;seen.add(key);candidates.push({title:t,kind:kd,label});};
   for(const m of A)push(displayTitle(m),kindOf(m.format),kindLabel(m.format,m.countryOfOrigin));for(const x of KL)push(x.attributes?.titles?.ko_kr,ktKind(x),ktKind(x)==='novel'?'소설':'만화');}
  // The other form of the same story under the same title: a novel next to a comic on Kitsu, or a comic on AniList for a novel.
  let twin=null;const kindNow=a?kindOf(a.format):k?ktKind(k):want;const tn=norm(a?.countryOfOrigin==='KR'?a.title?.native:best);
  if(kindNow==='comic'){const x=KL.find(y=>ktKind(y)==='novel'&&same(ktTitles(y),tn));if(x)twin={kind:'novel',title:x.attributes?.titles?.ko_kr||x.attributes?.canonicalTitle,label:'원작 '+(x.attributes?.titles?.ko_kr?'웹소설':'소설')};}
  else if(kindNow==='novel'&&!failed.includes('AniList')){try{const m=pick(await anilist(best,['MANGA','ONE_SHOT'],signal),y=>same(aniTitles(y),norm(best)),'comic');if(m)twin={kind:'comic',title:displayTitle(m),label:kindLabel(m.format,m.countryOfOrigin)+'판'};}catch(e){soft(e);}}
  return {a,k,w,d,failed:[...new Set(failed)],candidates,used,fuzzy,kind,twin};}

 function koreanSynopsis(info,w){if(w?.extract){const s=sentences(w.extract,4);if(s.length>30)return {text:clip(s,460),source:'위키백과',url:w.fullurl||''};}
  const t=String(info?.desc||'').trim();if(t.length>=40&&!/무료|사이트|바로\s*가기|최신화|업데이트|토렌트|다시보기/.test(t))return {text:clip(t,460),source:'보던 사이트의 소개',url:''};return null;}
 const english=t=>String(t||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/\((?:Source|From)[^)]*\)\s*$/i,'').replace(/\*\*.*$/s,'').replace(/\s+/g,' ').trim();

 async function profile(info,name,{signal}={}){const g=await gather(info,name,signal);const {a,k,w,d}=g;const ka=k?.attributes||{};
  if(!a&&!w&&!k&&!d)return {mode:'free',v:520,kind:g.kind,card:{found:false,note:g.failed.includes('AniList')?'AniList에 연결하지 못했습니다. 잠시 후 다시 시도하고, DNS 차단 앱이 graphql.anilist.co 를 막고 있지 않은지 확인하세요.':'공개 자료에서 같은 제목의 작품을 찾지 못했습니다.'},candidates:g.candidates,failed:g.failed,researched:Date.now()};
  const country=a?.countryOfOrigin||(/일본/.test(d?.description||'')?'JP':/중국/.test(d?.description||'')?'CN':/한국|대한민국/.test(d?.description||'')||ka.titles?.ko_kr?'KR':'');
  const format=a?.format||(ktKind(k)==='novel'||/소설|노벨/.test(d?.description||'')?'NOVEL':'MANGA');const kind=kindOf(format);
  const kr=country==='KR';
  const title=kr?(a?.title?.native||ka.titles?.ko_kr||d?.label||w?.title?.replace(/\s*\(.*?\)\s*$/,'')||g.used||name):(d?.label||(a&&(a.synonyms||[]).find(x=>HANGUL.test(x)))||ka.titles?.ko_kr||(HANGUL.test(g.used)?g.used:'')||(a?displayTitle(a):'')||name);
  const authors=[];const seenA=new Set();
  for(const e of a?.staff?.edges||[]){const nm=e.node?.name?.native||e.node?.name?.full;const role=ROLE(e.role||'');if(!nm||seenA.has(nm)||!role)continue;seenA.add(nm);authors.push({role,name:nm,url:e.node?.siteUrl||''});}
  // Japanese and Chinese works: AniList has the names in the original script; Wikidata has them in Korean.
  if(d?.authors?.length&&(!authors.length||!authors.some(x=>HANGUL.test(x.name)))){authors.length=0;for(const x of d.authors)authors.push({...x,url:d.url});}
  const ORDER={'원작':0,'글':1,'글·그림':1,'그림':2};authors.sort((x,y)=>(ORDER[x.role]??3)-(ORDER[y.role]??3));
  const krLinks=(a?.externalLinks||[]).filter(l=>l.language==='Korean'&&(l.type==='STREAMING'||l.type==='INFO'));
  const platforms=[...new Set([...krLinks.map(l=>PLATFORM[l.site]||l.site)])].slice(0,3);
  const done=a?a.status==='FINISHED':ka.status==='finished';const status=a?STATUS[a.status]||'':(ka.status==='finished'?'완결':ka.status==='current'?'연재 중':'');
  const chapters=a?.chapters||ka.chapterCount||0,volumes=a?.volumes||ka.volumeCount||d?.volumes||0;
  const episodes=[done&&chapters?`총 ${chapters}화`:'',volumes?`${volumes}권`:''].filter(Boolean).join(' · ');
  const genres=[...new Set([...(a?.genres||(k?.genres||[]).filter(x=>GENRE[x]))].map(x=>GENRE[x]||x))].slice(0,5);
  const tags=(a?.tags||[]).filter(t=>!t.isMediaSpoiler&&!t.isGeneralSpoiler&&t.rank>=60&&TAG[t.name]).slice(0,4).map(t=>TAG[t.name]);
  const ratings=[];const sc=Number.isFinite(a?.averageScore)?a.averageScore:Number.isFinite(a?.meanScore)?a.meanScore:null;if(a&&sc!=null)ratings.push({source:'AniList',score:(sc/10).toFixed(1),scale:'10',url:a.siteUrl,votes:a.popularity,label:'관심'});
  if(k&&Number(ka.averageRating))ratings.push({source:'Kitsu',score:(Number(ka.averageRating)/10).toFixed(1),scale:'10',url:'https://kitsu.app/manga/'+(ka.slug||k.id),votes:ka.userCount||0,label:'등록'});
  const ko=koreanSynopsis(info,w);const en=english(a?.description||ka.synopsis||'');
  const rel=a?.relations?.edges||[];
  // The other form of the same story: the source novel of a comic, or the comic of a novel.
  const srcNovel=rel.find(e=>e.relationType==='SOURCE'&&e.node?.format==='NOVEL');
  const comicOf=rel.find(e=>e.relationType==='ADAPTATION'&&e.node?.type==='MANGA'&&e.node?.format!=='NOVEL');
  const other=g.twin&&g.twin.kind!==kind?g.twin:kind==='comic'&&srcNovel?{kind:'novel',title:displayTitle(srcNovel.node),label:'원작 '+kindLabel('NOVEL',srcNovel.node.countryOfOrigin)}:kind==='novel'&&comicOf?{kind:'comic',title:displayTitle(comicOf.node),label:kindLabel(comicOf.node.format,comicOf.node.countryOfOrigin)+'판'}:null;
  const src=rel.find(e=>e.relationType==='SOURCE');
  // The source novel is rarely linked on AniList; a staff credit for the original story or a Wikipedia intro that calls it a web novel shows it exists.
  const origStaff=(a?.staff?.edges||[]).filter(e=>/original/i.test(e.role||'')).map(e=>e.node?.name?.native||e.node?.name?.full).filter(Boolean);
  const wikiNovel=kind==='comic'&&w?.extract&&/웹\s?소설|장편\s?소설|라이트\s?노벨/.test(sentences(w.extract,1));
  const original=kind==='novel'?'':src?`${displayTitle(src.node)}${src.node.format==='NOVEL'?' ('+kindLabel('NOVEL',src.node.countryOfOrigin)+')':''}`:wikiNovel?`웹소설 《${title}》${origStaff.length?' (작가 '+origStaff.join(', ')+')':''}`:origStaff.length?`원작 있음 (원작자 ${origStaff.join(', ')})`:'';
  const ANI={TV:0,TV_SHORT:1,ONA:2,MOVIE:3};const adaptations=[...rel.filter(e=>e.relationType==='ADAPTATION'&&e.node?.type==='ANIME').sort((x,y)=>(ANI[x.node.format]??5)-(ANI[y.node.format]??5)).map(e=>`애니메이션 ${(e.node.synonyms||[]).find(x=>HANGUL.test(x))||e.node.title?.english||e.node.title?.romaji||e.node.title?.native}${e.node.status==='NOT_YET_RELEASED'?' (방영 예정)':''}`),...(kind==='novel'&&comicOf?[`${kindLabel(comicOf.node.format,comicOf.node.countryOfOrigin)} ${displayTitle(comicOf.node)}`]:[])].slice(0,3);
  const similar=[];const seenS=new Set([norm(title)]);
  for(const r of a?.recommendations?.nodes||[]){const m=r.mediaRecommendation;if(!m)continue;const t=displayTitle(m);if(!t||seenS.has(norm(t)))continue;seenS.add(norm(t));similar.push({title:t,kind:kindOf(m.format),reason:`${kindLabel(m.format,m.countryOfOrigin)} · AniList 독자 추천`,url:m.siteUrl});if(similar.length>=5)break;}
  const sources=[];if(a)sources.push({title:'AniList',url:a.siteUrl});if(k)sources.push({title:'Kitsu',url:'https://kitsu.app/manga/'+(ka.slug||k.id)});if(d)sources.push({title:'위키데이터',url:d.url});if(w?.fullurl)sources.push({title:'위키백과',url:w.fullurl});
  const alt=[...new Set([kr?'':a?.title?.native,a?.title?.english,ka.titles?.en,a?.title?.romaji].filter(t=>t&&norm(t)!==norm(title)))].slice(0,2);
  const year=a?.startDate?.year||String(ka.startDate||'').slice(0,4)||d?.year||'';
  const official=krLinks[0]?.url||d?.official||'';
  const card={found:true,title,kind,kind_label:kindLabel(format,country),alt_titles:alt,authors,platform:platforms.join(' · '),publishers:d?.publishers||[],status,episodes,start_year:year?String(year):'',genres,ratings,
   synopsis:ko?.text||'',synopsis_source:ko?.source||'',synopsis_en:ko?'':clip(sentences(en,4),520),original_source:src?'AniList':wikiNovel?'위키백과':origStaff.length?'AniList 원작자 표기':'',hooks:tags.length?[tags.join(' · ')]:[],original,adaptations,similar,other,official_url:official,
   note:[g.fuzzy?`페이지 제목과 조금 달라 ‘${title}’(으)로 찾았습니다. 다른 작품이면 위 칸에서 이름을 고쳐 주세요.`:'',g.failed.length?g.failed.join(', ')+'에 연결하지 못해 그 자료는 빠졌습니다.':''].filter(Boolean).join(' '),popularity:a?.popularity||0,sources};
  const [rvR,rcR]=await Promise.allSettled([a?reviews(a.id,signal):null,k?reactions(k,signal):null]);for(const r of [rvR,rcR])if(r.status==='rejected')soft(r.reason);
  card.reviews=rvR.value||null;card.reactions=rcR.value||null;
  const cover=a?.coverImage?.large||ka.posterImage?.medium||'';
  const anilistLite={id:a?.id||0,url:a?.siteUrl||'',cover,color:a?.coverImage?.color||'',score:a?.averageScore,popularity:a?.popularity||0,titles:a?aniTitles(a).slice(0,6):ktTitles(k).slice(0,6)};
  const links=krLinks.map(l=>({site:PLATFORM[l.site]||l.site,url:l.url}));if(!links.length&&d?.official)links.push({site:'공식 사이트',url:d.official});
  return {mode:'free',v:520,kind,card,anilist:anilistLite,links,researched:Date.now()};}

 /* ---------- rating summary (5.15.0) ---------- */
 function ratingSummary(c){const rs=c?.ratings||[];if(!rs.length)return c?.popularity?`AniList와 Kitsu에 아직 평점이 집계되지 않았습니다. 새로 시작했거나 평가한 사람이 적은 작품은 점수가 표시되지 않습니다 (AniList 관심 등록 ${Number(c.popularity).toLocaleString('ko-KR')}명).`:'공개된 평점이 없습니다.';
  const vs=rs.map(r=>Number(r.score)).filter(Number.isFinite);if(!vs.length)return '';const v=vs.reduce((x,y)=>x+y,0)/vs.length;
  return `${vs.length>1?`${vs.length}곳 평균 ${v.toFixed(1)} · `:''}${v>=8?'높은 편':v>=7?'무난하게 좋은 편':v>=6?'호불호가 갈리는 편':'낮은 편'}. 해외 독자 사이트 기준이며 국내 플랫폼 별점은 공개 자료로 가져올 수 없습니다.`;}

 /* ---------- search (5.15.0; 5.17.0: every kind) ---------- */
 const SQ=`query($s:String){Page(perPage:20){media(search:$s,type:MANGA,sort:SEARCH_MATCH){id siteUrl isAdult countryOfOrigin format status chapters averageScore meanScore popularity startDate{year} title{native english romaji} synonyms genres coverImage{large color}}}}`;
 async function search(q,signal){q=String(q||'').trim();if(q.length<1)return [];
  const [al,kt]=await Promise.allSettled([gql(SQ,{s:q},signal),kitsu(q,signal)]);
  for(const r of [al,kt])if(r.status==='rejected')soft(r.reason);
  if(al.status==='rejected'&&kt.status==='rejected')throw al.reason;
  const out=[],seen=new Set();const add=x=>{const key=norm(x.title)+'|'+x.kind;if(!norm(x.title)||seen.has(key))return;seen.add(key);out.push(x);};
  for(const m of al.status==='fulfilled'?al.value?.data?.Page?.media||[]:[]){const title=displayTitle(m);const sc=Number.isFinite(m.averageScore)?m.averageScore:m.meanScore;const orig=m.countryOfOrigin==='KR'?m.title?.english:m.title?.native;
   add({title,sub:orig&&orig!==title?orig:'',kr:m.countryOfOrigin==='KR',kind:kindOf(m.format),label:kindLabel(m.format,m.countryOfOrigin),adult:!!m.isAdult,cover:m.isAdult?'':m.coverImage?.large||'',color:m.coverImage?.color||'',score:Number.isFinite(sc)?(sc/10).toFixed(1):'',year:m.startDate?.year||'',status:STATUS[m.status]||'',genre:(m.genres||[]).slice(0,2).map(x=>GENRE[x]||x).join(' · '),titles:aniTitles(m)});}
  for(const k of kt.status==='fulfilled'?kt.value||[]:[]){const a=k.attributes||{};const title=a.titles?.ko_kr||a.titles?.en||a.canonicalTitle;if(!title)continue;const kind=ktKind(k);const country=/manhwa/i.test(a.subtype||'')||a.titles?.ko_kr&&!a.titles?.ja_jp?'KR':/manhua/i.test(a.subtype||'')?'CN':'JP';
   add({title,sub:a.titles?.ko_kr&&a.titles?.en?a.titles.en:'',kr:country==='KR',kind,label:kindLabel(kind==='novel'?'NOVEL':'MANGA',country),adult:a.ageRating==='R18',cover:a.ageRating==='R18'?'':a.posterImage?.small||a.posterImage?.medium||'',color:'',score:Number(a.averageRating)?(Number(a.averageRating)/10).toFixed(1):'',year:String(a.startDate||'').slice(0,4),status:a.status==='finished'?'완결':a.status==='current'?'연재 중':'',genre:'',titles:ktTitles(k)});}
  // Exact title matches first, then Korean works, comics before novels of the same name; otherwise each source's own relevance order.
  const n=norm(q);return out.map((x,i)=>({x,i,r:(x.titles.some(t=>norm(t)===n)?0:4)+(x.kr?0:1)+(x.kind==='novel'?.5:0)})).sort((a,b)=>a.r-b.r||a.i-b.i).map(o=>o.x).slice(0,24);}

 /* ---------- 장르별 순위 (5.16.0; 5.17.0: per kind) ----------
    AniList, no adult works. genre_in and tag_in require every listed value, so a category that means "any of these tags"
    (회귀·환생) runs one query per tag and merges them. Tags count only when AniList voters rank them 60 % or more for the work,
    so a passing mention does not put a work in the category. 평점 needs at least 1,000 interested readers (300 for novels,
    which have fewer readers on AniList), so a handful of votes cannot top the list. */
 const CATS=[
  {id:'all',label:'전체'},
  {id:'fantasy',label:'판타지',g:['Fantasy'],gn:['Romance']},
  {id:'rofan',label:'로판',g:['Romance','Fantasy']},
  {id:'urban',label:'현판',t:['Urban Fantasy']},
  {id:'murim',label:'무협',t:['Wuxia']},
  {id:'regress',label:'회귀·환생',any:['Reincarnation','Time Loop','Age Regression']},
  {id:'isekai',label:'이세계',t:['Isekai']},
  {id:'dungeon',label:'헌터·던전',t:['Dungeon']},
  {id:'game',label:'게임',t:['Video Games']},
  {id:'villainess',label:'악녀',t:['Villainess']},
  {id:'romance',label:'로맨스',g:['Romance'],gn:['Fantasy']},
  {id:'action',label:'액션',g:['Action']},
  {id:'drama',label:'드라마',g:['Drama']},
  {id:'thriller',label:'스릴러',g:['Thriller']},
  {id:'horror',label:'공포',g:['Horror']},
  {id:'mystery',label:'미스터리',g:['Mystery']},
  {id:'comedy',label:'코미디',g:['Comedy']},
  {id:'daily',label:'일상',g:['Slice of Life']},
  {id:'school',label:'학원',t:['School']},
  {id:'fight',label:'일진·싸움',t:['Delinquents']},
  {id:'sports',label:'스포츠',g:['Sports']},
  {id:'scifi',label:'SF',g:['Sci-Fi']},
  {id:'apoc',label:'아포칼립스',t:['Post-Apocalyptic']},
  {id:'bl',label:'BL',t:["Boys' Love"]},
  {id:'gl',label:'GL',t:['Yuri']}];
 const SORTS={popular:{label:'인기',sort:['POPULARITY_DESC'],key:'popularity'},score:{label:'평점',sort:['SCORE_DESC','POPULARITY_DESC'],key:'score',minPop:1000},trend:{label:'요즘 뜨는',sort:['TRENDING_DESC','POPULARITY_DESC'],key:'trending'}};
 const LF=`id title{native english romaji} synonyms countryOfOrigin format coverImage{large color} averageScore meanScore popularity trending startDate{year month} status genres`;
 const RQ=`query($page:Int,$country:CountryCode,$fmt:[MediaFormat],$g:[String],$gn:[String],$t:[String],$sort:[MediaSort],$status:MediaStatus,$minPop:Int){Page(page:$page,perPage:20){pageInfo{hasNextPage} media(type:MANGA,countryOfOrigin:$country,isAdult:false,format_in:$fmt,genre_in:$g,genre_not_in:$gn,tag_in:$t,minimumTagRank:60,status:$status,popularity_greater:$minPop,sort:$sort){${LF}}}}`;
 async function rankPage(vars,signal){const j=await gql(RQ,vars,signal);if(j?.errors?.length)throw Error('AniList '+(j.errors[0]?.message||'error'));return j?.data?.Page||{media:[],pageInfo:{}};}
 const item=m=>({title:displayTitle(m),kind:kindOf(m.format),cover:m.coverImage?.large||'',color:m.coverImage?.color||'',score:Number.isFinite(m.averageScore)?m.averageScore:m.meanScore,popularity:m.popularity||0,year:m.startDate?.year||'',start:m.startDate?.year?`${m.startDate.year}.${m.startDate.month||''}`:'',status:STATUS[m.status]||'',genre:(m.genres||[]).slice(0,2).map(x=>GENRE[x]||x).join(' · ')});
 async function ranking(kindId,catId,sortId,status,page,signal){const kd=KINDS[kindId]||KINDS.webtoon,cat=CATS.find(c=>c.id===catId)||CATS[0],so=SORTS[sortId]||SORTS.popular;page=Math.max(1,page|0);
  const key=`clarity517.rank.${kindId}.${cat.id}.${sortId}.${status||'any'}.${page}`;try{const c=JSON.parse(localStorage.getItem(key)||'null');if(c&&Date.now()-c.at<6*3600e3)return c.v;}catch{}
  const minPop=so.minPop?(kd.fmt.includes('NOVEL')?300:so.minPop):undefined;
  const base={page,country:kd.country,fmt:kd.fmt,sort:so.sort,status:status||undefined,minPop,g:cat.g,gn:cat.gn};
  const pages=await Promise.all((cat.any?cat.any.map(t=>({...base,t:[t]})):[{...base,t:cat.t}]).map(v=>rankPage(v,signal)));
  const seen=new Set(),items=[];for(const pg of pages)for(const m of pg.media||[]){if(seen.has(m.id))continue;seen.add(m.id);items.push(m);}
  const val=m=>so.key==='score'?(Number.isFinite(m.averageScore)?m.averageScore:m.meanScore||0):m[so.key]||0;if(cat.any)items.sort((a,b)=>val(b)-val(a)||(b.popularity||0)-(a.popularity||0));
  const v={more:pages.some(x=>x.pageInfo?.hasNextPage),items:items.slice(0,cat.any?20:items.length).map(item).filter(x=>x.title)};
  try{localStorage.setItem(key,JSON.stringify({at:Date.now(),v}));}catch{}return v;}

 /* ---------- 요즘 뜨는 신작 (5.14.0; 5.17.0: per kind) ---------- */
 const FQ=`query($since:FuzzyDateInt,$country:CountryCode,$fmt:[MediaFormat]){Page(perPage:18){media(type:MANGA,countryOfOrigin:$country,format_in:$fmt,isAdult:false,startDate_greater:$since,sort:[TRENDING_DESC,POPULARITY_DESC]){${LF}}}}`;
 async function fresh(kindId,signal){const kd=KINDS[kindId]||KINDS.webtoon;const key='clarity517.fresh.'+(KINDS[kindId]?kindId:'webtoon');try{const c=JSON.parse(localStorage.getItem(key)||'null');if(c&&Date.now()-c.at<6*3600e3&&Array.isArray(c.list))return c.list;}catch{}
  const d=new Date();d.setFullYear(d.getFullYear()-1);const since=Number(d.toISOString().slice(0,10).replace(/-/g,''));
  const j=await gql(FQ,{since,country:kd.country,fmt:kd.fmt},signal);
  const list=(j?.data?.Page?.media||[]).map(item).filter(x=>x.title);
  try{localStorage.setItem(key,JSON.stringify({at:Date.now(),list}));}catch{}return list;}

 return {profile,fresh,search,ranking,CATS,SORTS,KINDS,ratingSummary,norm};
})();
