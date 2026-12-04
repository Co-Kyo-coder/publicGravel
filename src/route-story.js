// The comic and route artwork use their native grids. Portraits and lettering
// share the paper's camera and are drawn directly at screen resolution.
const GVStory=(()=>{
 'use strict';
 const stage=document.getElementById('route-story');
 const screen=document.getElementById('route-screen');
 const skip=document.getElementById('route-skip');
 const subtitle=document.getElementById('route-line');
 const openingLines=[
  {start:6.7,end:9.3,text:'你是否已经厌倦了死亡？'},
  {start:9.3,end:12,text:'你是否想打破这种现状？'},
  {start:13.1,end:19,text:'我是不屈之神。来寻找我吧，我将会赐予你力量。'}
 ];
 const ink=screen.getContext('2d');
 const paper={x:76,y:346,w:100,h:41};
 const background='#17151e';
 const panels=[
  [4,7,58,100,0],[66,20,58,100,.85],[128,3,58,100,1.7],[190,15,58,100,2.55],
  [3,126,246,40,3.65],[3,172,246,164,6.05],[4,342,244,50,12.35]
 ];
 const stops=[
  {name:'监狱',portrait:'jesselton',x:73,y:154},
  {name:'冰原',portrait:'hunter',x:181,y:115},
  {name:'伦蒂尼姆',portrait:'ducare',x:317,y:173}
 ];
 const roads=[
  [[23,188],[34,180],[40,165],[56,168],[73,154]],
  [[73,154],[92,153],[108,139],[122,141],[138,126],[154,130],[168,118],[181,115]],
  [[181,115],[199,125],[215,123],[230,139],[246,138],[261,155],[280,152],[300,170],[317,173]]
 ];
 const lengths=roads.map(road=>road.slice(1).map(([x,y],i)=>Math.hypot(x-road[i][0],y-road[i][1])));
 const totals=lengths.map(parts=>parts.reduce((a,b)=>a+b,0));
 function pointAlong(index,distance){
  const road=roads[index],parts=lengths[index];
  for(let i=0;i<parts.length;i++){
   if(distance<=parts[i]||i===parts.length-1){
    const fraction=Math.min(1,distance/parts[i]);
    return [road[i][0]+(road[i+1][0]-road[i][0])*fraction,
     road[i][1]+(road[i+1][1]-road[i][1])*fraction];
   }
   distance-=parts[i];
  }
 }
 const dots=roads.map((_,index)=>{
  const result=[];
  for(let d=1;d<totals[index];d+=6){
   const [x,y]=pointAlong(index,d);
   result.push({d,x:Math.round(x),y:Math.round(y)});
  }
  return result;
 });
 const limit=t=>Math.max(0,Math.min(1,t));
 function ease(t){t=limit(t);return t*t*(3-2*t);}
 const mix=(a,b,t)=>a+(b-a)*t;

 function canvas(width,height){
  const el=document.createElement('canvas');el.width=width;el.height=height;return el;
 }
 // Nearest-neighbour expansion keeps each texel flat. During a fractional zoom,
 // the final sampling pass only covers its outer edge, instead of dropping whole
 // native rows/columns from a low-resolution animated viewport.
 function sheet(width,height){
  return {native:canvas(width,height),expanded:canvas(width*4,height*4),key:''};
 }
 const page=sheet(252,396),map=sheet(384,216);
 function refresh(sheet){
  const copy=sheet.expanded.getContext('2d');copy.imageSmoothingEnabled=false;
  copy.drawImage(sheet.native,0,0,sheet.expanded.width,sheet.expanded.height);
 }
 function project(layer,x,y,s){
  const source=s<1?layer.native:layer.expanded;
  ink.imageSmoothingEnabled=!(Number.isInteger(s)&&Number.isInteger(x)&&Number.isInteger(y));
  ink.imageSmoothingQuality=s<1?'medium':'low';
  ink.drawImage(source,x,y,layer.native.width*s,layer.native.height*s);
 }
 const assets={};
 const names=['comic','map','gravel','jesselton','hunter','ducare'];
 let pending=names.length,failed=false,scene=null;
 for(const name of names){
  const image=GVAssets.createImage();
  image.onload=()=>{pending--;};
  image.onerror=()=>{failed=true;pending--;};
  assets[name]=image;image.src='assets/story/'+name+'.png';
 }
 function paintPage(chapter,time){
  const fades=panels.map((panel,i)=>chapter?(i===6?24:0):
   Math.round(24*ease((time-panel[4])/(i<4?.27:.65))));
  const key=fades.join(',');
  if(key===page.key)return;
  const g=page.native.getContext('2d');g.fillStyle=background;g.fillRect(0,0,252,396);
  for(let i=0;i<panels.length;i++){
   if(!fades[i])continue;
   const [x,y,w,h]=panels[i];g.globalAlpha=fades[i]/24;
   g.drawImage(assets.comic,x,y,w,h,x,y,w,h);
  }
  g.globalAlpha=1;refresh(page);page.key=key;
 }
 function paintMap(chapter,distance){
  const segment=Math.min(chapter,2),finished=chapter===3;
  // Dots start at distance 1 and repeat every 6 map pixels. Only rebuild the
  // printed sheet when another dot changes colour or the chapter changes.
  const key=chapter+','+Math.floor((distance-1)/6);
  if(map.key===key)return;
  const g=map.native.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.drawImage(assets.map,0,0,map.native.width,map.native.height);
  for(let i=0;i<dots.length;i++){
   for(const dot of dots[i]){
    g.fillStyle=finished||i<segment||(i===segment&&dot.d<=distance)?'#b65048':'#696180';
    g.fillRect(dot.x,dot.y,3,2);
   }
  }
  for(const stop of stops){
   const {x,y}=stop;
   g.fillStyle='#563e3a';g.fillRect(x-2,y-2,4,4);
  }
  refresh(map);map.key=key;
 }
 function drawMapLabels(chapter){
  ink.save();
  ink.textAlign='center';ink.font='12px "Fusion Pixel", sans-serif';
  ink.lineJoin='bevel';ink.lineWidth=2;ink.strokeStyle='#fff6df';ink.fillStyle='#493e52';
  function label(text,x,y){
   ink.strokeText(text,x,y);ink.fillText(text,x,y);
  }
  for(const stop of stops)label(stop.name,stop.x+10,stop.y+22);
  const caption=chapter===3?'伦蒂尼姆已通过 · 行程结束':chapter?stops[chapter-1].name+'已通过 · 前往'+stops[chapter].name:'前往监狱';
  label(caption,192,205);
  ink.restore();
 }
 const stickerSize=34,tiltRadians=3*Math.PI/180,rockPeriod=0.30;
 function drawPortrait(name,cx,cy,phase){
  ink.save();
  ink.translate(cx,cy);
  ink.rotate(phase%1<0.5 ? tiltRadians : -tiltRadians);
  ink.drawImage(assets[name],-stickerSize/2,-stickerSize/2,stickerSize,stickerSize);
  ink.restore();
 }
 const crossStrokes=[
  [[-13,-12],[-7,-8],[-2,-3],[3,1],[8,7],[13,11]],
  [[12,-14],[8,-9],[2,-4],[-2,1],[-6,6],[-13,13]]
 ];
 function drawCross(cx,cy,time){
  ink.save();ink.translate(cx,cy);ink.lineCap='round';ink.lineJoin='round';
  for(const [i,points] of crossStrokes.entries()){
   const end=limit((time-i*.38)/.33)*(points.length-1);
   if(end<=0)continue;
   ink.beginPath();ink.moveTo(...points[0]);
   for(let j=1;j<=Math.ceil(end);j++){
    const [x,y]=points[j-1],next=points[j],part=Math.min(1,end-j+1);
    ink.lineTo(mix(x,next[0],part),mix(y,next[1],part));
   }
   ink.strokeStyle='#692b39';ink.lineWidth=4.4;ink.stroke();
   ink.strokeStyle='#ed5146';ink.lineWidth=2.8;ink.stroke();
  }
  ink.restore();
 }
 function drawPortraits(chapter,time,segment,distance){
  const phase=time/rockPeriod;
  ink.imageSmoothingEnabled=true;
  ink.imageSmoothingQuality='high';
  for(const [i,stop] of stops.entries()){
   const {x,y}=stop;
   drawPortrait(stop.portrait,x+11,y-20,phase+i*0.28);
   if(i<chapter)drawCross(x+11,y-20,i===chapter-1?time-2.25:1);
  }
  const [hx,hy]=pointAlong(segment,distance);
  drawPortrait('gravel',Math.max(19,hx-18),hy-11,phase+0.16);
 }
 function pageCamera(chapter,time,w,h){
  if(chapter)return {x:126,y:367+(1-ease(time/.55))*6,scale:Math.min(w/252,h/76)};
  const eyes=ease((time-3.32)/.85);
  const scale=mix(Math.min(w/268,h/140),Math.min(w/260,h/104),eyes);
  let y=mix(62,146,eyes);
  // Keep the eye panel's reading scale while centring each subsequent row.
  y=mix(y,254,ease((time-5.62)/1.05));
  y=mix(y,367,ease((time-12)/1.05));
  return {x:126,y,scale};
 }
 function render(){
  const {chapter,time}=scene,rect=stage.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  const W=Math.max(1,Math.round(rect.width*dpr)),H=Math.max(1,Math.round(rect.height*dpr));
  if(screen.width!==W||screen.height!==H){screen.width=W;screen.height=H;}
  ink.fillStyle=background;ink.fillRect(0,0,W,H);
  const {x,y,scale}=pageCamera(chapter,time,W,H);
  const zoom=ease((time-(chapter?1:19))/(chapter?1.25:2.25));
  const paperX=paper.x+paper.w/2,paperY=paper.y+paper.h/2;
  // Interpolate the paper centre in screen space so it remains visible throughout
  // the push. The page is projected uniformly, including the two hands.
  const cx=mix(W/2+(paperX-x)*scale,W/2,zoom);
  const cy=mix(H/2+(paperY-y)*scale,H/2,zoom);
  const paperScale=mix(scale,Math.max(W/paper.w,H/paper.h),zoom);
  if(zoom<1){
   paintPage(chapter,time);
   project(page,cx-paperX*paperScale,cy-paperY*paperScale,paperScale);
  }
  if(chapter||time>=panels[6][4]){
   const travel=ease((time-(chapter?3.05:21.5))/(chapter?2:2.4));
   const segment=Math.min(chapter,2);
   const distance=totals[segment]*(chapter===3?1:travel);
   paintMap(chapter,distance);
   const mapScale=mix(scale*paper.h/map.native.height,Math.min(W/map.native.width,H/map.native.height),zoom);
   const pw=paper.w*paperScale,ph=paper.h*paperScale;
   ink.save();
   ink.globalAlpha=chapter?1:ease((time-panels[6][4])/.65);
   // Extend the paper colour at the sides; landmarks and stickers share a
   // single uniform camera scale on every aspect ratio.
   ink.drawImage(assets.map,0,0,1,1,cx-pw/2,cy-ph/2,pw,ph);
   const left=cx-map.native.width*mapScale/2,top=cy-map.native.height*mapScale/2;
   project(map,left,top,mapScale);
   ink.translate(left,top);ink.scale(mapScale,mapScale);
   drawMapLabels(chapter);
   drawPortraits(chapter,time,segment,distance);
   ink.restore();
  }
  const line=chapter?'':openingLines.find(cue=>time>=cue.start&&time<cue.end)?.text||'';
  if(subtitle.textContent!==line)subtitle.textContent=line;
  skip.textContent=zoom===1?'继续':chapter?'跳过地图':'跳过漫画';
 }
 function finish(){
  if(!scene)return;
  const done=scene.done;scene=null;stage.hidden=true;subtitle.textContent='';done();
 }
 function play(chapter,done){
  scene={chapter,done,time:0};stage.hidden=false;skip.textContent=chapter?'跳过地图':'跳过漫画';
  screen.setAttribute('aria-label',chapter?['','监狱已通过，前往冰原','冰原已通过，前往伦蒂尼姆','三位首领均已击败'][chapter]:'四次死亡、疲惫的砾、与红色载具上的同伴相遇，随后展开三地路线图');
  skip.focus({preventScroll:true});advance(0);
 }
 function advance(dt){
  if(!scene||pending)return;
  if(failed){finish();return;}
  scene.time+=dt;render();
  if(scene.time>=(scene.chapter===3?4.6:scene.chapter?6.3:25.35))finish();
 }
 skip.addEventListener('click',finish);
 stage.addEventListener('keydown',e=>{
  if(e.code==='Tab'){e.preventDefault();skip.focus();return;}
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){
   e.preventDefault();e.stopPropagation();if(!e.repeat)finish();
  }
 });
 return {play,advance};
})();
