(function(root){
 'use strict';

 const mapPixel=40/24, tau=2*Math.PI;
 const paper='#f9dfae', ember='#ff9364';
 function sprite(path){
  if(typeof Image==='undefined')return null;
  const image=typeof GVAssets==='undefined'?new Image():GVAssets.createImage();
  image.src='assets/'+path;
  return image;
 }
 const serviceDeck=sprite('maps/londinium/final-service-deck.png');
 const westEntrance=sprite('maps/londinium/final-west-entrance.png');
 const ramp=sprite('maps/londinium/final-ramp.png');
 const welder=sprite('maps/londinium/final-welder.png');
 const effects=sprite('effects/scrap-mech.png');
 const arsenal=sprite('effects/scrap-arsenal.png');
 const rotorStencil=sprite('effects/rotor-stencil.png');
 const pivotFace=sprite('actors/ending-vehicle-pivot.png');
 const surpriseMark=sprite('effects/mech-surprise.png');
 const weaponLayers=new WeakMap();
 let floorCache=null;
 let skinCache=null;

 function rect(g,x,y,w,h,ink){
  g.fillStyle=ink;
  g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
 }
 // Paint engraved lines in native texels; diagonals keep the same grain as the map tiles.
 function line(g,x0,y0,x1,y1,ink,width=1){
  x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
  const dx=Math.abs(x1-x0),dy=Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;
  let error=dx-dy;
  g.fillStyle=ink;
  for(;;){
   g.fillRect(x0,y0,width,width);
   if(x0===x1&&y0===y1)break;
   const twice=2*error;
   if(twice>-dy){error-=dy;x0+=sx;}
   if(twice<dx){error+=dx;y0+=sy;}
  }
 }
 function disc(g,x,y,rx,ry,ink){
  g.fillStyle=ink;
  for(let j=-ry;j<=ry;j++){
   const half=Math.round(rx*Math.sqrt(Math.max(0,1-j*j/(ry*ry))));
   g.fillRect(x-half,y+j,half*2+1,1);
  }
 }
 function pin(g,x,y){
  rect(g,x,y,2,2,'#101920');rect(g,x,y,1,1,'#51606a');
 }

 function sideMachinery(g,edge,top,bottom,sign){
  g.save();g.translate(edge,top);g.scale(sign,1);
  const span=bottom-top;
  rect(g,-52,-7,49,span+15,'#121b23');
  // Coolant pipes are braced to both sides of the service pit.
  for(let i=0;i<3;i++){
   const x=-56-i*7;
   rect(g,x,-9,5,span+31,'#24323a');
   rect(g,x+1,-9,1,span+28,'#3b494d');
   for(let y=5;y<span+8;y+=35)rect(g,x-1,y+3*i,7,4,'#414848');
  }
  for(const y of [Math.round(span*.26),Math.round(span*.73)]){
   rect(g,-52,y-17,43,35,'#0d171e');
   rect(g,-50,y-16,39,33,'#384449');
   rect(g,-49,y-16,37,2,'#515b58');
   rect(g,-46,y-12,31,24,'#19252d');
   for(let j=0;j<5;j++){
    rect(g,-45,y-11+j*5,29,2,'#485357');
    rect(g,-43,y-9+j*5,26,1,'#26333a');
   }
   for(const x of [-49,-14])for(const v of [y-14,y+13])pin(g,x,v);
  }
  rect(g,-7,-4,7,span+7,'#404a4c');rect(g,-5,-3,2,span+5,'#62655c');
  for(let y=2;y<span;y+=30){
   rect(g,-8,y,8,5,'#29353b');rect(g,-8,y,8,1,'#777565');
   rect(g,-7,y+6,4,12,'#18232b');
  }
  if(sign===-1&&welder?.naturalWidth){
   const base=Math.round(span*.50)+18;
   rect(g,-51,base-6,40,9,'#303a3c');rect(g,-49,base+2,36,2,'#1a252e');
   rect(g,-47,base-2,29,3,'#111b20');
   g.drawImage(welder,-47,base-39);
  }
  g.restore();
 }
 function rearWall(g,left,right,top){
  const cx=(left+right)/2;
  rect(g,left-7,top-55,right-left+14,54,'#1d2933');
  for(let x=left+6;x<right;x+=33){
   rect(g,x,top-53,26,47,'#17222b');
   rect(g,x+1,top-52,2,44,'#39454c');
   for(let y=top-48;y<top-7;y+=9)rect(g,x+6,y,17,1,'#24323b');
  }
  // Cable trays and gooseneck work lamps above the retracting steel doors.
  rect(g,left-5,top-49,right-left+10,3,'#434944');
  for(const x of [cx-70,cx+70]){
   rect(g,x-5,top-45,3,13,'#18212a');rect(g,x-5,top-34,10,3,'#525955');
   rect(g,x-9,top-32,17,4,'#222c32');rect(g,x-7,top-29,13,2,'#a49473');
   rect(g,x-4,top-29,7,1,'#e1c397');
  }
  rect(g,cx-32,top-51,64,49,'#101a22');
  rect(g,cx-33,top-52,66,3,'#57605c');
  for(const x of [cx-31,cx+25]){
   rect(g,x,top-48,6,45,'#38474d');rect(g,x+1,top-47,1,42,'#69706a');
   for(let y=top-43;y<top-5;y+=10)pin(g,x+3,y);
  }
  rect(g,cx-24,top-46,48,43,'#344148');
  for(let y=top-43;y<top-5;y+=7){
   rect(g,cx-24,y,48,1,'#4b5557');rect(g,cx-24,y+4,48,2,'#28363e');
  }
  rect(g,cx-1,top-46,2,43,'#111d25');
  for(const side of [-1,1]){
   rect(g,cx+side*10-4,top-24,8,4,'#1b2831');
   rect(g,cx+side*10-2,top-24,4,1,'#797c6f');
  }
  rect(g,left-3,top-4,right-left+6,4,'#435056');rect(g,left-3,top-1,right-left+6,1,'#141e26');
 }
 function buildDeck(g,bounds,center){
  const px=n=>Math.round(n/mapPixel);
  const l=px(bounds.left),r=px(bounds.right),t=px(bounds.top),b=px(bounds.bottom),cx=px(center.x),cy=px(center.y);
  rect(g,0,0,576,360,'#0c121b');
  // The rear accent wall sits one storey behind the doors and drive shafts.
  rect(g,l-13,t-68,r-l+26,14,'#121d26');
  for(let x=l-9;x<r+10;x+=21){
   rect(g,x,t-63,14,2,'#28343c');rect(g,x+3,t-59,6,2,'#1e2b34');
  }
  for(let x=l+8;x<r;x+=30){
   rect(g,x,b+3,17,22,'#19232c');rect(g,x+2,b+4,3,20,'#28343b');
   line(g,x,b+31,x+17,b+19,'#1c2831',2);
  }
  sideMachinery(g,l,t,b,1);sideMachinery(g,r,t,b,-1);rearWall(g,l,r,t);
  rect(g,l,t,r-l,b-t,'#25323d');
  const tiles=['#2b3741','#293640','#2b3740','#2a3742'];
  for(let y=t,row=0;y<b;y+=18,row++){
   for(let x=l-(row%2)*18,col=0;x<r;x+=36,col++){
    const start=Math.max(x,l),end=Math.min(x+35,r);
    rect(g,start,y+1,end-start,Math.min(17,b-y-1),tiles[(row*7+col*3+row*col)%4]);
    if((row+col)%4===1&&end-start>=25)rect(g,start+2,y+2,13,1,'#313d46');
   }
  }
  // Worn guide strips mark the edges of the service bay.
  for(const y of [t+7,b-8]){
   rect(g,l+10,y,r-l-20,2,'#41494a');
   for(const edge of [l+10,r-24])rect(g,edge,y,14,2,'#736e5d');
  }
  for(const x of [l+9,r-10]){
   rect(g,x,t+7,1,b-t-14,'#444b4a');
   for(let y=t+22;y<b-12;y+=32)pin(g,x-1,y);
  }
  for(const y of [t+19,b-21]){
   for(const x of [l+19,r-52]){
    rect(g,x,y,33,5,'#1b2934');
    for(let i=1;i<32;i+=4)rect(g,x+i,y,1,4,'#455159');
   }
  }
  if(serviceDeck?.naturalWidth)g.drawImage(serviceDeck,cx-77,cy-42,154,84);
  rect(g,l-3,b,r-l+6,3,'#535951');rect(g,l-1,b+3,r-l+2,5,'#252f36');
  rect(g,l+3,b+8,r-l-6,2,'#121a23');
  for(let x=l+11;x<r-8;x+=22)pin(g,x,b+4);
 }
 function openBulkhead(g,cx,top,t,deck){
  const u=Math.min(1,Math.max(0,(t-.76)/2.05));
  if(!u)return;
  const spread=u*u*(3-2*u),gap=Math.max(1,Math.round(17*spread));
  const width=2*gap,ceiling=top-44;
  rect(g,cx-gap,ceiling,width,42,'#d39a83');
  rect(g,cx-gap,ceiling+12,width,19,'#eeae83');
  rect(g,cx-gap,top-23,width,16,'#ffdb9e');
  // The near-black rooftops sit below the skyline, visible only through the parting leaves.
  g.save();g.beginPath();g.rect(cx-gap,ceiling,width,42);g.clip();
  disc(g,cx+6,top-18,4,4,'#fff2bc');
  for(let i=0;i<11;i++){
   const x=cx-22+i*4,h=[5,8,7,4,9,6,8,4,5,7,3][i];
   rect(g,x,top-2-h,4,h,'#967d72');
  }
  g.restore();
  // Slide each steel leaf behind its door frame.
  if(deck){
   const half=24-gap;
   if(half>0){
    g.drawImage(deck,cx-half,ceiling,half,42,cx-24,ceiling,half,42);
    g.drawImage(deck,cx,ceiling,half,42,cx+gap,ceiling,half,42);
   }
  }
  rect(g,cx-gap-1,ceiling,1,41,'#dbaa78');rect(g,cx+gap,ceiling,1,41,'#bc8b6c');
  rect(g,cx-gap,top-3,width,3,'#ffe2a1');
  const length=Math.round(8+163*spread);
  for(let y=0;y<length;y+=2){
   const v=y/length,half=gap*(1+1.6*v),x=cx-v*11;
   g.globalAlpha=(.33-.29*v)*Math.min(1,u*4);
   rect(g,x-half,top+y,2*half,2,'#eab181');
   g.globalAlpha=(.17-.15*v)*Math.min(1,u*3);
   rect(g,x-half*.49,top+y,half*.98,2,'#ffe2a2');
  }
  g.globalAlpha=1;
 }
 function entrance(g,level,opening=1){
  const x=Math.round((level.bounds.left-64)/mapPixel),y=Math.round(level.center.y/mapPixel);
  g.save();g.imageSmoothingEnabled=false;g.scale(mapPixel,mapPixel);
  g.save();g.translate(x,y);
  if(westEntrance?.naturalWidth)g.drawImage(westEntrance,-46,-48);
  const shut=1-Math.min(1,Math.max(0,opening));
  const leaf=Math.round(24*shut);
  for(const side of [-1,1]){
   if(leaf){
    const top=side<0?-24:24-leaf;
    rect(g,-5,top,10,leaf,'#202c34');rect(g,-4,top,6,leaf,'#46545a');
    for(let i=1;i<leaf-1;i+=5){
     const slot=side<0?top+i:top+leaf-i-1;
     rect(g,-3,slot,6,1,'#63706a');
    }
    rect(g,-5,side<0?top+leaf-2:top,9,2,'#92825b');
   }
   const lamp=side<0?-38:24;
   rect(g,-2,lamp,7,2,leaf?'#c89554':'#a6ad85');
   rect(g,-1,lamp,4,1,leaf?'#ffcf86':'#d7d7ab');
  }
  g.restore();
  // Side ramps overlay the bridge whenever the chassis crosses its approach.
  drawServiceRamp(g,level.bounds,level.finalMech);
  g.restore();
 }
 function rampAt(g,bounds,outsideX,worldY,extension,lit){
  const left=outsideX<bounds.left,edge=left?bounds.left:bounds.right;
  const reach=Math.round(48*extension);
  if(!reach)return;
  g.save();g.translate(Math.round(edge/mapPixel),Math.round(worldY/mapPixel));g.scale(left?1:-1,1);
  // The telescoping plate bridges the maintenance trench up to the playable floor.
  g.drawImage(ramp,48-reach,0,reach,44,-45,-21,reach,44);
  for(const offset of [-22,21]){
   rect(g,-6,offset,9,3,'#24292b');
   rect(g,-5,offset,6,2,lit?'#e98e4d':'#784c38');
   if(lit)rect(g,-4,offset,3,1,'#ffdb99');
  }
  g.restore();
 }
 function drawServiceRamp(g,bounds,boss){
  const f=boss?.final;
  if(!ramp?.naturalWidth||!f)return;
  const lit=f.action==='flankRush'||Math.floor(f.time*5)%2===0;
  if(f.action==='flankOut'&&f.departure){
   const route=f.departure;
   rampAt(g,bounds,route.x2,route.y2,Math.min(1,f.time/.2),lit);
  }else if(f.action==='flankTurn'){
   rampAt(g,bounds,boss.x,boss.y,1,lit);
  }else if((f.action==='flankAim'||f.action==='flankRush')&&f.lane){
   const lane=f.lane;
   rampAt(g,bounds,lane.x1,lane.y1,1,lit);
   if(f.flankPass<f.flankTotal)rampAt(g,bounds,lane.x2,lane.y2,1,false);
  }
 }
 function ground(g,level,view,boss){
  g.save();g.imageSmoothingEnabled=false;
  g.fillStyle='#0c121b';g.fillRect(view.x,view.y,view.width,view.height);
  const sceneryReady=Boolean(serviceDeck?.naturalWidth&&welder?.naturalWidth);
  if(!floorCache||floorCache.level!==level||floorCache.sceneryReady!==sceneryReady){
   const surface=typeof document!=='undefined'&&document.createElement?document.createElement('canvas'):null;
   if(surface){
    surface.width=576;surface.height=360;
    buildDeck(surface.getContext('2d'),level.bounds,level.center);
   }
   floorCache={level,surface,sceneryReady};
  }
  if(floorCache.surface)g.drawImage(floorCache.surface,0,0,960,600);
  else{
   g.save();g.scale(mapPixel,mapPixel);buildDeck(g,level.bounds,level.center);g.restore();
  }
  g.scale(mapPixel,mapPixel);
  const cx=Math.round(level.center.x/mapPixel),f=boss?.final;
  const dying=f?.action==='defeat',phaseTwo=f?.phase===2;
  const top=Math.round(level.bounds.top/mapPixel);
  for(const edge of [level.bounds.left,level.bounds.right]){
   const x=Math.round(edge/mapPixel)+(edge===level.bounds.left?18:-28);
   for(const y of [top-21,Math.round(level.bounds.bottom/mapPixel)+3]){
    rect(g,x-2,y-1,14,5,'#151e26');
    rect(g,x,y,10,2,dying?'#436a61':phaseTwo?'#e46548':'#a77752');
    rect(g,x+2,y,5,1,dying?'#8ca890':phaseTwo?'#ffc374':'#d4af83');
   }
  }
  // Once the engine stops, daylight spills through the opening doors.
  if(dying)openBulkhead(g,cx,top,f.time,floorCache.surface);
  g.restore();
 }

 function makeSkins(rig){
  if(skinCache?.rig===rig)return skinCache;
  const damaged=document.createElement('canvas');
  damaged.width=rig.naturalWidth;damaged.height=64;
  const plate=damaged.getContext('2d');
  plate.drawImage(rig,0,0);
  plate.globalCompositeOperation='source-atop';
  // The split boiler cover opens onto the same cylinder in all four original poses.
  [[18,22],[20,27],[20,29],[17,23]].forEach(([x,y],i)=>{
   x+=i*64;
   rect(plate,x-7,y-4,11,10,'#312a36');rect(plate,x-5,y-6,7,12,'#36333e');
   disc(plate,x-1,y,6,5,'#72665c');disc(plate,x-1,y,4,4,'#292c34');
   line(plate,x-6,y-5,x-2,y-2,'#65565a',2);line(plate,x-2,y-2,x+3,y-4,'#2b2734',2);
   line(plate,x+3,y-4,x+4,y+3,'#41313a',2);
   rect(plate,x-3,y,7,6,'#3f3338');rect(plate,x-4,y+1,9,3,'#9f5b45');
   rect(plate,x-2,y+1,5,3,'#f3a86a');rect(plate,x-1,y+1,3,1,'#fff2b9');
   rect(plate,x-3,y+4,6,1,'#cf7b51');line(plate,x+3,y+6,x+6,y+9,'#552f38',2);
  });
  skinCache={rig,damaged};
  return skinCache;
 }
 // Six 48px poses per row, shared by the live fight and the monster archive.
 const effectRow={exhaust:0,brakes:1,shell:2,impact:3,smoke:4};
 function effectFrame(g,row,frame,x,y,size){
  if(!effects?.naturalWidth)return;
  g.drawImage(effects,48*frame,48*row,48,48,Math.round(x),Math.round(y),size,size);
 }
 function exhaust(g,x,y,look,time,overdrive=false){
  g.save();g.translate(x,y);g.scale(look,1);g.imageSmoothingEnabled=false;
  if(overdrive)effectFrame(g,effectRow.smoke,Math.floor(time*15)%6,-103,-61,75);
  effectFrame(g,effectRow.exhaust,Math.floor(time*19)%6,-99,-58,72);
  g.restore();
 }
 // Keep the world's 24-texel tile grid even for oblique trajectories and rotating equipment.
 // First sample the sprites into native texels, then present that layer at the camera zoom.
 function weaponLayer(g,paint){
  if(!arsenal?.naturalWidth)return;
  if(typeof document==='undefined'||!g.canvas||!g.getTransform){paint(g);return;}
  const m=g.getTransform(),left=Math.floor(-m.e/m.a/mapPixel),top=Math.floor(-m.f/m.d/mapPixel);
  const width=Math.ceil((g.canvas.width-m.e)/m.a/mapPixel)-left;
  const height=Math.ceil((g.canvas.height-m.f)/m.d/mapPixel)-top;
  if(width<=0||height<=0)return;
  let stage=weaponLayers.get(g.canvas);
  if(!stage){
   stage=document.createElement('canvas').getContext('2d');
   weaponLayers.set(g.canvas,stage);
  }
  if(stage.canvas.width<width)stage.canvas.width=width;
  if(stage.canvas.height<height)stage.canvas.height=height;
  stage.setTransform(1,0,0,1,0,0);stage.clearRect(0,0,width,height);
  stage.setTransform(1/mapPixel,0,0,1/mapPixel,-left,-top);
  stage.imageSmoothingEnabled=false;stage.save();paint(stage);stage.restore();
  g.save();g.imageSmoothingEnabled=false;
  g.drawImage(stage.canvas,0,0,width,height,left*mapPixel,top*mapPixel,width*mapPixel,height*mapPixel);
  g.restore();
 }
 function stamp(g,col,row,x,y,w,h=w){
  g.drawImage(arsenal,col*64,row*64,64,64,x-w/2,y-h/2,w,h);
 }
 function flyingShells(g,boss){
  const f=boss?.final;
  if(!effects?.naturalWidth||f?.action!=='impactAim'||!f.marks.length)return;
  const u=Math.min(1,f.time/Math.max(.001,f.duration));
  if(u<.14)return;
  const flight=(u-.14)/.86,source=f.marks[0];
  g.save();g.imageSmoothingEnabled=false;
  // Every projectile leaves the launch rack and pitches nose-first into its own locked target.
  g.globalAlpha=1-.18*flight**5;
  for(const mark of f.marks){
   const size=Math.round(mark.r*.94);
   const startX=source.x-(boss.look<0?-1:1)*13,startY=source.y-64;
   const dx=mark.x-startX,dy=mark.y-size*.37-startY,height=39+size*.4;
   const x=startX+dx*flight,y=startY+dy*flight-height*4*flight*(1-flight);
   const angle=Math.atan2(-dx,dy-height*4*(1-2*flight));
   g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle);
   effectFrame(g,effectRow.shell,Math.min(5,Math.floor(flight*6)),-size/2,-size/2,size);
   g.restore();
  }
  g.restore();
 }
 function rigFrame(g,sheet,frame,x,y,look){
  g.save();g.translate(Math.round(x),Math.round(y));g.scale(look,1);
  g.imageSmoothingEnabled=false;
  // Match the native tile grid: one vehicle pixel is two backing pixels at normal zoom.
  g.scale(mapPixel,mapPixel);g.drawImage(sheet,64*frame,0,64,64,-32,-60,64,64);
  g.restore();
 }
 function traceLane(g,lane,u,row,active){
  const dx=lane.x2-lane.x1,dy=lane.y2-lane.y1,length=Math.hypot(dx,dy),r=lane.r;
  g.save();g.translate(lane.x1,lane.y1);g.rotate(Math.atan2(dy,dx));
  // Two texture half-disks and a repeating centre strip form the swept collision capsule.
  g.drawImage(arsenal,0,row*64,32,64,-r,-r,r,2*r);
  g.drawImage(arsenal,32,row*64,32,64,length,-r,r,2*r);
  const tile=2*r;
  for(let x=0;x<length;x+=tile){
   const width=Math.min(tile,length-x);
   g.drawImage(arsenal,64,row*64,64*width/tile,64,x,-r,width,2*r);
  }
  const spacing=row===2?66:32,size=row===2?30:17;
  for(let x=spacing*.5;x<length-4;x+=spacing)stamp(g,2,row,x+(active?0:Math.floor(u*3)),0,size);
  if(active){
   const front=length*u;
   for(let x=Math.max(0,Math.ceil((front-78)/22)*22);x<front-6;x+=22)stamp(g,5,row,x,0,23,27);
  }
  g.restore();
 }
 function impactMark(g,mark,u,live){
  const {x,y,r}=mark;
  stamp(g,0,0,x,y,r*2);
  if(!live){
   stamp(g,3,0,x,y,19+(1-u)*r*.58);
   if(u>=.18){
    const shadow=r*(.18+.39*u*u);
    stamp(g,6,3,x,y,shadow,shadow*.38);
   }
  }else{
   const frame=Math.min(5,Math.floor(u*6)),spread=Math.round(r*1.94);
   effectFrame(g,effectRow.impact,frame,x-spread/2,y-spread*27/48,spread);
  }
 }
 function volleyGuide(g,boss){
  const f=boss.final,gun=f.barrage,volley=gun?.volleys[gun.wave];if(!volley)return;
  const b=f.bounds,aiming=f.action==='barrageAim';
  g.save();g.translate(boss.x,boss.y);
  // These short dashes project the *next* ring from the actual muzzle angles. The escape gap stays empty.
  for(const a of volley.angles){
   const dx=Math.cos(a),dy=Math.sin(a);
   const reach=Math.min(Math.abs(dx)<.001?Infinity:((dx>0?b.right:b.left)-boss.x)/dx,
    Math.abs(dy)<.001?Infinity:((dy>0?b.bottom:b.top)-boss.y)/dy,aiming?160:100);
   g.save();g.rotate(a);
   for(let s=gun.muzzle+8;s<reach;s+=24){
    g.globalAlpha=(aiming?.94:.65)*(1-.55*(s-gun.muzzle)/160);
    stamp(g,4,3,s,0,22,24);
   }
   g.restore();
  }
  g.restore();
 }
 function rotorGuide(g,boss,aiming){
  const rotor=boss.final.rotor;
  g.save();g.translate(boss.x,boss.y);
  // Red hatching marks the spinning bearing. Each stencil group follows the middle of an open sector.
  g.globalAlpha=aiming?.74:.88;
  stamp(g,0,0,0,0,rotor.coreRadius*2);
  for(const side of rotor.armOffsets){
   if(aiming){
    g.save();g.rotate(rotor.start+side);
    stamp(g,0,0,rotor.length,0,rotor.headRadius*2);
    for(let x=rotor.hub;x<rotor.length-rotor.headRadius;x+=22)stamp(g,4,3,x,0,17,25);
    g.restore();
   }
   if(rotorStencil?.naturalWidth){
    const middle=rotor.angle+side-rotor.halfSector;
    for(const step of [-1,0,1]){
     const a=middle+step*rotor.dir*.20;
     g.save();g.translate(116*Math.cos(a),116*Math.sin(a));
     g.rotate(a+rotor.dir*Math.PI/2);
     g.globalAlpha=step===0?.95:.65;
     g.drawImage(rotorStencil,-10,-9,20,18);g.restore();
    }
   }
  }
  g.restore();
 }
 function rotorArms(g,boss){
  const f=boss.final,rotor=f.rotor;if(!rotor)return;
  let opening=1;
  if(f.action==='spinAim')opening=Math.min(1,f.time/f.duration*1.65);
  if(rotor.retract)opening=Math.max(0,1-f.time/.4);
  if(!opening&&rotor.retract)return;
  const length=rotor.hub+(rotor.length-rotor.hub)*opening;
  g.save();g.translate(boss.x,boss.y);g.rotate(rotor.angle);
  for(const offset of rotor.armOffsets){
   g.save();g.rotate(offset);
   if(f.action==='spin'){
    // A short trail at the striking head shows the sweep direction without filling the escape route.
    for(let tail=1;tail<=3;tail++){
     const a=-rotor.dir*.046*tail;
     g.save();g.rotate(a);g.globalAlpha=.30-.06*tail;
     stamp(g,0,3,length,0,rotor.headRadius*(1.55-.19*tail));g.restore();
    }
   }
   // The root coupling covers the idle hub. The ribbed shaft ends exactly at the striking head.
   const run=length-rotor.hub;
   stamp(g,1,3,rotor.hub/2,0,rotor.hub,rotor.shaftRadius*1.5);
   for(let x=0;x<run;x+=29){
    const w=Math.min(29,run-x);
    g.drawImage(arsenal,64,192,64*w/29,64,rotor.hub+x,-rotor.shaftRadius,w,rotor.shaftRadius*2);
    if(x>0&&x%87===0&&w>12)stamp(g,3,3,rotor.hub+x,0,rotor.shaftRadius*2.4);
   }
   stamp(g,2,3,length,0,rotor.headRadius*2);
   g.restore();
  }
  stamp(g,3,3,0,0,rotor.hub*1.6);
  g.restore();
 }
 function flankSignals(g,boss,u){
  const f=boss.final,lane=f.lane,b=f.bounds;if(!b||!lane)return;
  const fromLeft=lane.x1<b.left,edge=fromLeft?b.left:b.right,sign=fromLeft?1:-1;
  g.save();g.translate(edge+sign*15,lane.y1);g.scale(sign,1);
  for(const side of [-1,1]){
   g.globalAlpha=.83+.17*Math.sin(u*Math.PI*6);
   stamp(g,6,2,0,side*(lane.r-11),38,33);
  }
  g.restore();
 }
 function hazards(g,boss){
  const f=boss?.final;if(!f)return;
  const action=f.action,u=Math.min(1,f.time/Math.max(.001,f.duration));
  const charge=action==='chargeAim'||action==='charge',flank=action==='flankAim'||action==='flankRush';
  const impact=action==='impactAim'||action==='impact',spin=action==='spinAim'||action==='spin';
  const barrage=action==='barrageAim'||action==='barrage';
  if(!charge&&!flank&&!impact&&!spin&&!barrage)return;
  weaponLayer(g,stage=>{
   if((charge||flank)&&f.lane){
    traceLane(stage,f.lane,u,flank?2:f.chainLeg>0?1:0,action==='charge'||action==='flankRush');
    if(flank)flankSignals(stage,boss,u);
   }
   if(impact)for(const mark of f.marks)impactMark(stage,mark,u,action==='impact');
   if(spin)rotorGuide(stage,boss,action==='spinAim');
   if(barrage)volleyGuide(stage,boss);
  });
 }
 function overhead(g,boss){
  const f=boss?.final;if(!f)return;
  const spin=f.action==='spinAim'||f.action==='spin'||(f.rotor?.retract&&f.time<.4);
  if(!spin&&f.action!=='impactAim'&&!f.shots?.length)return;
  weaponLayer(g,stage=>{
   if(f.action==='impactAim')flyingShells(stage,boss);
   if(spin)rotorArms(stage,boss);
   for(const shot of f.shots||[]){
    stage.save();stage.translate(shot.x,shot.y);stage.rotate(Math.atan2(shot.vy,shot.vx));
    const diameter=2*shot.r*64/48;
    stamp(stage,0,3,0,0,diameter);stage.restore();
   }
  });
 }
 function debris(g,x,y,u,count,ink){
  for(let i=0;i<count;i++){
   const a=-Math.PI+.19+(Math.PI-.38)*i/Math.max(1,count-1);
   const step=Math.floor(u*16)/16,speed=26+(i*7)%19;
   rect(g,x+Math.cos(a)*speed*step,y+Math.sin(a)*speed*step+20*step*step,2+(i%2),2,ink);
  }
 }
 function wreck(g,sheet,look,t){
  // Suspension gives way first. The sheared upper assembly slides back across the surviving wheels.
  const slide=Math.min(1,Math.max(0,(t-.19)/.42)),drop=Math.min(1,Math.max(0,(t-.32)/.43));
  const hop=Math.sin(Math.PI*slide)*5;
  g.save();g.scale(look*mapPixel,mapPixel);g.imageSmoothingEnabled=false;
  g.drawImage(sheet,128,42,64,22,-32,-18,64,22);
  const x=-32-Math.round(7*slide),y=-60+Math.round(drop*12-hop);
  g.drawImage(sheet,128,0,64,42,x,y,64,42);
  if(slide>0){
   const travel=Math.round(slide*31),height=Math.round(4*slide*(1-slide)*16);
   rect(g,14+travel,-3-height,5,2,'#412c35');
   rect(g,15+travel,-4-height,3,1,'#b45d53');
  }
  g.restore();
 }
 function shedPlate(g,look,u){
  const v=Math.min(1,Math.max(0,(u-.32)/.57));
  if(!v)return;
  // Eight stepped poses throw the original engine cover sideways and expose the hot cylinder.
  const k=Math.floor(v*8)/8;
  const x=-look*(18+55*k),y=-59-28*4*k*(1-k)+57*k;
  g.save();g.translate(Math.round(x),Math.round(y));g.scale(look*mapPixel,mapPixel);
  g.globalAlpha=Math.min(1,(1-u)*6);
  g.rotate(-k*2.2);
  rect(g,-5,-4,10,8,'#382936');rect(g,-7,-2,12,5,'#5a3338');
  rect(g,-5,-4,8,4,'#ae473e');rect(g,-4,-4,6,2,'#e27458');
  rect(g,-3,0,9,3,'#8f3838');rect(g,-6,1,2,1,'#e8bda2');
  g.restore();
 }
 function chassisShadow(g){
  g.fillStyle='rgba(7,14,21,.63)';g.fillRect(-25,1,51,5);g.fillRect(-18,-2,35,9);
 }
 function encounterActor(g,boss,rig,phase,time){
  if(!rig?.naturalWidth)return;
  const look=boss.look<0?-1:1;
  g.save();g.translate(Math.round(boss.x),Math.round(boss.y));
  g.imageSmoothingEnabled=false;chassisShadow(g);
  if(phase==='turn'){
   // Briefly show the radiator head-on as the tracks counter-rotate in place.
   if(time>=.15&&time<.31&&pivotFace?.naturalWidth){
    rigFrame(g,pivotFace,0,0,1,1);
   }else{
    const braced=time>=.07&&time<.38;
    rigFrame(g,rig,braced?1:0,braced?-look*2:0,braced?1:0,look);
   }
  }else{
   // The suspension kicks back at the sight of Gravel, then settles on the idle cel.
   const kick=Math.max(0,Math.min(1,time/.12,(.52-time)/.27));
   const frame=time<.045?0:time<.32?3:time<.55?1:0;
   rigFrame(g,rig,frame,-look*Math.round(7*kick),-Math.round(4*kick),look);
   if(time>.09&&time<.45){
    const puff=(time-.09)/.36;
    effectFrame(g,effectRow.smoke,Math.min(5,Math.floor(puff*6)),-46,-109-8*puff,33);
   }
   if(surpriseMark?.naturalWidth&&time>=.08&&time<.82){
    g.globalAlpha=Math.min(1,(.82-time)/.12);
    const lift=Math.round(5*Math.min(1,(time-.08)/.09));
    g.scale(mapPixel,mapPixel);g.drawImage(surpriseMark,8,-69-lift);
   }
  }
  g.restore();
 }
 function actor(g,boss,rig,now){
  const f=boss?.final;if(!f||!rig?.naturalWidth)return;
  const {action}=f,t=f.time,u=Math.min(1,t/Math.max(.001,f.duration)),look=boss.look<0?-1:1;
  const x=Math.round(boss.x),y=Math.round(boss.y);
  const defeat=action==='defeat',shift=action==='shift',recover=action==='recover';
  const skins=typeof document!=='undefined'&&document.createElement?makeSkins(rig):null;
  let frame=0,dx=0,dy=0;
  if(action==='chargeAim'||action==='flankAim'){frame=1;dx=-look*Math.round(3*u);}
  if(action==='charge'||action==='spinApproach'||action==='flankOut'||action==='flankRush')frame=2;
  if(action==='barrage')frame=Math.floor(t*15)%2?1:3;
  if(action==='spin')frame=Math.floor(t*8)%2?3:1;
  if(action==='impactAim'){frame=u>.6?3:0;dy=-Math.round(6*u);}
  if(action==='impact'){frame=1;dy=Math.round(3*(1-u));}
  if(recover){frame=t<.16?3:1;dx=-look*Math.round(4*Math.max(0,1-t/.22));}
  if(shift){frame=t<.45?1:3;dx=(Math.floor(8*u)%2?2:-2)*(u<.8?1:0);}
  if(defeat){frame=t<.13?3:t<.44?0:2;dy=Math.min(4,Math.round(t*7));}
  const opened=shift?u>.32:f.phase===2;
  const sheet=opened&&skins?skins.damaged:rig;
  g.save();g.translate(x,y);
  chassisShadow(g);
  if(action==='charge'||action==='spinApproach'||action==='flankOut'||action==='flankRush'){
   exhaust(g,0,0,look,t,f.chainLeg>0||action==='flankRush');
  }else if(recover&&f.lane&&t<.47){
   g.save();g.scale(look,1);
   effectFrame(g,effectRow.brakes,Math.min(5,Math.floor(t/.47*6)),-83,-43,64);
   g.restore();
  }
  if(shift){
   g.save();g.scale(look,1);
   effectFrame(g,effectRow.smoke,Math.floor(t*9)%6,-88,-134,103);
   g.restore();
  }
  g.save();
  const hitAge=now-(boss.hitAt??-Infinity);
  if(hitAge>=0&&hitAge<.10&&!defeat)g.filter='brightness(1.8)';
  if(boss.status?.freeze>0&&!defeat)g.filter='sepia(.55) saturate(.8) hue-rotate(145deg)';
  if(defeat&&t>.37)g.filter='saturate(.5) brightness(.72)';
  if(defeat&&t>=.19)wreck(g,sheet,look,t);
  else rigFrame(g,sheet,frame,dx,dy,look);
  g.restore();
  if(arsenal?.naturalWidth){
   if(action==='barrageAim'||action==='barrage'){
    g.save();g.scale(look,1);g.imageSmoothingEnabled=false;
    stamp(g,7,3,13,-52,46);g.restore();
   }
   if((action==='flankAim'||action==='flankRush')&&f.lane){
    g.save();g.scale(look,1);g.imageSmoothingEnabled=false;
    const r=f.lane.r,opening=action==='flankAim'?.38+.62*Math.min(1,u*2):1;
    stamp(g,5,3,r*.5,-1,r,2*r*opening);g.restore();
   }
  }
  if(action==='impactAim'){
   // A hatch opens on the shoulder rack; the same muzzle is the origin of the shell trajectories.
   const lift=Math.min(1,u/.14),tubeY=-51-Math.round(13*lift);
   g.save();g.scale(look,1);
   rect(g,-22,tubeY,14,-44-tubeY,'#24232b');rect(g,-20,tubeY+2,8,-47-tubeY,'#5f6268');
   rect(g,-21,tubeY-1,13,4,'#282830');rect(g,-20,tubeY-1,10,1,'#bcb7a4');
   rect(g,-19,tubeY+5,7,2,'#9b5545');
   if(u>=.14&&u<.3){
    g.globalAlpha=1-(u-.14)/.16;
    effectFrame(g,effectRow.smoke,Math.min(5,Math.floor((u-.14)/.16*6)),-44,-99,45);
   }
   g.restore();
  }
  if(shift){
   shedPlate(g,look,u);
   if(u>.33&&u<.76)debris(g,-18*look,-59,(u-.33)/.43,9,paper);
  }
  if(arsenal?.naturalWidth&&['chargeAim','impactAim','barrageAim','spinAim','flankAim'].includes(action)){
   g.save();g.imageSmoothingEnabled=false;
   stamp(g,4,action==='flankAim'?2:f.chainLeg>0?1:0,0,-105,16+Math.round(2*u));g.restore();
  }
  if(recover){
   // Open exhaust valves vent upward while the engine is exposed.
   rect(g,-look*18-4,-54,8,2,ember);rect(g,-look*18-2,-54,4,1,paper);
   for(let i=0;i<4;i++){
    const v=((t*1.3+i/4)%1);
    g.globalAlpha=.73*(1-v);
    rect(g,-look*(26+6*v+i%2*3),-76-v*18,3+3*v,3, i%2?paper:'#b8c1b6');
   }
  }
  if(defeat){
   if(t<.65)debris(g,0,-25,Math.min(1,t/.65),13,ember);
   if(t>.15){
    for(let i=0;i<7;i++){
     const v=((t-.15)*.47+i/7)%1;
     g.globalAlpha=.44*(1-v);
     rect(g,-look*(11+v*13)+Math.sin(i*3+v*4)*4,-40-v*32,3+v*7,4+v*4,'#b9c5c3');
    }
   }
  }
  g.restore();
 }

 root.GVFinalBossArt={ground,entrance,hazards,actor,encounterActor,overhead,exhaust};
})(typeof globalThis!=='undefined'?globalThis:this);
