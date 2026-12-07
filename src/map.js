(function(root){
const size=40,cols=24,rows=15;
// Rules and art coordinates are documented in docs/prison-layout.md.
const rules=Object.freeze({corridorTop:6,corridorBottom:8,minRoomWidth:4,maxRoomWidth:5,minDepth:2,maxDepth:5});
function materialHash(seed,x,y){
 let hash=(Math.imul(x+17,374761393)^Math.imul(y+31,668265263)^seed)>>>0;
 hash=Math.imul(hash^(hash>>>13),1274126177)>>>0;
 return (hash^(hash>>>16))>>>0;
}
function wangMasks(seed){
 const masks=new Uint8Array(cols*rows);
 // Each grid vertex supplies two independent labels: the edges going south and east.
 // Tile bits are west, east, north, south, in the same order as the atlas columns.
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const corner=materialHash(seed,x,y);
  const east=materialHash(seed,x+1,y)&1;
  const south=(materialHash(seed,x,y+1)>>>1)&1;
  masks[y*cols+x]=(corner&1)|(east<<1)|((corner&2)<<1)|(south<<3);
 }
 return masks;
}
function prisonArena(theme='prison'){
 const floor=(x,y)=>x>=6&&x<=17&&y>=2&&y<=13;
 const points=[];
 for(let y=2;y<=13;y++)for(let x=6;x<=17;x++)points.push({x:(x+.5)*size,y:(y+.5)*size});
 return {theme,floor,visibleFloor:floor,walkable:floor,points,entry:{x:480,wallY:560,landY:460},exit:{x:500,y:100,wallY:40},
  props:[],decals:[],breakables:[],hidden:{open:false,revealed:false},materialSeed:93263};
}
function finalArena(){
 const bounds={left:5*size,right:19*size,top:3*size,bottom:12*size};
 const center={x:(bounds.left+bounds.right)/2,y:(bounds.top+bounds.bottom)/2};
 const floor=(col,row)=>col*size>=bounds.left&&col*size<bounds.right&&row*size>=bounds.top&&row*size<bounds.bottom;
 const points=[];
 for(let y=bounds.top+size/2;y<bounds.bottom;y+=size){
  for(let x=bounds.left+size/2;x<bounds.right;x+=size)points.push({x,y});
 }
 return {finalArena:true,theme:'londinium',bounds,center,
  spawn:{...center},bossSpawn:{x:center.x-4.5*size,y:center.y},
  floor,visibleFloor:floor,walkable:floor,points,props:[],decals:[],breakables:[],
  hidden:{open:false,revealed:false},materialSeed:93263};
}
function merchantRoom(theme,materialSeed,unattended=false){
 const floor=(x,y)=>x>=6&&x<=17&&y>=4&&y<=10&&
  ((y!==4&&y!==10)||(x>6&&x<17));
 const exit={x:620,y:181,wallY:120};
 const merchant={kind:unattended?'sign':'merchant',x:480,y:252};
 const goods=[[413,306],[480,319],[547,300]].map(([x,y],index)=>({kind:'goods',index,x,y}));
 const services=unattended?[]:[{kind:'refresh',x:593,y:266},{kind:'heal',x:357,y:292}];
 const stations=[...goods,merchant,...services,{kind:'exit',...exit}];
 const props=[{kind:'crate',x:308,y:217,w:1,h:1},{kind:'barrel',x:338,y:198,w:1,h:1}];
 if(theme==='snowfield')props.push({kind:'field-tent',x:366,y:162,w:2,h:2});
 else if(theme==='prison')props.push({kind:'lamp',x:400,y:3*size,w:1,h:1,wallMounted:true});
 else props.push({kind:'lamp',x:395,y:198,w:1,h:1});
 const blockers={},bases=[];
 for(const prop of props){
  if(prop.wallMounted)continue;
  prop.solid=true;
  if(prop.kind==='field-tent'||prop.kind==='lamp')prop.baseInsets=[4,14,4,2];
  bases.push(propBase(prop));
 }
 for(const station of [merchant,...services]){
  bases.push({left:station.x-12,right:station.x+12,top:station.y-5,bottom:station.y+3});
 }
 for(const base of bases){
  for(let row=Math.floor(base.top/size);row<=Math.floor(base.bottom/size);row++)
   for(let col=Math.floor(base.left/size);col<=Math.floor(base.right/size);col++)
    blockers[row*cols+col]=base;
 }
 return {shop:true,unattended,theme,materialSeed,floor,visibleFloor:floor,walkable:floor,
  spawn:{x:480,y:380},exit,merchant,stations,props,blockers,decals:[],breakables:[],
  hidden:{open:false,revealed:false},icy:()=>false,icyAt:()=>false};
}
function royalAvenue(){
 // The processional road widens into a forecourt and narrows at the castle steps.
 const leftEdge=[8,7,6,5,5,6,7,8,8];
 const floor=(x,y)=>y>=5&&y<=13&&x>=leftEdge[y-5]&&x<cols-leftEdge[y-5];
 const lamps=[];
 for(const row of [6,9,12]){
  const inset=(leftEdge[row-5]+.5)*size,y=(row+.5)*size;
  lamps.push({x:inset,y},{x:cols*size-inset,y});
 }
 const points=[];
 for(let y=5;y<=13;y++)for(let x=leftEdge[y-5];x<cols-leftEdge[y-5];x++)
  points.push({x:(x+.5)*size,y:(y+.5)*size});
 return {theme:'londinium',royalAvenue:true,floor,visibleFloor:floor,walkable:floor,points,lamps,
  entry:{x:480,wallY:560,landY:480},exit:{x:480,y:224,wallY:160},props:[],decals:[],
  breakables:[],hidden:{open:false,revealed:false},materialSeed:93263};
}
function shapeTownBlock(cells,random){
 // Offset the ends and stagger the two facades independently in short sections.
 const left=5+Math.floor(random()*2),right=17+Math.floor(random()*2);
 for(let x=4;x<=19;x++)for(let y=6;y<=8;y++)cells[y][x]=true;
 let north=5+Math.floor(random()*2),south=8+Math.floor(random()*2);
 let nextNorth=left+2+Math.floor(random()*3),nextSouth=left+2+Math.floor(random()*3);
 for(let x=left;x<=right;x++){
  if(x===nextNorth){north=north===5?6:5;nextNorth+=2+Math.floor(random()*3);}
  if(x===nextSouth){south=south===8?9:8;nextSouth+=2+Math.floor(random()*3);}
  for(let y=north;y<=south;y++)cells[y][x]=false;
 }
 const row=[1,7,13][Math.floor(random()*3)];
 const center=8+Math.floor(random()*8);
 const gate=row===1?2:row===13?12:6;
 if(row===7){
  // Recess the doorway into the north facade with a public approach from row 4.
  cells[5][center]=true;
 }else{
  // Reserve walls on either side so a street-side room has just one entrance.
  for(let y=Math.min(gate,row);y<=Math.max(gate,row);y++){
   for(let x=center-2;x<=center+2;x++)cells[y][x]=false;
  }
 }
 return {left:center-2,right:center+2,top:row,bottom:row,kind:row===1?'cell':'storage',gate};
}
function generate(random=Math.random,theme='prison'){
 const snowfield=theme==='snowfield',town=theme==='londinium';
 const cells=Array.from({length:rows},()=>Array(cols).fill(false));
 const rooms=[],props=[],occupied=new Set();
 const carve=(left,right,top,bottom)=>{for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)cells[y][x]=true;};
 if(town){
  carve(1,22,3,5);
  carve(1,22,9,11);
  carve(1,5,6,8);
  carve(18,22,6,8);
 }else carve(1,22,rules.corridorTop,rules.corridorBottom);
 // Four aligned wings, separated by a one-cell partition above/below the spine.
 for(let i=0;i<4;i++){
  const left=1+i*6,right=Math.min(22,left+3+Math.floor(random()*2));
  const top=2+Math.floor(random()*2),bottom=11+Math.floor(random()*3);
  rooms.push({left,right,top,bottom:5,kind:'cell'},{left,right,top:9,bottom,kind:'storage'});

 }
 const hiddenIndex=Math.floor(random()*rooms.length),hiddenRoom=rooms[hiddenIndex];
 const reductionIndex=(hiddenIndex+1+Math.floor(random()*7))%8;
 const reduction=random()<.5?'removed':'half';
 const reduced=rooms[reductionIndex];
 if(reduction==='half'){if(reduced.kind==='cell')reduced.top=4;else reduced.bottom=10;}
 const publicRooms=rooms.filter((r,i)=>i!==hiddenIndex&&(i!==reductionIndex||reduction!=='removed'));
 if(snowfield){
  // The wings are only camp placement zones here. Carve one broad basin.
  let north=3,south=12;
  const bend=()=>Math.floor(random()*3)-1;
  for(let x=1;x<=22;x++){
   if(x%3===1){north=Math.max(2,Math.min(4,north+bend()));south=Math.max(11,Math.min(13,south+bend()));}
   const taper=Math.max(0,3-Math.min(x-1,22-x));
   for(let y=north+taper;y<=south-taper;y++){
    if(x>=hiddenRoom.left&&x<=hiddenRoom.right&&(hiddenRoom.kind==='cell'?y<=5:y>=9))continue;
    cells[y][x]=true;
   }
  }
 }else for(const r of publicRooms)carve(r.left,r.right,r.top,r.bottom);
 const vault=town?shapeTownBlock(cells,random):hiddenRoom;
 const hidden={revealed:false,open:false,cells:new Set(),room:vault};
 const hx=Math.floor((vault.left+vault.right)/2);
 const gateY=town?vault.gate:(vault.kind==='cell'?5:9);
 const hy1=town?vault.top:(vault.kind==='cell'?2:11);
 const hy2=town?vault.bottom:(vault.kind==='cell'?3:Math.max(vault.bottom,12));
 const gateCells=new Set([`${hx},${gateY}`,`${hx},${gateY+(vault.kind==='cell'?-1:1)}`]);
 for(let y=hy1;y<=hy2;y++)for(let x=vault.left+1;x<=vault.right-1;x++)hidden.cells.add(`${x},${y}`);
 hidden.gateCells=gateCells;
 const breakables=[{cx:hx,cy:gateY,x:hx*size+20,y:gateY*size+20,hp:2,max:2}];
 const floor=(x,y)=>!!cells[y]?.[x]||(hidden.open&&(hidden.cells.has(`${x},${y}`)||gateCells.has(`${x},${y}`)));
 const visibleFloor=(x,y)=>floor(x,y)&&(!hidden.cells.has(`${x},${y}`)||hidden.revealed);
 const exits=[];
 for(let x=3;x<=21;x++)for(let y=snowfield||town?2:3;y<=(town?3:6);y++)if(cells[y]?.[x]&&!cells[y-1]?.[x]&&!hidden.cells.has(`${x},${y-1}`)&&!(x===hx&&y-1===gateY))exits.push({x:x*size+20,y:y*size+20,wallY:(y-1)*size});
 // Prefer broad, deep wall faces for the two-cell projecting frame.
 const broadExits=exits.filter(p=>{const x=Math.floor(p.x/size),y=Math.floor(p.y/size);return [-1,0,1].every(dx=>!cells[y-1]?.[x+dx]&&!cells[y-2]?.[x+dx]&&!hidden.cells.has(`${x+dx},${y-1}`)&&!hidden.cells.has(`${x+dx},${y-2}`));});
 const choices=broadExits.length?broadExits:exits;
 const exit=choices[Math.floor(random()*choices.length)];
 const treasure={x:hx*size+20,y:(vault.kind==='cell'?hy1:hy2)*size+20};
 rooms.splice(0,rooms.length,...publicRooms);
 // Measure the public south edge before furnishing. Exclude the secret wing
 // because its boundary can change when the player opens it.
 const southStart=town?11:rules.corridorBottom;
 const southEdge=cells[southStart].map((onFloor,x)=>{
  if(town&&vault.top===13&&Math.abs(x-hx)<=2)return -1;
  if(!onFloor||(!town&&hiddenRoom.kind==='storage'&&x>=hiddenRoom.left&&x<=hiddenRoom.right))return -1;
  let y=southStart;
  while(cells[y+1]?.[x])y++;
  return y;
 });
 // The breach is wider than a tile. Start near the left side, centered
 // between two neighbors with the same wall height on both themes.
 const entryCol=southEdge.findIndex((y,x)=>y>=0&&southEdge[x-1]===y&&southEdge[x+1]===y);
 const south=southEdge[entryCol];
 const entry={x:(entryCol+.5)*size,wallY:(south+1)*size,landY:(south-.5)*size};
 const reserved=(x,y)=>(x===entryCol&&y>=south-1&&y<=south)||
  [exit,treasure,{x:110,y:300},...breakables].some(p=>Math.max(Math.abs(x-Math.floor(p.x/size)),Math.abs(y-Math.floor(p.y/size)))<=1);
 const used=new Set();
 const ice=new Set();
 if(snowfield){
  for(const [left,right] of [[5,11],[14,20]]){
   const pool=[[left+2+Math.floor(random()*3),7]];
   const target=8+Math.floor(random()*8);
   for(let i=0;i<pool.length;i++){
    const [x,y]=pool[i];ice.add(y*cols+x);
    if(pool.length>=target)continue;
    const neighbors=[[x+1,y],[x-1,y],[x,y+1],[x,y-1]];
    while(neighbors.length&&pool.length<target){
     const [nx,ny]=neighbors.splice(Math.floor(random()*neighbors.length),1)[0];
     if(nx>=left&&nx<=right&&cells[ny]?.[nx]&&!reserved(nx,ny)&&!pool.some(([px,py])=>px===nx&&py===ny))pool.push([nx,ny]);
    }
   }
  }
 }
 const icy=(x,y)=>ice.has(y*cols+x)&&x>=0&&x<cols;
 // Each scanline stores frozen pixel runs. Joined tiles share their
 // full interior edge; only edges facing snow get a scalloped bank.
 const iceBanks=new Map();
 for(const cell of ice){
  const cx=cell%cols,cy=Math.floor(cell/cols),bank=[];
  const west=!icy(cx-1,cy),east=!icy(cx+1,cy),north=!icy(cx,cy-1),south=!icy(cx,cy+1);
  const phase=hiddenIndex+hx*.7;
  const depth=(along,line)=>Math.round(3+1.7*Math.sin(along*.23+line+phase)+1.2*Math.sin(along*.48-line));
  for(let y=0;y<24;y++){
   for(let x=0;x<24;x++){
    const h=cx*24+x,v=cy*24+y;
    if(west&&x<depth(v,cx)||east&&23-x<depth(v,cx+1)||
       north&&y<depth(h,cy)||south&&23-y<depth(h,cy+1))continue;
    if((west&&x<8||east&&x>15)&&(north&&y<8||south&&y>15)&&
       Math.min(x,23-x)+Math.min(y,23-y)<10)continue;
    if(!bank[y])bank[y]=[];
    const runs=bank[y],end=runs[runs.length-1];
    if(end&&end[1]===x)end[1]++;
    else runs.push([x,x+1]);
   }
  }
  iceBanks.set(cell,bank);
 }
 const icyAt=(wx,wy)=>{
  const cx=Math.floor(wx/size),cy=Math.floor(wy/size);
  if(!icy(cx,cy))return false;
  const x=Math.floor((wx/size-cx)*24),y=Math.floor((wy/size-cy)*24);
  return !!iceBanks.get(cy*cols+cx)[y]?.some(([left,right])=>x>=left&&x<right);
 };
 const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;};
 // Native-pixel margins of the artwork keep shifted props inside their reserved cell.
 const margins={crate:[3,3,0],barrel:[4,2,0],bucket:[4,3,4],sack:[4,3,4],
  bread:[4,4,4],apple:[4,4,4],paper:[4,4,4],rag:[4,4,4],splinters:[4,4,4],glass:[4,4,4],rope:[4,4,4],'empty-bottles':[4,3,2]};
 const offset=(min,max)=>(min+Math.floor(random()*(max-min+1)))*size/24;
 const blockers=Array(cols*rows);
 const connected=()=>{
  const walkable=(x,y)=>floor(x,y)&&!occupied.has(`${x},${y}`);
  const points=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(walkable(x,y))points.push({x:x*size+20,y:y*size+20});
  const m={floor,walkable,points,blockers};
  return [12,27].every(radius=>{const distances=field(m,{x:110,y:300},radius);return points.filter(p=>fits(m,p.x,p.y,radius)).every(p=>Number.isFinite(distances[p.y/size-.5][p.x/size-.5]));});
 };
 const place=(kind,candidates,solid=false,w=1,h=1,allowRoad=false)=>{
  for(const [x,y] of shuffle(candidates)){
   const footprint=[];for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)footprint.push([x+dx,y+dy]);
   // Keep a full circuit free of solid props even when an alternate route exists.
   if(town&&solid&&footprint.some(([cx,cy])=>
    ((cy===4||cy===10)&&cx>=3&&cx<=20)||((cx===3||cx===20)&&cy>=4&&cy<=10)))continue;
   if(footprint.some(([cx,cy])=>reserved(cx,cy)||used.has(`${cx},${cy}`)||(!allowRoad&&cy>=6&&cy<=8)||(kind==='lamp'?floor(cx,cy):!floor(cx,cy))))continue;
   const prop={kind,cx:x,cy:y,x:x*size,y:y*size,solid,w,h};
   if(snowfield&&footprint.some(([cx,cy])=>icy(cx,cy)))continue;
   if(snowfield&&snowBaseInsets[kind])prop.baseInsets=snowBaseInsets[kind];
   const limits=margins[kind];
   if(limits){prop.offsetX=offset(-limits[0],limits[0]);prop.offsetY=offset(-limits[1],limits[2]);}
   if(solid){
    const base=propBase(prop);
    for(const [cx,cy] of footprint){occupied.add(`${cx},${cy}`);blockers[cy*cols+cx]=base;}
    if(!connected()){
     for(const [cx,cy] of footprint){occupied.delete(`${cx},${cy}`);blockers[cy*cols+cx]=null;}
     continue;
    }
   }
   for(const [cx,cy]of footprint)used.add(`${cx},${cy}`);
   props.push(prop);return true;
  }return false;
 };
 const perimeter=(r,w=1,h=1)=>{
  const list=[];
  for(let y=r.top;y<=r.bottom-h+1;y++)for(let x=r.left;x<=r.right-w+1;x++){
   // Keep the row adjacent to the corridor clear, even for large furniture.
   if(r.kind==='cell'&&y+h-1===5||r.kind==='storage'&&y===9)continue;
   if(x===r.left||x+w-1===r.right||r.kind==='cell'&&y===r.top||r.kind==='storage'&&y+h-1===r.bottom)list.push([x,y]);
  }return list;
 };
 const interior=r=>{const list=[];for(let y=r.top+1;y<r.bottom;y++)for(let x=r.left+1;x<r.right;x++)list.push([x,y]);return list;};
 const scatter=(kind,r,solid=false)=>{
  if(random()<.75&&place(kind,interior(r),solid))return true;
  return place(kind,[...interior(r),...perimeter(r)],solid);
 };
 // Short road barriers may divert movement into a wing, but never sever navigation.
 const roadSites=[];for(let x=5;x<=20;x++){if(!floor(x,5))roadSites.push([x,6]);if(!floor(x,9))roadSites.push([x,8]);}
 const barrierCenters=[];
 for(let attempt=0;attempt<3;attempt++){
  const n=1;
  const candidates=roadSites.filter(([x,y])=>barrierCenters.every(q=>Math.abs(q.x-x)>=5));
  if(place('fence-vertical',candidates,true,1,n,true)){
   const group=props.pop();barrierCenters.push({x:group.cx,y:group.cy});
   for(let i=0;i<n;i++)props.push({...group,cy:group.cy+i,y:group.y+i*40,w:1,h:1,road:true});
  }
 }
 for(const r of rooms){
  if(r.kind==='cell'){
   place(snowfield?'field-tent':'bunk',perimeter(r,2,2),true,2,2);
   if(!snowfield)place('lamp',Array.from({length:r.right-r.left+1},(_,i)=>[r.left+i,r.top-1]));
  }else{
   const count=1+Math.floor(random()*3);
   for(let i=0;i<count;i++)scatter(random()<.5?'crate':'barrel',r,true);
   place(snowfield?'empty-bottles':'drain',perimeter(r));
  }
 }
 // Place contiguous fence walls as an atomic footprint, then split into breakable segments.
 for(const r of rooms.filter(r=>r.kind==='storage')){
  const horizontal=random()<.65,n=2+Math.floor(random()*2);
  const candidates=[];
  if(horizontal){for(let y=r.top+1;y<r.bottom;y++)candidates.push([r.left,y],[r.right-n+1,y]);}
  else{for(let x=r.left+1;x<r.right;x++)candidates.push([x,r.bottom-n+1]);}
  if(place(horizontal?'fence':'fence-vertical',candidates,true,horizontal?n:1,horizontal?1:n)){
   const group=props.pop();
   for(let i=0;i<n;i++)props.push({...group,cx:group.cx+(horizontal?i:0),cy:group.cy+(horizontal?0:i),x:group.x+(horizontal?i*40:0),y:group.y+(horizontal?0:i*40),w:1,h:1});
  }
 }
 for(const r of rooms){
  if(r.kind==='cell'&&random()<.4)place('fence',perimeter(r),true);
  scatter(random()<.5?(snowfield?'crate':'bucket'):'sack',r,true);
  if(random()<.65)scatter(random()<.5?'bread':'apple',r);
 }
 for(const prop of props){
  if(['crate','fence','fence-vertical'].includes(prop.kind)){prop.hp=2;prop.maxHp=2;}
  if(['bread','apple'].includes(prop.kind))prop.heal=prop.kind==='bread'?25:15;
 }
 // Small floor decorations share the same no-overlap/reserved placement rules.
 const decorKinds=snowfield?['empty-bottles','rope','splinters']:['paper','rag','splinters','glass','rope'];
 for(const room of rooms){
  const count=1+Math.floor(random()*2);
  for(let i=0;i<count;i++)scatter(decorKinds[Math.floor(random()*decorKinds.length)],room);
 }
 // Decal clusters are visual only and never cover props, protected points or hidden space.
 const decals=[],stainKinds=['oil','damp','rust','water','mold','soot'];
 const decalUsed=new Set();
 const decal=(kind,cx,cy,span,cluster)=>{
  const tiles=[];for(let dy=0;dy<span;dy++)for(let dx=0;dx<span;dx++)tiles.push([cx+dx,cy+dy]);
  if(tiles.some(([x,y])=>!cells[y]?.[x]||reserved(x,y)||used.has(`${x},${y}`)||decalUsed.has(`${x},${y}`)))return false;
  tiles.forEach(([x,y])=>decalUsed.add(`${x},${y}`));
  decals.push({kind:span===2?`${kind}-large`:kind,cx,cy,x:cx*40,y:cy*40,w:span,h:span,cluster});return true;
 };
 for(let cluster=0;!snowfield&&cluster<rooms.length;cluster++){
  const r=rooms[cluster],kind=stainKinds[Math.floor(random()*stainKinds.length)];
  let cx=r.left+Math.floor(random()*(r.right-r.left+1)),cy=r.top+Math.floor(random()*(r.bottom-r.top+1));
  const anchors=[];for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++)anchors.push([x,y]);
  for(const [x,y]of shuffle(anchors))if(decal(kind,x,y,2,cluster)){cx=x;cy=y;break;}
  for(const [dx,dy]of shuffle([[0,0],[-1,0],[2,0],[0,-1],[0,2],[2,2],[-1,1]]).slice(0,4))decal(kind,cx+dx,cy+dy,1,cluster);
 }
 const walkable=(x,y)=>floor(x,y)&&!occupied.has(`${x},${y}`);
 const points=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(walkable(x,y))points.push({x:x*size+20,y:y*size+20});
 for(const p of props)if(p.solid){const base=propBase(p);for(let y=p.cy;y<p.cy+p.h;y++)for(let x=p.cx;x<p.cx+p.w;x++)blockers[y*cols+x]=base;}
 return {theme,entry,icy,icyAt,iceBanks,blockers,fences:props.filter(p=>p.kind.startsWith('fence')),decals,cells,floor,visibleFloor,walkable,exit,treasure,points,rooms,props,occupied,reserved,hidden,breakables,reduction,materialSeed:Math.floor(random()*4294967296)>>>0};
}

function damageWall(m,wall,amount=1){
 if(wall.hp<=0)return false;
 wall.hp=Math.max(0,wall.hp-amount);
 if(wall.hp===0){m.hidden.open=true;
  m.points.length=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(m.walkable(x,y))m.points.push({x:x*size+20,y:y*size+20});
  return true;
 }return false;
}
function damageProp(m,prop,amount=1){
 if(!prop.hp||prop.hp<=0)return false;
 prop.hp=Math.max(0,prop.hp-amount);
 if(prop.hp>0)return false;
 prop.destroyed=true;prop.solid=false;
 for(let y=prop.cy;y<prop.cy+prop.h;y++)for(let x=prop.cx;x<prop.cx+prop.w;x++){m.occupied.delete(`${x},${y}`);m.blockers[y*cols+x]=null;}
 m.points.length=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(m.walkable(x,y))m.points.push({x:x*size+20,y:y*size+20});
 return true;
}

function explore(m,p){
 if(!m.hidden.revealed&&m.hidden.open&&m.hidden.cells.has(`${Math.floor(p.x/size)},${Math.floor(p.y/size)}`)){m.hidden.revealed=true;return true;}return false;
}

// Insets in native artwork pixels, measured from left, top, right and bottom.
const baseInsets={crate:[4,18,4,1],barrel:[6,18,6,1],bucket:[7,15,7,5],sack:[6,15,6,5],
 bunk:[5,40,5,1],'field-tent':[4,39,4,4],fence:[2,14,2,6],'fence-vertical':[10,5,10,5]};
const snowBaseInsets={fence:[1,14,1,5],'fence-vertical':[8,6,8,2]};
function propBase(p){
 const [l,t,r,b]=p.baseInsets||baseInsets[p.kind],u=size/24,x=p.x+(p.offsetX||0),y=p.y+(p.offsetY||0);
 return {left:x+l*u,top:y+t*u,right:x+p.w*size-r*u,bottom:y+p.h*size-b*u};
}
function clearBox(m,left,top,right,bottom,ignoreProps=false){
 for(let cy=Math.floor(top/size);cy<=Math.floor(bottom/size);cy++)for(let cx=Math.floor(left/size);cx<=Math.floor(right/size);cx++){
  if(!m.floor(cx,cy))return false;
  if(ignoreProps)continue;
  const base=m.blockers?.[cy*cols+cx];
  if(base&&right>=base.left&&left<=base.right&&bottom>=base.top&&top<=base.bottom)return false;
 }
 return true;
}
function fits(m,x,y,r=12,ignoreProps=false){return clearBox(m,x-r,y-r,x+r,y+r,ignoreProps);}
function clearStep(m,x,y,nx,ny,r){
 return clearBox(m,Math.min(x,nx)*size+20-r,Math.min(y,ny)*size+20-r,Math.max(x,nx)*size+20+r,Math.max(y,ny)*size+20+r);
}
function move(m,o,dx,dy,r=12,rollLanding=null,onStep=null){
 const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/8));
 for(let i=0;i<n;i++){
  const fromX=o.x,fromY=o.y;
  if(fits(m,o.x+dx/n,o.y,r,!!rollLanding))o.x+=dx/n;
  if(fits(m,o.x,o.y+dy/n,r,!!rollLanding))o.y+=dy/n;
  if(rollLanding&&fits(m,o.x,o.y,r)){
   rollLanding.x=o.x;rollLanding.y=o.y;
  }
  if(onStep&&(fromX!==o.x||fromY!==o.y))onStep(fromX,fromY,o.x,o.y);
 }
}
function intersectsSegment(a,b,left,top,right,bottom){
 const dx=b.x-a.x,dy=b.y-a.y;
 if((!dx&&(a.x<left||a.x>right))||(!dy&&(a.y<top||a.y>bottom)))return false;
 const x1=dx?(left-a.x)/dx:-Infinity,x2=dx?(right-a.x)/dx:Infinity;
 const y1=dy?(top-a.y)/dy:-Infinity,y2=dy?(bottom-a.y)/dy:Infinity;
 return Math.max(0,Math.min(x1,x2),Math.min(y1,y2))<=Math.min(1,Math.max(x1,x2),Math.max(y1,y2));
}
function sight(m,a,b,r=0){
 const left=Math.floor((Math.min(a.x,b.x)-r)/size),right=Math.floor((Math.max(a.x,b.x)+r)/size);
 const top=Math.floor((Math.min(a.y,b.y)-r)/size),bottom=Math.floor((Math.max(a.y,b.y)+r)/size);
 for(let cy=top;cy<=bottom;cy++)for(let cx=left;cx<=right;cx++){
  if(!m.floor(cx,cy)&&intersectsSegment(a,b,cx*size-r,cy*size-r,(cx+1)*size+r,(cy+1)*size+r))return false;
  const base=m.blockers?.[cy*cols+cx];
  if(base&&intersectsSegment(a,b,base.left-r,base.top-r,base.right+r,base.bottom+r))return false;
 }
 return true;
}
function clearApproach(m,a,b,r){
 if(!b.r)return sight(m,a,b,r);
 // Contact occurs before the centers overlap, including beside a wall.
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 const t=d?Math.max(0,1-(r+b.r)/d):0;
 const contact={x:a.x+dx*t,y:a.y+dy*t};
 return sight(m,a,contact,r)&&sight(m,contact,b);
}
function field(m,p,r=12){
 const safe=m.points.filter(q=>fits(m,q.x,q.y,r));
 const nearest=(a,b)=>Math.hypot(b.x-p.x,b.y-p.y)<Math.hypot(a.x-p.x,a.y-p.y)?b:a;
 let anchor=safe.reduce(nearest);
 if(p.r&&!clearApproach(m,anchor,p,r)){
  const approaches=safe.filter(q=>clearApproach(m,q,p,r));
  if(approaches.length)anchor=approaches.reduce(nearest);
 }
 const result=Array.from({length:rows},()=>Array(cols).fill(Infinity)),x=Math.floor(anchor.x/size),y=Math.floor(anchor.y/size),queue=[[x,y]];result[y][x]=0;
 for(let i=0;i<queue.length;i++){const [cx,cy]=queue[i];for(const [nx,ny]of [[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]])if(result[ny]?.[nx]===Infinity&&clearStep(m,cx,cy,nx,ny,r)){result[ny][nx]=result[cy][cx]+1;queue.push([nx,ny]);}}return result;
}
function direction(m,e,p,nav){
 const r=e.r??12;
 if(clearApproach(m,e,p,r))return Math.atan2(p.y-e.y,p.x-e.x);
 const cx=Math.floor(e.x/size),cy=Math.floor(e.y/size);
 let goal=null,bestRank=Infinity,bestDistance=Infinity;
 // A body can stand behind a bed even when its cell center is obstructed.
 // Join the downhill route at a center reachable from its actual position.
 for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++){
  const rank=nav[y]?.[x];
  if(!Number.isFinite(rank)||rank>bestRank)continue;
  const point={x:(x+.5)*size,y:(y+.5)*size};
  const distance=Math.hypot(point.x-e.x,point.y-e.y);
  if(rank===bestRank&&distance>=bestDistance||!sight(m,e,point,r))continue;
  goal=point;bestRank=rank;bestDistance=distance;
 }
 if(goal&&bestDistance>.001)return Math.atan2(goal.y-e.y,goal.x-e.x);
 // In the gap between two footprints the first clear leg can be sideways.
 // Rejoin the field through a right-angle turn that fits the whole body.
 let shortest=Infinity,turn=null;
 for(const q of m.points){
  const rank=nav[Math.floor(q.y/size)]?.[Math.floor(q.x/size)];
  if(!Number.isFinite(rank)||rank>=bestRank)continue;
  const cost=Math.abs(q.x-e.x)+Math.abs(q.y-e.y)+rank*size;
  if(cost>=shortest)continue;
  for(const bend of [{x:q.x,y:e.y},{x:e.x,y:q.y}]){
   if(sight(m,e,bend,r)&&sight(m,bend,q,r)){
    turn=bend.x===e.x&&bend.y===e.y?q:bend;
    shortest=cost;break;
   }
  }
 }
 return turn?Math.atan2(turn.y-e.y,turn.x-e.x):null;
}

root.GVMap={size,cols,rows,rules,materialHash,wangMasks,propBase,prisonArena,finalArena,merchantRoom,royalAvenue,generate,damageWall,damageProp,explore,fits,move,sight,clearApproach,field,direction};if(typeof module!=='undefined')module.exports=root.GVMap;
})(typeof globalThis!=='undefined'?globalThis:this);
