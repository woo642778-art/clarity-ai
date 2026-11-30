const {chromium}=require('playwright');const fs=require('fs');
const WM=fs.readFileSync(require('path').join(__dirname,'watermark-530.js'),'utf8');
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.setContent('<body></body>');await p.addScriptTag({content:WM});
const r=await p.evaluate(async()=>{
 const W=720,H=1100;let s=11;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 const art=(seed)=>{s=seed;const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,`hsl(${rnd()*360},40%,70%)`);gr.addColorStop(1,`hsl(${rnd()*360},40%,40%)`);g.fillStyle=gr;g.fillRect(0,0,W,H);
  for(let i=0;i<40;i++){g.fillStyle=`hsl(${rnd()*360},${30+rnd()*50}%,${25+rnd()*55}%)`;g.beginPath();g.ellipse(rnd()*W,rnd()*H,20+rnd()*140,20+rnd()*140,rnd()*3,0,7);g.fill();g.strokeStyle='#161616';g.lineWidth=1.5+rnd()*2;g.stroke();}
  for(let i=0;i<60;i++){g.strokeStyle='rgba(20,20,20,.9)';g.lineWidth=1+rnd()*2;g.beginPath();const x=rnd()*W,y=rnd()*H;g.moveTo(x,y);g.bezierCurveTo(x+rnd()*200-100,y+rnd()*200-100,x+rnd()*200-100,y+rnd()*200-100,x+rnd()*300-150,y+rnd()*300-150);g.stroke();}
  return c;};
 const stamp=(c,x,y)=>{const g=c.getContext('2d');g.save();g.globalAlpha=.5;g.font='bold 17px sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#ffffff';g.fillStyle='#8a8a8a';
  g.beginPath();g.arc(x,y-48,20,0,7);g.fillStyle='#b0b0b0';g.fill();g.stroke();g.fillStyle='#8a8a8a';
  for(const [t,dy] of [['가장 빠른 웹툰제공사이트',0],['웹툰왕국뉴토끼469',22],['NEWTOKI469.COM',44]]){g.strokeText(t,x,y+dy);g.fillText(t,x,y+dy);}g.restore();};
 const pages=[],clean=[],pos=[[360,900],[220,300],[500,640],null,[330,520],null];
 for(let i=0;i<6;i++){const c=art(101+i*7);if(i===5){c.getContext('2d').drawImage(clean[3],100,100,400,300,300,600,400,300);}clean.push(c);const d=document.createElement('canvas');d.width=W;d.height=H;d.getContext('2d').drawImage(c,0,0);if(pos[i])stamp(d,...pos[i]);pages.push(d);}
 // page 5 repeats artwork of page 3 incl. surroundings (should not be treated as overlay)
 const data=c=>c.getContext('2d').getImageData(0,0,W,H).data;
 const psnr=(a,b,x,y,w,h)=>{let se=0,n=0;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){const k=(j*W+i)*4;for(let c=0;c<3;c++){const e=a[k+c]-b[k+c];se+=e*e;n++;}}return +(10*Math.log10(255*255/Math.max(1e-9,se/n))).toFixed(2);};
 const out=[];const learned=[];
 for(let i=0;i<6;i++){const before=data(pages[i]);const t0=performance.now();const n=ClarityWatermark53.process(pages[i],{onLearn:t=>learned.push(i)});const ms=Math.round(performance.now()-t0);const after=data(pages[i]);const ref=data(clean[i]);
  let changed=0;for(let k=0;k<after.length;k+=4)if(after[k]!==before[k]||after[k+1]!==before[k+1])changed++;
  const row={page:i+1,hasWM:!!pos[i],removed:n,ms,changedPx:changed};
  if(pos[i]){const [x,y]=pos[i];const bx=x-130,by=y-75,bw=260,bh=130;row.psnrBefore=psnr(before,ref,bx,by,bw,bh);row.psnrAfter=psnr(after,ref,bx,by,bw,bh);}
  out.push(row);}
 // re-run page 1 and 2 (seen before the template existed) to show second-pass removal
 const sheet=document.createElement('canvas');sheet.width=3*280;sheet.height=2*150;const sg=sheet.getContext('2d');
 return {rows:out,learnedAt:learned,state:{learned:ClarityWatermark53.state.learned,removed:ClarityWatermark53.state.removed,last:ClarityWatermark53.state.last}};});
console.log(JSON.stringify(r,null,1));await b.close();})();
