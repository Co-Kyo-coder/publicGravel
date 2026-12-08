(function(root){
'use strict';

const armor=32, exposedArmor=6;
const openingPattern=['charge','impact','barrage','spin','flank'];
const overdrivePattern=['doubleCharge','barrage','spin','flank','impact','charge'];
const defaultBounds={left:200,right:760,top:120,bottom:480};
const tau=Math.PI*2;
const clamp=(n,low,high)=>Math.min(high,Math.max(low,n));
const previousPositions=new WeakMap();

function create(x,y){
 return {
  kind:'暴躁铁皮',isBoss:true,heavy:true,x,y,r:25,blockWeight:3,look:1,
  hp:13000,max:13000,attack:48,def:armor,speed:62,ranged:false,attackPeriod:2.8,
  final:{phase:1,action:'ready',clock:0,time:0,duration:.30,step:0,
   bounds:defaultBounds,lane:null,marks:[],chainLeg:0,flankPass:0,flankTotal:0,hits:new Set(),
   barrage:null,shots:[],rotor:null,spinApproach:null,departure:null}
 };
}

// The shared damage path uses this floor before awarding a kill (also for DOT and summons).
function damageFloor(e){
 return e.final.phase===1||e.final.action==='shift'?e.max/2:0;
}

function enter(e,action,duration){
 const f=e.final;
 f.action=action;
 f.time=0;
 f.duration=duration;
 f.hits.clear();
 e.def=action==='recover'?exposedArmor:armor;
 e.moving=action==='charge'||action==='spinApproach'||action==='flankOut'||action==='flankTurn'||action==='flankRush';
}

function chargeLane(e,player,fits){
 const dx=player.x-e.x,dy=player.y-e.y,distance=Math.hypot(dx,dy);
 const aim=distance>.01?Math.atan2(dy,dx):e.look<0?Math.PI:0;
 const reach=Math.min(415,Math.max(135,distance+90));
 // If the player pins the nose against a wall, the machine can turn out along it.
 // Pick the smallest viable deviation before showing the lane, then keep it locked.
 let best=null,bestLength=-1;
 for(const offset of [0,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2,Math.PI]){
  const ux=Math.cos(aim+offset),uy=Math.sin(aim+offset);
  let travel=0;
  while(travel<reach){
   const next=Math.min(reach,travel+6);
   // Half a sampling step of clearance keeps the swept chassis off tile corners.
   if(!fits(e.x+ux*next,e.y+uy*next,e.r+3))break;
   travel=next;
  }
  if(travel>bestLength){
   bestLength=travel;
   best={x1:e.x,y1:e.y,x2:e.x+ux*travel,y2:e.y+uy*travel,r:22};
  }
  if(travel>=70)break;
 }
 return best;
}

function aimImpact(e,world){
 const f=e.final,p=world.player;
 f.marks=[{x:e.x,y:e.y,r:65}];
 const dx=p.x-e.x,dy=p.y-e.y,distance=Math.hypot(dx,dy);
 if(distance>45)f.marks.push({x:p.x,y:p.y,r:46});
 // Two side batteries bracket the snapshot, leaving an open axis of retreat.
 if(f.phase===2&&distance>1){
  for(const side of [-1,1]){
   const x=p.x+side*dy/distance*96,y=p.y-side*dx/distance*96;
   if(world.fits(x,y,1)&&Math.hypot(x-e.x,y-e.y)>65)f.marks.push({x,y,r:36});
  }
 }
 enter(e,'impactAim',f.phase===1?.68:.57);
}

function aimCharge(e,world,chainLeg){
 const f=e.final;
 f.lane=chargeLane(e,world.player,world.fits);
 if(f.lane.x1===f.lane.x2&&f.lane.y1===f.lane.y2){
  f.lane=null;
  f.chainLeg=0;
  aimImpact(e,world);
  return;
 }
 f.chainLeg=chainLeg;
 if(Math.abs(f.lane.x2-e.x)>1)e.look=f.lane.x2>e.x?1:-1;
 const windup=f.phase===1?.58:chainLeg===2?.45:.5;
 enter(e,'chargeAim',windup);
}

function aimBarrage(e,world){
 const f=e.final,aim=Math.atan2(world.player.y-e.y,world.player.x-e.x);
 const waves=f.phase===1?3:4,count=f.phase===1?20:24,sector=f.phase===1?1.04:.94;
 const volleys=[];
 for(let i=0;i<waves;i++){
  const gap=aim+(.78-i*.22)*(f.step%2?1:-1);
  const angles=[];
  for(let n=0;n<count;n++){
   const angle=gap+(n+.5*(i%2))*tau/count;
   const offset=Math.atan2(Math.sin(angle-gap),Math.cos(angle-gap));
   if(Math.abs(offset)>sector/2)angles.push(angle);
  }
  volleys.push({gap,angles});
 }
 f.barrage={aim,wave:0,waves,gap:volleys[0].gap,sector,volleys,muzzle:30,
  interval:f.phase===1?.23:.19};
 enter(e,'barrageAim',f.phase===1?.68:.56);
}

function fireWave(e){
 const f=e.final,gun=f.barrage,volley=gun.volleys[gun.wave++];
 const speed=f.phase===1?175:205;
 for(const angle of volley.angles){
  const dx=Math.cos(angle),dy=Math.sin(angle);
  f.shots.push({enemy:true,x:e.x+dx*gun.muzzle,y:e.y+dy*gun.muzzle,vx:dx*speed,vy:dy*speed,r:5,life:3.8});
 }
 gun.gap=gun.volleys[gun.wave]?.gap??volley.gap;
}

function aimSpin(e,world){
 const f=e.final,first=f.phase===1;
 const arms=first?2:4,spacing=tau/arms,halfSector=spacing/2;
 const armOffsets=Array.from({length:arms},(_,i)=>i*spacing);
 // Open a gap toward the player's position when the warning first appears.
 const start=Math.atan2(world.player.y-e.y,world.player.x-e.x)+halfSector;
 f.rotor={armOffsets,halfSector,start,angle:start,dir:f.step%2?1:-1,length:first?310:318,hub:29,
  coreRadius:38,shaftRadius:first?8:9,headRadius:first?16:18,
  period:first?7.2:6.4,turns:first?1.5:2,nextHit:new Map()};
 enter(e,'spinAim',first?1.55:1.40);
}

function approachForSpin(e,world){
 const f=e.final,b=f.bounds;
 const x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;
 f.spinApproach={x1:e.x,y1:e.y,x2:x,y2:y};
 const distance=Math.hypot(x-e.x,y-e.y);
 if(distance<.01){aimSpin(e,world);return;}
 if(Math.abs(x-e.x)>1)e.look=x>e.x?1:-1;
 enter(e,'spinApproach',distance/295);
}

function stageFlank(e){
 const f=e.final,b=f.bounds,fromLeft=e.x<(b.left+b.right)/2;
 const outside=fromLeft?b.left-84:b.right+84;
 f.flankTotal=f.phase===1?2:3;
 f.flankPass=1;
 f.departure={x1:e.x,y1:e.y,x2:outside,y2:e.y};
 enter(e,'flankOut',Math.max(.28,Math.abs(outside-e.x)/730));
 e.look=fromLeft?-1:1;
}

const sideTrackSpeed=920;
function flankTargetY(f,player){
 const margin=(f.phase===1?53:60)+4;
 return clamp(player.y,f.bounds.top+margin,f.bounds.bottom-margin);
}

function turnOutside(e,world){
 const f=e.final,y=flankTargetY(f,world.player);
 f.lane=null;
 f.departure={x1:e.x,y1:e.y,x2:e.x,y2:y};
 e.look=e.x<f.bounds.left?1:-1;
 enter(e,'flankTurn',Math.max(.22,Math.abs(y-e.y)/sideTrackSpeed));
}

function lockFlank(e,world){
 const f=e.final,b=f.bounds,y=flankTargetY(f,world.player);
 const distance=Math.abs(y-e.y);
 if(distance>1e-6){
  // A runner who changes lanes during the turnaround must still be reached
  // along the outside service road before the next warning can lock.
  f.duration+=distance/sideTrackSpeed;
  return;
 }
 const fromLeft=e.x<b.left,last=f.flankPass===f.flankTotal;
 const endX=last?(fromLeft?b.right-e.r-16:b.left+e.r+16):(fromLeft?b.right+84:b.left-84);
 e.y=y;
 f.lane={x1:e.x,y1:y,x2:endX,y2:y,r:f.phase===1?53:60};
 enter(e,'flankAim',f.phase===1?.71:.62);
}

function beginAttack(e,world){
 const f=e.final;
 const pattern=f.phase===1?openingPattern:overdrivePattern;
 const choice=pattern[f.step++%pattern.length];
 f.marks=[];
 f.barrage=null;f.rotor=null;f.spinApproach=null;f.departure=null;
 f.lane=null;
 f.chainLeg=0;
 if(choice==='impact')aimImpact(e,world);
 else if(choice==='barrage')aimBarrage(e,world);
 else if(choice==='spin')approachForSpin(e,world);
 else if(choice==='flank')stageFlank(e);
 else aimCharge(e,world,choice==='doubleCharge'?1:0);
}

function travelPoint(lane,t){
 return {x:lane.x1+(lane.x2-lane.x1)*t,y:lane.y1+(lane.y2-lane.y1)*t};
}

function contact(tr,from,to,r,t0,t1){
 // Intersect relative motion with the combined hit radii. Choose the first
 // contact along the path so a summon can physically intercept a rivet.
 const x=from.x-tr.x-tr.dx*t0,y=from.y-tr.y-tr.dy*t0;
 const dx=to.x-from.x-tr.dx*(t1-t0),dy=to.y-from.y-tr.dy*(t1-t0);
 const radius=r+tr.r,c=x*x+y*y-radius*radius;
 if(c<=0)return 0;
 const a=dx*dx+dy*dy,b=x*dx+y*dy,d=b*b-a*c;
 if(a<1e-10||b>=0||d<0)return Infinity;
 const t=(-b-Math.sqrt(d))/a;
 return t<=1?t:Infinity;
}

function sweep(e,world,to,t0,t1){
 const f=e.final,lane=f.lane;
 const from={x:e.x,y:e.y},end=travelPoint(lane,to);
 e.x=end.x;e.y=end.y;
 for(const tr of world.tracks){
  if(world.player.hp<=0)return;
  const unit=tr.unit;
  if(unit.hp<=0||f.hits.has(unit)||contact(tr,from,end,lane.r,t0,t1)===Infinity)continue;
  f.hits.add(unit);
  world.hit(unit,f.action==='flankRush'?1.12:1);
 }
}

function advanceShots(e,world,dt,t0,t1){
 const f=e.final,b=f.bounds;
 f.shots=f.shots.filter(shot=>{
  if(world.player.hp<=0)return false;
  const fly=Math.min(shot.life,dt);
  const end={x:shot.x+shot.vx*fly,y:shot.y+shot.vy*fly};
  let first=Infinity,victim=null;
  for(const tr of world.tracks){
   if(tr.unit.hp<=0)continue;
   const t=contact(tr,shot,end,shot.r,t0,t0+(t1-t0)*fly/dt);
   if(t<first){first=t;victim=tr.unit;}
  }
  if(victim){world.hit(victim,.42);return false;}
  shot.x=end.x;shot.y=end.y;shot.life-=fly;
  return shot.life>0&&shot.x>=b.left-shot.r&&shot.x<=b.right+shot.r&&
   shot.y>=b.top-shot.r&&shot.y<=b.bottom+shot.r;
 });
}

function armCrosses(rotor,x,y,r,start,end){
 const dist=Math.hypot(x,y),direction=Math.atan2(y,x);
 if(dist<=rotor.coreRadius+r)return true;
 const sweep=Math.abs(end-start),dir=rotor.dir;
 for(const offset of rotor.armOffsets){
  const a=start+offset,b=end+offset;
  const angle=((direction-a)*dir%tau+tau)%tau;
  if(angle<=sweep){
   if(Math.abs(dist-clamp(dist,rotor.hub,rotor.length))<=r+rotor.shaftRadius||
      Math.abs(dist-rotor.length)<=r+rotor.headRadius)return true;
  }else{
   for(const stop of [a,b]){
    const ux=Math.cos(stop),uy=Math.sin(stop);
    const along=clamp(x*ux+y*uy,rotor.hub,rotor.length);
    if(Math.hypot(x-ux*along,y-uy*along)<=r+rotor.shaftRadius||
       Math.hypot(x-ux*rotor.length,y-uy*rotor.length)<=r+rotor.headRadius)return true;
   }
  }
 }
 return false;
}

function sweepRotor(e,world,t0,t1,startTime){
 const f=e.final,rotor=f.rotor,from=rotor.angle;
 rotor.angle=rotor.start+rotor.dir*tau*f.time/rotor.period;
 const elapsed=f.time-startTime;
 for(const tr of world.tracks){
  if(world.player.hp<=0)return;
  if(tr.unit.hp<=0||f.time<(rotor.nextHit.get(tr.unit)??0))continue;
  const travel=Math.hypot(tr.dx,tr.dy)*(t1-t0);
  // Bound both movement error and hit timing on long frames. The next passing
  // arm can strike again; a single crossing gets a short contact grace period.
  const segments=Math.max(1,Math.ceil(travel/2),Math.ceil(elapsed/.1));
  for(let i=0;i<segments;i++){
   const at=startTime+elapsed*(i+1)/segments;
   if(at<(rotor.nextHit.get(tr.unit)??0))continue;
   const fraction=t0+(t1-t0)*(i+.5)/segments;
   const x=tr.x+tr.dx*fraction-e.x,y=tr.y+tr.dy*fraction-e.y;
   const step=(rotor.angle-from)/segments;
   if(!armCrosses(rotor,x,y,tr.r+travel/(2*segments),from+step*i,from+step*(i+1)))continue;
   rotor.nextHit.set(tr.unit,at+1.1);world.hit(tr.unit,.82);
   if(tr.unit.hp<=0||world.player.hp<=0)break;
  }
 }
}

function detonate(e,world){
 for(const unit of world.friends){
  if(world.player.hp<=0)return;
  if(unit.hp<=0)continue;
  if(e.final.marks.some(m=>Math.hypot(unit.x-m.x,unit.y-m.y)<=m.r+(unit.r??12))){
   world.hit(unit,.85);
  }
 }
}

function recover(e,duration){
 e.final.chainLeg=0;
 e.final.flankPass=e.final.flankTotal=0;
 e.final.lane=null;
 e.final.departure=null;
 e.final.rotor=null;
 e.final.spinApproach=null;
 enter(e,'recover',duration);
}

function restoreToFloor(e,bounds){
 e.x=clamp(e.x,bounds.left+e.r+1,bounds.right-e.r-1);
 e.y=clamp(e.y,bounds.top+e.r+1,bounds.bottom-e.r-1);
 e.transit=false;
}

function cancel(e,world){
 const f=e.final;
 if(f.departure||e.transit)restoreToFloor(e,world?.bounds??f.bounds);
 f.lane=null;f.departure=null;f.rotor=null;f.spinApproach=null;f.barrage=null;f.marks=[];f.shots=[];
 f.chainLeg=0;f.flankPass=f.flankTotal=0;f.hits.clear();
 if(f.action!=='defeat')enter(e,'ready',.30);
 e.moving=false;
 previousPositions.delete(e);
}

function advanceAction(e,world){
 const f=e.final;
 switch(f.action){
  case 'ready':
  case 'shift':
   beginAttack(e,world);
   break;
  case 'recover':
   if(f.chainLeg===1)aimCharge(e,world,2);
   else beginAttack(e,world);
   break;
  case 'chargeAim': {
   const lane=f.lane,length=Math.hypot(lane.x2-lane.x1,lane.y2-lane.y1);
   enter(e,'charge',Math.max(.13,length/(f.phase===1?915:1080)));
   break;
  }
  case 'charge':
   if(f.chainLeg===1){
    // Brake in place. Lock the return run only after the player can reposition.
    enter(e,'recover',.28);
   }else{
    f.chainLeg=0;
    enter(e,'recover',f.phase===1?.76:.65);
   }
   break;
  case 'impactAim':
   enter(e,'impact',.24);
   detonate(e,world);
   break;
  case 'impact':
   recover(e,f.phase===1?.65:.54);
   break;
  case 'barrageAim':
   enter(e,'barrage',(f.barrage.waves-1)*f.barrage.interval+.12);
   fireWave(e);
   break;
  case 'barrage':
   recover(e,.55);
   break;
  case 'spinApproach':
   aimSpin(e,world);
   break;
  case 'spinAim':
   enter(e,'spin',f.rotor.turns*f.rotor.period);
   break;
  case 'spin': {
   const rotor=f.rotor;
   recover(e,f.phase===1?.78:.64);
   rotor.retract=true;rotor.nextHit.clear();
   f.rotor=rotor;
   break;
  }
  case 'flankOut':
   turnOutside(e,world);
   break;
  case 'flankTurn':
   lockFlank(e,world);
   break;
  case 'flankAim':
   enter(e,'flankRush',Math.abs(f.lane.x2-f.lane.x1)/(f.phase===1?1020:1230));
   break;
  case 'flankRush':
   if(f.flankPass<f.flankTotal){
    f.flankPass++;
    turnOutside(e,world);
   }else{
    e.transit=false;
    f.flankPass=f.flankTotal=0;
    enter(e,'recover',f.phase===1?.84:.70);
   }
   break;
 }
}

function update(e,dt,context){
 if(e.hp<=0||context.player.hp<=0){cancel(e,context);return;}
 if(dt<=0)return;
 const f=e.final;
 f.bounds=context.bounds??defaultBounds;
 if(f.phase===1&&e.hp<=e.max/2){
  cancel(e,context);
  f.phase=2;f.step=0;
  enter(e,'shift',1.35);
 }
 const prior=previousPositions.get(e)??new Map(),next=new Map();
 const tracks=context.friends.map(unit=>{
  const last=prior.get(unit)??unit;
  next.set(unit,{x:unit.x,y:unit.y});
  return {unit,x:last.x,y:last.y,dx:unit.x-last.x,dy:unit.y-last.y,r:unit.r??12};
 });
 previousPositions.set(e,next);
 const world={...context,tracks};
 // Wind can push the chassis away from a locked lane. Abort instead of
 // pulling it back to the point where the route expected it to be.
 if(['chargeAim','charge','flankOut','flankRush'].includes(f.action)){
  const lane=f.action==='flankOut'?f.departure:f.lane;
  const expected=travelPoint(lane,f.action==='chargeAim'?0:f.time/f.duration);
  if(Math.hypot(e.x-expected.x,e.y-expected.y)>1){
   if(f.departure)restoreToFloor(e,f.bounds);
   recover(e,.72);
  }
 }
 if(f.spinApproach){
  const route=f.spinApproach;
  const expected=travelPoint(route,f.action==='spinApproach'?f.time/f.duration:1);
  if(Math.hypot(e.x-expected.x,e.y-expected.y)>1)recover(e,.72);
 }
 const motion=Math.max(0,world.movement??1);
 if(f.action!=='shift'&&e.status?.panic>0&&!e.transit){
  if(f.departure)restoreToFloor(e,f.bounds);
  if(f.action!=='recover'||f.chainLeg)recover(e,.72);
  const dx=Math.cos(e.status.angle)*e.speed*dt*motion;
  const dy=Math.sin(e.status.angle)*e.speed*dt*motion;
  const oldX=e.x,oldY=e.y;
  world.move?.(dx,dy);
  e.moving=e.x!==oldX||e.y!==oldY;
  if(e.x!==oldX)e.look=e.x>oldX?1:-1;
  if(f.shots.length)advanceShots(e,world,dt,0,1);
  if(world.player.hp<=0)cancel(e,world);
  return;
 }
 const rooted=e.status?.sandSlow>=1&&!(e.status.freeze>0||e.status.stun>0);
 let remaining=dt;
 while(remaining>1e-8&&world.player.hp>0){
  const t0=1-remaining/dt;
  // Once the machine has left the floor, finish the pass far enough to become
  // reachable before honoring movement locks again.
  const offstage=f.departure&&!world.fits(e.x,e.y,e.r);
  if(f.action!=='shift'&&!motion&&!rooted&&!offstage){
   if(f.shots.length)advanceShots(e,world,remaining,t0,1);
   break;
  }
  if(rooted&&!offstage&&['charge','spinApproach','flankOut','flankRush'].includes(f.action))recover(e,.72);
  e.moving=f.action==='charge'||f.action==='spinApproach'||f.action==='flankOut'||f.action==='flankTurn'||f.action==='flankRush';
  const speed=e.moving&&!offstage?motion:1;
  // Split at every muzzle event, so an emitted round advances only for the
  // remainder of that interval, including on a slow frame or a paused caster.
  const gun=f.barrage;
  const nextWave=f.action==='barrage'&&gun.wave<gun.waves?gun.wave*gun.interval:Infinity;
  let stop=Math.min(f.duration,nextWave);
  if(offstage&&f.action==='flankRush'){
   // Honor a freeze/root the instant the whole chassis is back on playable
   // floor, even when one long frame spans both the exterior and interior.
   const lane=f.lane,dx=lane.x2-lane.x1;
   const edge=dx>0?f.bounds.left+e.r+1:f.bounds.right-e.r-1;
   const reentry=(edge-lane.x1)/dx*f.duration;
   if(reentry>f.time+1e-8)stop=Math.min(stop,reentry);
  }
  const step=Math.min(remaining,(stop-f.time)/speed);
  const t1=t0+step/dt;
  const startTime=f.time;
  f.clock+=step*speed;
  f.time=Math.min(stop,f.time+step*speed);
  if(step>0&&f.shots.length)advanceShots(e,world,step,t0,t1);
  if(world.player.hp<=0)break;
  if(f.action==='charge'||f.action==='flankRush')sweep(e,world,f.time/f.duration,t0,t1);
  if(f.action==='spin')sweepRotor(e,world,t0,t1,startTime);
  if(f.action==='spinApproach')Object.assign(e,travelPoint(f.spinApproach,f.time/f.duration));
  if(f.action==='flankOut')Object.assign(e,travelPoint(f.departure,f.time/f.duration));
  if(f.action==='flankTurn'){
   f.departure.y2=flankTargetY(f,world.player);
   const travel=sideTrackSpeed*step;
   e.y+=clamp(f.departure.y2-e.y,-travel,travel);
  }
  if(f.action==='flankOut'||f.action==='flankRush')e.transit=e.x<f.bounds.left||e.x>f.bounds.right;
  remaining-=step;
  if(nextWave-f.time<1e-8)fireWave(e);
  if(f.duration-f.time<1e-8&&world.player.hp>0)advanceAction(e,world);
 }
 if(world.player.hp<=0)cancel(e,world);
}

const api={create,update,damageFloor,cancel};
if(typeof module!=='undefined')module.exports=api;
root.GVFinalBoss=api;
})(globalThis);
