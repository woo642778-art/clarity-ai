/* Clarity 5.12.0: work information without an API key.
   Public sources that need no key and accept requests from a browser: AniList (GraphQL), Korean Wikipedia (MediaWiki API),
   and since 5.14.0 Kitsu (Korean titles, abbreviations, its own rating), plus the reading site's own description. A Korean title
   found in Kitsu or Wikipedia is searched on AniList again. (MangaUpdates refuses requests that carry an Origin header and
   MangaDex puts browsers through a bot check, so neither can be used from an extension.) A source is used only when one of its titles matches the work name exactly, so a similar title is never
   shown as this work; when nothing matches, the closest titles are offered to pick from. Questions are answered from the
   gathered facts with the source linked; anything the facts do not cover is said plainly instead of guessed. */
var ClarityWorkFree=(()=>{'use strict';
 const norm=t=>String(t||'').toLowerCase().normalize('NFKC').replace(/\((?:소설|novel|웹툰|webtoon|만화|manhwa)\)/g,'').replace(/(?:\s|^)(?:완결|최신화|무료|웹툰)$/,'').replace(/[\s\-–—:|·.,!?'"“”‘’()[\]{}<>~]/g,'');
 const STATUS={RELEASING:'연재 중',FINISHED:'완결',HIATUS:'휴재',NOT_YET_RELEASED:'연재 예정',CANCELLED:'연재 중단'};
 const GENRE={Action:'액션',Adventure:'모험',Comedy:'코미디',Drama:'드라마',Ecchi:'에치',Fantasy:'판타지',Horror:'공포',Mahou:'마법소녀','Mahou Shoujo':'마법소녀',Mecha:'메카',Music:'음악',Mystery:'미스터리',Psychological:'심리',Romance:'로맨스','Sci-Fi':'SF','Slice of Life':'일상',Sports:'스포츠',Supernatural:'초자연',Thriller:'스릴러',Josei:'여성향',Seinen:'청년',Shoujo:'소녀',Shounen:'소년','Martial Arts':'무협',Historical:'시대극','School Life':'학원',Tragedy:'비극',Yaoi:'BL',Yuri:'GL','Shounen Ai':'BL','Shoujo Ai':'GL',Harem:'하렘',Gender_Bender:'성전환','Gender Bender':'성전환',Mature:'성인',Adult:'성인',Smut:'성인'};
 const PLATFORM={'Naver Webtoon':'네이버웹툰','Naver Series':'네이버 시리즈','Kakao Webtoon':'카카오웹툰','KakaoPage':'카카오페이지','Kakao Page':'카카오페이지','Daum Webtoon':'다음웹툰','Lezhin':'레진코믹스','Lezhin Comics':'레진코믹스','Ridibooks':'리디','RIDI':'리디','Bomtoon':'봄툰','Toptoon':'탑툰','Mr. Blue':'미스터블루','Toomics':'투믹스','KToon':'케이툰','Ktoon':'케이툰','ONESTORE':'원스토어','Bufftoon':'버프툰','Peanutoon':'피너툰'};
 const TAG={'Time Manipulation':'시간 조작',Survival:'생존',Apocalypse:'종말','Post-Apocalyptic':'포스트 아포칼립스',Reincarnation:'환생',Isekai:'이세계',Regression:'회귀','Time Loop':'타임 루프',Revenge:'복수','Video Games':'게임',Dungeon:'던전','Male Protagonist':'남자 주인공','Female Protagonist':'여자 주인공',Villainess:'악역 영애',Magic:'마법',Murim:'무림',Cultivation:'수련','Office Lady':'직장','Workplace':'직장',Gods:'신',Monsters:'몬스터','Super Power':'초능력',Swordplay:'검술',Tragedy:'비극','Love Triangle':'삼각관계',Josei:'여성향',Nobility:'귀족',Royalty:'왕족','School':'학교',Gangs:'조폭',Crime:'범죄',Zombie:'좀비',Military:'군대',Politics:'정치','Coming of Age':'성장','Found Family':'유사 가족','Kingdom Management':'영지 경영',Mythology:'신화',Writing:'작가','Fake Relationship':'계약 연애',Rehabilitation:'재활','Contract':'계약'};
 const ROLE=r=>/original/i.test(r)?'원작':/story\s*&\s*art/i.test(r)?'글·그림':/story/i.test(r)?'글':/art/i.test(r)?'그림':'';
 const clip=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n).replace(/[^.!?。다요]*$/,'').trim()||t.slice(0,n):t;};
 const sentences=(t,n)=>{const parts=String(t||'').replace(/\s+/g,' ').trim().match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)||[];return parts.slice(0,n).join(' ').trim();};
 async function json(url,opt,signal){const r=await fetch(url,{...opt,signal});if(!r.ok)throw Error(new URL(url).hostname+' '+r.status);return r.json();}

 /* ---------- AniList ---------- */
 const AQ=`query($s:String){Page(perPage:6){media(search:$s,type:MANGA,sort:SEARCH_MATCH){id siteUrl countryOfOrigin format status chapters volumes averageScore meanScore popularity startDate{year} endDate{year} title{romaji english native} synonyms genres description(asHtml:false) coverImage{large color} externalLinks{url site language type} tags{name rank isMediaSpoiler isGeneralSpoiler} staff(perPage:6){edges{role node{name{full native} siteUrl}}} relations{edges{relationType node{type format status title{native english romaji} siteUrl}}} recommendations(perPage:6,sort:RATING_DESC){nodes{rating mediaRecommendation{title{native english romaji} siteUrl countryOfOrigin format}}}}}}`;
 async function anilist(name,signal,retry=true){let j;try{j=await json('https://graphql.anilist.co',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({query:AQ,variables:{s:name}})},signal);}catch(e){/* rate limit: one retry after a short pause */if(retry&&/ 429$/.test(e?.message||'')){await new Promise(r=>setTimeout(r,2000));return anilist(name,signal,false);}throw e;}return j?.data?.Page?.media||[];}
 const aniTitles=m=>[m.title?.native,m.title?.english,m.title?.romaji,...(m.synonyms||[])].filter(Boolean);
 const aniName=t=>t?.native||t?.english||t?.romaji||'';

 /* ---------- Korean Wikipedia ---------- */
 async function wikipedia(name,signal){const u='https://ko.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',generator:'search',gsrsearch:name,gsrlimit:'4',prop:'extracts|info',exintro:'1',explaintext:'1',exlimit:'4',inprop:'url',format:'json',formatversion:'2',origin:'*'});
  const j=await json(u,{headers:{'Api-User-Agent':'Clarity-Orion-extension (webtoon information page)'}},signal);return (j?.query?.pages||[]).sort((a,b)=>(a.index||0)-(b.index||0));}

 /* ---------- Kitsu (5.14.0) ---------- */
 const KT='https://kitsu.io/api/edge/manga',KH={headers:{accept:'application/vnd.api+json'}};
 async function kitsu(id,name,signal){if(id){const j=await json(KT+'/'+encodeURIComponent(id),KH,signal);return j?.data?[j.data]:[];}const p=new URLSearchParams();p.append('filter[text]',name);p.append('page[limit]','5');return (await json(KT+'?'+p,KH,signal))?.data||[];}
 const ktTitles=k=>{const a=k?.attributes||{};return [...Object.values(a.titles||{}),a.canonicalTitle,...(a.abbreviatedTitles||[])].filter(Boolean);};
 /* ---------- gather ---------- */
 /* 5.13.0: reading sites put their own name, episode numbers and tags like [완결] around the title, so several cleaned
    names are tried in turn (the detected name, og:title, headings, each part of the page title). */
 const NOISE=/^(?:완결|연재|연재중|휴재|최신|최신화|무료|성인|19|19금|15|bl|gl|단편|웹툰|만화|신작|추천|인기|hot|new|up)$/i;
 const SITE=/(?:토끼|툰|코믹|마루|망가|웹툰|만화|사이트|보기|다시보기|tv)$/i;
 function cleanName(t){t=String(t||'').normalize('NFKC').replace(/\s+/g,' ').trim();
  t=t.replace(/[\[(【〔]\s*([^\])】〕]{0,12})\s*[\])】〕]/g,(m,x)=>NOISE.test(x.trim())?' ':m).trim();
  t=t.replace(/\s*(?:제\s*)?\d+(?:\.\d+)?\s*(?:화|회|話|편|장|권)(?![가-힣]).*$/,'').replace(/\s*(?:ep|episode|chapter|ch)\.?\s*\d+.*$/i,'').trim();
  t=t.replace(/^[\[(【].*?[\])】]\s*/,m=>/[가-힣a-z]{3,}/i.test(m)&&!NOISE.test(m.replace(/[\[\]()【】]/g,'').trim())?m:'').trim();
  return t.replace(/[\s\-–|:>·]+$/,'').trim();}
 function names(info,name){const out=[];const add=t=>{t=cleanName(t);if(t.length>=2&&t.length<=60&&!out.some(x=>norm(x)===norm(t)))out.push(t);};
  const season=t=>String(t||'').replace(/\s*(?:시즌|season|s)\s*\d+\s*$/i,'').replace(/\s*(?:외전|번외편?|특별편)\s*$/,'').trim();
  add(name);add(season(cleanName(name)));for(const t of [name,info?.og,...(info?.heads||[]),info?.title]){if(!t)continue;add(t);const parts=String(t).split(/\s+[|\-–>:]{1,2}\s+|\s*[|>]\s*/).map(x=>x.trim()).filter(Boolean);
   for(const x of parts)if(!(parts.length>1&&SITE.test(x.replace(/\s+/g,''))&&x.length<=8)){add(x);add(season(cleanName(x)));}}
  return out.slice(0,5);}
 const same=(titles,n)=>titles.some(t=>norm(t)===n);
 // Close enough: one name contains the other and the shorter is at least 60 % of the longer (a site name or a season tag around it).
 const near=(titles,n)=>titles.some(t=>{const k=norm(t);if(k.length<3||n.length<3)return false;const [a,b]=k.length<n.length?[k,n]:[n,k];return b.includes(a)&&a.length/b.length>=.6;});
 const exact=(m,n)=>same(aniTitles(m),n);
 const close=(m,n)=>!(m.countryOfOrigin&&m.countryOfOrigin!=='KR')&&near(aniTitles(m),n);
 const soft=e=>{if(e?.name==='AbortError')throw e;};
 async function gather(info,name,signal){const tries=names(info,name);const failed=[];let A=[],a=null,used=tries[0]||name,fuzzy=false;
  for(const t of tries.slice(0,4)){let list=[];try{list=await anilist(t,signal);}catch(e){soft(e);failed.push('AniList');break;}
   if(!A.length)A=list;const n=norm(t);a=list.find(m=>exact(m,n))||null;if(a){used=t;break;}}
  if(!a){for(const t of tries.slice(0,4)){const n=norm(t);a=A.find(m=>close(m,n))||null;if(a){used=t;fuzzy=true;break;}}}
  const best=a?.title?.native||used;
  const [wikiR,ktR]=await Promise.allSettled([wikipedia(best,signal),kitsu(null,best,signal)]);
  for(const r of [wikiR,ktR])if(r.status==='rejected')soft(r.reason);
  if(wikiR.status==='rejected')failed.push('위키백과');if(ktR.status==='rejected')failed.push('Kitsu');
  const K=wikiR.status==='fulfilled'?wikiR.value:[];
  const wn=new Set([norm(a?.title?.native||''),...tries.map(norm)].filter(Boolean));
  const w=K.find(p=>wn.has(norm(String(p.title||'').replace(/\s*\(.*?\)\s*$/,''))))||null;
  const k=(ktR.status==='fulfilled'?ktR.value:[]).find(x=>[...wn].some(n=>same(ktTitles(x),n)))||null;
  // Kitsu or Wikipedia knew the work (an abbreviation, or AniList was searched under a noisy name): search AniList once more under their Korean title.
  if(!a&&!failed.includes('AniList'))for(const t of [k?.attributes?.titles?.ko_kr,w&&String(w.title).replace(/\s*\(.*?\)\s*$/,'')]){if(!t||wn.has(norm(t))&&tries.slice(0,4).some(x=>norm(x)===norm(t)))continue;try{const list=await anilist(t,signal);a=list.find(x=>exact(x,norm(t)))||null;}catch(e){soft(e);}if(a)break;}
  const candidates=[];if(!a&&!w&&!k){const seen=new Set();for(const t of A.filter(x=>x.countryOfOrigin==='KR').map(x=>x.title?.native||aniName(x.title))){const key=norm(t);if(!t||seen.has(key))continue;seen.add(key);candidates.push(t);if(candidates.length>=6)break;}}
  return {a,k,w,failed:[...new Set(failed)],candidates,used,fuzzy};}

 function koreanSynopsis(info,w){if(w?.extract){const s=sentences(w.extract,4);if(s.length>30)return {text:clip(s,460),source:'위키백과',url:w.fullurl||''};}
  const d=String(info?.desc||'').trim();if(d.length>=40&&!/무료|사이트|바로\s*가기|최신화|업데이트|토렌트|다시보기/.test(d))return {text:clip(d,460),source:'보던 사이트의 소개',url:''};return null;}
 const english=t=>String(t||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/\((?:Source|From)[^)]*\)\s*$/i,'').replace(/\*\*.*$/s,'').replace(/\s+/g,' ').trim();

    async function profile(info,name,{signal}={}){const g=await gather(info,name,signal);const {a,k,w}=g;const ka=k?.attributes||{};
  if(!a&&!w&&!k)return {mode:'free',v:514,card:{found:false,note:g.failed.includes('AniList')?'AniList에 연결하지 못했습니다. 잠시 후 다시 시도하고, DNS 차단 앱이 graphql.anilist.co 를 막고 있지 않은지 확인하세요.':'공개 자료에서 같은 제목의 작품을 찾지 못했습니다.'},candidates:g.candidates,failed:g.failed,researched:Date.now(),chat:[]};
  const title=a?.title?.native||ka.titles?.ko_kr||w?.title?.replace(/\s*\(.*?\)\s*$/,'')||g.used||name;
  const authors=[];const seenA=new Set();
  for(const e of a?.staff?.edges||[]){const nm=e.node?.name?.native||e.node?.name?.full;const role=ROLE(e.role||'');if(!nm||seenA.has(nm)||!role)continue;seenA.add(nm);authors.push({role,name:nm,url:e.node?.siteUrl||''});}
  const ORDER={'원작':0,'글':1,'글·그림':1,'그림':2};authors.sort((x,y)=>(ORDER[x.role]??3)-(ORDER[y.role]??3));
  const krLinks=(a?.externalLinks||[]).filter(l=>l.language==='Korean'&&l.type==='STREAMING');
  const platforms=[...new Set([...krLinks.map(l=>PLATFORM[l.site]||l.site)])].slice(0,3);
  const done=a?a.status==='FINISHED':ka.status==='finished';const status=a?STATUS[a.status]||'':(ka.status==='finished'?'완결':ka.status==='current'?'연재 중':'');
  const total=a?.chapters||ka.chapterCount||0;const episodes=done&&total?`총 ${total}화`:'';
  const genres=[...new Set([...(a?.genres||[])].map(g=>GENRE[g]||g))].slice(0,5);
  let tags=(a?.tags||[]).filter(t=>!t.isMediaSpoiler&&!t.isGeneralSpoiler&&t.rank>=60&&TAG[t.name]).slice(0,4).map(t=>TAG[t.name]);
  const ratings=[];const sc=Number.isFinite(a?.averageScore)?a.averageScore:Number.isFinite(a?.meanScore)?a.meanScore:null;if(a&&sc!=null)ratings.push({source:'AniList',score:(sc/10).toFixed(1),scale:'10',url:a.siteUrl,votes:a.popularity,label:'관심 등록'});
  if(k&&Number(ka.averageRating))ratings.push({source:'Kitsu',score:(Number(ka.averageRating)/10).toFixed(1),scale:'10',url:'https://kitsu.app/manga/'+(ka.slug||k.id),votes:ka.userCount||0,label:'등록'});
  const ko=koreanSynopsis(info,w);const en=english(a?.description||ka.synopsis||'');
  const src=(a?.relations?.edges||[]).find(e=>e.relationType==='SOURCE');
  // The source novel is rarely linked on AniList; a staff credit for the original story or a Wikipedia intro that calls it a web novel shows it exists.
  const origStaff=(a?.staff?.edges||[]).filter(e=>/original/i.test(e.role||'')).map(e=>e.node?.name?.native||e.node?.name?.full).filter(Boolean);
  const wikiNovel=w?.extract&&/웹\s?소설|장편\s?소설|라이트\s?노벨/.test(sentences(w.extract,1));
  const original=src?`${aniName(src.node.title)}${src.node.format==='NOVEL'?' (소설)':''}`:wikiNovel?`웹소설 《${title}》${origStaff.length?' (작가 '+origStaff.join(', ')+')':''}`:origStaff.length?`원작 있음 (원작자 ${origStaff.join(', ')})`:'';
  const adaptations=(a?.relations?.edges||[]).filter(e=>e.relationType==='ADAPTATION'&&e.node?.type==='ANIME').map(e=>`애니메이션 ${e.node.title?.english||e.node.title?.romaji||aniName(e.node.title)}${e.node.status==='NOT_YET_RELEASED'?' (방영 예정)':''}`).slice(0,3);
  const similar=[];const seenS=new Set([norm(title)]);
  for(const r of a?.recommendations?.nodes||[]){const m=r.mediaRecommendation;if(!m)continue;const t=m.countryOfOrigin==='KR'?aniName(m.title):(m.title?.english||aniName(m.title));if(!t||seenS.has(norm(t)))continue;seenS.add(norm(t));similar.push({title:t,reason:'AniList 독자들이 함께 추천',url:m.siteUrl});if(similar.length>=4)break;}
  const sources=[];if(a)sources.push({title:'AniList',url:a.siteUrl});if(k)sources.push({title:'Kitsu',url:'https://kitsu.app/manga/'+(ka.slug||k.id)});if(w?.fullurl)sources.push({title:'위키백과',url:w.fullurl});
  const alt=[...new Set([a?.title?.english,ka.titles?.en,a?.title?.romaji].filter(t=>t&&norm(t)!==norm(title)))].slice(0,2);
  const year=a?.startDate?.year||String(ka.startDate||'').slice(0,4)||'';
  const card={found:true,title,alt_titles:alt,authors,platform:platforms.join(' · '),status,schedule:'',episodes,start_year:year?String(year):'',genres,age_rating:'',ratings,
   synopsis:ko?.text||'',synopsis_source:ko?.source||'',synopsis_en:ko?'':clip(sentences(en,4),520),original_source:src?'AniList':wikiNovel?'위키백과':origStaff.length?'AniList 원작자 표기':'',hooks:tags.length?[tags.join(' · ')]:[],original,adaptations,similar,official_url:krLinks[0]?.url||'',note:[g.fuzzy?`페이지 제목과 조금 달라 ‘${title}’(으)로 찾았습니다. 다른 작품이면 위 칸에서 이름을 고쳐 주세요.`:'',g.failed.length?g.failed.join(', ')+'에 연결하지 못해 그 자료는 빠졌습니다.':''].filter(Boolean).join(' '),popularity:a?.popularity||0,sources};
  const cover=a?.coverImage?.large||ka.posterImage?.medium||'';
  const anilistLite={id:a?.id||0,url:a?.siteUrl||'',cover,color:a?.coverImage?.color||'',score:a?.averageScore,popularity:a?.popularity||0,titles:a?aniTitles(a).slice(0,6):ktTitles(k).slice(0,6)};
  return {mode:'free',v:514,card,anilist:anilistLite,links:krLinks.map(l=>({site:PLATFORM[l.site]||l.site,url:l.url})),researched:Date.now(),chat:[]};}

 /* ---------- answers from the gathered facts ---------- */
 const list=xs=>xs.map(x=>'- '+x).join('\n');
 function answer(entry,question,{episode,spoilers}={}){const c=entry.card||{},q=String(question||'');const cites=[];const cite=(url,title)=>{if(url&&!cites.some(x=>x.url===url))cites.push({url,title});};
  const parts=[];const has=re=>re.test(q);
  if(has(/다른\s*작품|전작|차기작/)){const au=c.authors||[];if(au.length){parts.push('작가는 다음과 같습니다. 각 작가의 다른 작품 목록은 링크에서 볼 수 있습니다.\n'+list(au.map(x=>`${x.name}${x.role?' ('+x.role+')':''}`)));au.forEach(x=>cite(x.url,x.name));}else parts.push('작가의 다른 작품은 공개 자료에서 확인하지 못했습니다.');}
  else if(has(/작가|누가\s*(?:그|쓰|썼|만들)|그린\s*사람|그렸|그림\s*작가|작화가|글\s*작가|글쓴|원작자/)&&!has(/그림체|작화\s*(?:어때|좋|퀄)/)){parts.push(c.authors?.length?'**'+c.authors.map(a=>`${a.role} ${a.name}`).join(', ')+'**':'작가 정보를 확인하지 못했습니다.');}
  if(has(/완결|연재|몇\s*화|회차|요일|언제|휴재|끝났|업데이트/)){const s=[c.status&&`상태: **${c.status}**`,c.episodes&&`회차: ${c.episodes}`,c.platform&&`연재처: ${c.platform}`].filter(Boolean);parts.push(s.length?list(s):'연재 상태를 확인하지 못했습니다.');if(has(/요일|언제/))parts.push('연재 요일은 공개 자료에 없어 확인하지 못했습니다. 공식 페이지에서 볼 수 있습니다.');if(c.official_url)cite(c.official_url,'공식');}
  if(has(/원작|소설|웹소설/)){parts.push(c.original?`원작: **${c.original}**${c.original_source?` (${c.original_source} 기준)`:''}`:'공개 자료에 원작 정보가 없습니다. 원작 없이 웹툰으로 시작한 작품일 수 있지만 확인하지는 못했습니다.');}
  if(has(/애니|드라마|영화|영상화|실사|게임/)){parts.push(c.adaptations?.length?list(c.adaptations):'공개 자료(AniList)에 등록된 애니메이션은 없습니다. 드라마나 영화는 이 자료로 확인할 수 없습니다.');}
  if(has(/비슷|추천|같은\s*작품|볼\s*만한/)){parts.push(c.similar?.length?list(c.similar.map(s=>`**${s.title}**: ${s.reason}`)):'추천할 만한 작품을 공개 자료에서 찾지 못했습니다.');}
  if(has(/평점|점수|별점|평가|몇\s*점|리뷰|순위|랭킹|인기|재밌|재미|볼\s*만해|볼만|명작|띵작|갓작|수작|망작|호불호|반응/)){
   if(c.ratings?.length){parts.push(list(c.ratings.map(r=>`${r.source}: **${r.score}/${r.scale}**${r.votes?` (${r.label||'평가'} ${Number(r.votes).toLocaleString('ko-KR')}명)`:''}`)));
    const vs=c.ratings.map(r=>Number(r.score)).filter(Number.isFinite),v=vs.reduce((x,y)=>x+y,0)/vs.length;
    if(vs.length)parts.push(`해석${vs.length>1?` (${vs.length}곳 평균 ${v.toFixed(1)})`:''}: ${v>=8?'높은 편에 드는 점수입니다':v>=7?'무난하게 좋은 평가입니다':v>=6?'호불호가 갈리는 편입니다':'낮은 편입니다'}. 해외 독자 사이트 기준이며, 국내 플랫폼 별점은 공개 자료로 가져올 수 없어 포함하지 않았습니다.`);c.ratings.forEach(r=>cite(r.url,r.source));}
   else parts.push(`AniList와 Kitsu 어디에도 아직 평점이 집계되지 않았습니다. 새로 시작했거나 평가한 사람이 적은 작품은 점수가 표시되지 않습니다${c.popularity?` (AniList 관심 등록 ${Number(c.popularity).toLocaleString('ko-KR')}명)`:''}.`);}
  if(has(/장르|분위기|어떤\s*작품|키워드/)){parts.push([c.genres?.length&&'장르: '+c.genres.join(', '),c.hooks?.[0]&&'키워드: '+c.hooks[0]].filter(Boolean).join('\n')||'장르 정보를 확인하지 못했습니다.');}
  if(has(/어디서|공식|보는\s*곳|플랫폼|정식/)){const ls=entry.links||[];parts.push(ls.length?'정식 연재처:\n'+list(ls.map(l=>l.site)):c.platform?'연재처: '+c.platform:'정식 연재처를 확인하지 못했습니다.');ls.forEach(l=>cite(l.url,l.site));}
  if(has(/줄거리|내용|요약|스토리|무슨/)){if(c.synopsis){parts.push(c.synopsis+(c.synopsis_source?`\n(${c.synopsis_source} 기준)`:''));}else if(c.synopsis_en)parts.push('한국어 소개는 찾지 못했고, 영문 소개는 다음과 같습니다.\n'+c.synopsis_en);else parts.push('줄거리를 공개 자료에서 찾지 못했습니다.');
   if(episode&&!spoilers&&has(/까지|지금|현재/))parts.push(`${episode}까지의 전개는 공개 자료에 회차별로 정리되어 있지 않아 기본 모드에서는 요약하지 못합니다.`);}
  if(has(/등장인물|캐릭터|주인공|누구야|관계/)&&!parts.length)parts.push('등장인물과 관계는 공개 자료에 정리되어 있지 않아 기본 모드에서는 답하지 못합니다.');
  if(!parts.length){const facts=[c.status&&`상태: ${c.status}${c.episodes?' · '+c.episodes:''}`,c.ratings?.[0]&&`평점: ${c.ratings[0].source} ${c.ratings[0].score}/${c.ratings[0].scale}`,c.genres?.length&&`장르: ${c.genres.join(', ')}`,c.authors?.length&&`작가: ${c.authors.map(a=>a.name).join(', ')}`,c.original&&`원작: ${c.original}`,c.platform&&`연재처: ${c.platform}`].filter(Boolean);
   parts.push('이 질문은 공개 자료로 바로 답할 수 없어서, 확인된 기본 정보를 정리했습니다.\n'+list(facts.length?facts:['확인된 정보가 없습니다']));parts.push('작가, 연재·완결, 원작, 애니메이션, 평점, 장르, 정식 연재처, 비슷한 작품, 줄거리를 물어보면 바로 답합니다. 등장인물이나 회차 내용 같은 자유로운 질문은 AI를 연결하면 답할 수 있습니다.');}
  for(const s of c.sources||[])if(cites.length<4)cite(s.url,s.title);
  return {q,a:parts.join('\n\n'),cites,at:Date.now(),local:true};}

 /* ---------- 요즘 뜨는 신작 (5.14.0) ---------- */
 const FQ=`query($since:FuzzyDateInt){Page(perPage:18){media(type:MANGA,countryOfOrigin:KR,isAdult:false,startDate_greater:$since,sort:[TRENDING_DESC,POPULARITY_DESC]){id siteUrl title{native english} coverImage{large color} averageScore meanScore popularity startDate{year month} genres status}}}`;
 async function fresh(signal){const key='clarity514.fresh';try{const c=JSON.parse(localStorage.getItem(key)||'null');if(c&&Date.now()-c.at<6*3600e3&&Array.isArray(c.list))return c.list;}catch{}
  const d=new Date();d.setFullYear(d.getFullYear()-1);const since=Number(d.toISOString().slice(0,10).replace(/-/g,''));
  const j=await json('https://graphql.anilist.co',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({query:FQ,variables:{since}})},signal);
  const list=(j?.data?.Page?.media||[]).filter(m=>m.title?.native).map(m=>({title:m.title.native,url:m.siteUrl,cover:m.coverImage?.large||'',color:m.coverImage?.color||'',score:Number.isFinite(m.averageScore)?m.averageScore:m.meanScore,popularity:m.popularity,start:m.startDate?.year?`${m.startDate.year}.${m.startDate.month||''}`:'',genre:(m.genres||[]).slice(0,2).map(g=>GENRE[g]||g).join(' · '),status:STATUS[m.status]||''}));
  try{localStorage.setItem(key,JSON.stringify({at:Date.now(),list}));}catch{}return list;}

 const QUICK=[['작가','작가가 누구야?'],['연재·완결','연재 중이야, 완결됐어?'],['원작','원작이 있어?'],['애니메이션','애니나 영상화된 적 있어?'],['평점','평점은 어때?'],['비슷한 작품','비슷한 작품 추천해 줘'],['정식 연재처','어디서 정식으로 볼 수 있어?'],['작가의 다른 작품','작가의 다른 작품 알려 줘']];
 return {profile,answer,fresh,QUICK,norm};
})();
