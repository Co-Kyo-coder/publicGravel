(function(root){
const freezeDuration=1.2,windInterval=7,coldSlow=.35;
const descriptions={
 萨尔贡:sargonDescriptions(0),
 谢拉格:kjeragDescriptions(0,1),
 阿戈尔:['击杀回复 1 + 当前阿戈尔层数的 5% 生命并永久获得 1 层阿戈尔（本局）。','每层坚守增加 1 攻击；击杀获得 2 层，回复 2 + 当前阿戈尔层数的 10% 生命。'],
 叙拉古:['每场开始的前（3 + 层数）秒，攻速提高 80% ×（1 + 层数）。','攻击施加恐慌；迟钝、眩晕、寒冷、冻结或恐慌的敌人每秒流失 6 ×（1 + 层数）生命。'],
 卡米西尔:kazimierzDescriptions(0),
 乌萨斯:['击杀获得 1 层战内乌萨斯；每层提供 1 层临时坚守、精准、灵巧和聚合。','每次击杀召唤（1 + 当前层数）个敌方幽灵；幽灵不主动攻击，被我方击中立即爆炸，对附近敌人造成 18 点伤害。'],
 伊比利亚:['命中施加持续 4 秒的法术伤害，每层每秒 4 点，上限为 2 + 核心层数。','每层使目标迟钝 8%；叠满向附近敌人扩散全部层数。'],
 莱塔尼亚:['击杀召唤小节。小节和乐部每秒流失自身最大生命值的 5%。召唤时，每个有效奥数层增加 1 点最大生命，每满 2 个有效层增加 1 点攻击。','召唤有 35% 概率变为乐部；每个存活乐部使攻速提高 20%。']
};
const names=Object.keys(descriptions);
function freshRoom(){return {time:0,dashBoostRemaining:0,sand:{elapsed:0,tiles:new Map(),waves:[]},wind:windInterval,rollPrecision:0,kills:0,allies:[]};}
function rank(p,n){return p.cores?.[n]||0;}
function layers(p,n){return (p.coreStacks?.[n]||0)+(n==='乌萨斯'?(p.battle?.kills||0):0);}
function strength(p,n){return rank(p,n)?1+layers(p,n):0;}
function pick(p,n){
 if(!names.includes(n)||rank(p,n)>=2)return false;
 p.cores[n]=rank(p,n)+1;
 return true;
}
function buffPower(stacks){
 // Preserve early equipment gains, then smoothly reduce each additional layer's contribution.
 return stacks<=24?stacks:24-72*Math.expm1(-(stacks-24)/72);
}
const weakenDuration=3;
function weakenPercent(p){return buffPower(p.buffs.奥数);}
function weakenedStatFactor(e){
 return e.status?.weaken>0?1-e.status.weakenPercent/100:1;
}
function enemyAttack(e){return e.attack*weakenedStatFactor(e);}
function enemyDefense(e){return e.def*weakenedStatFactor(e);}
function effective(p){
 const b={...p.buffs},u=layers(p,'乌萨斯');
 for(const n of ['坚守','精准','灵巧','聚合'])b[n]+=u;
 if(p.weapon==='天马之枪')for(const item of p.inventory)if(item==='天马之盔')b.精准+=10;
 b.精准+=p.battle?.rollPrecision||0;
 return b;
}
function haste(p){
 const b=p.battle;if(!b)return 1;
 const opening=strength(p,'叙拉古');
 return 1+(b.time<3+layers(p,'叙拉古')?.8*opening:0)+b.allies.filter(a=>a.kind==='乐部'&&a.hp>0).length*.2;
}
function rollPrecisionGain(stacks){return 1+Math.floor(stacks/10);}
function kazimierzDescriptions(stacks){
 return [
  `每次翻滚获得本场临时精准，基础 1 层，卡米西尔每满 10 层额外获得 1 层。当前每次 +${rollPrecisionGain(stacks)} 层，可叠加。`,
  '翻滚后无敌 0.6 秒，击杀有 30% 概率立即充满翻滚。'
 ];
}
function roll(p){
 const tier=rank(p,'卡米西尔');
 if(tier)p.battle.rollPrecision=(p.battle.rollPrecision||0)+rollPrecisionGain(layers(p,'卡米西尔'));
 return tier===2?.6:0;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function status(e){return e.status??={cold:0,freeze:0,stun:0,panic:0,slow:0,slowAmount:0,dot:0,stacks:0,bleedTick:0,dotTick:0};}
function movement(e){
 const s=e.status;if(!s)return 1;
 if(s.freeze>0||s.stun>0)return 0;
 return 1-Math.max(s.sandSlow||0,s.cold>0?coldSlow:0,s.slow>0?s.slowAmount:0,s.dot>0?s.poisonSlow||0:0);
}
function multiplier(p,e){
 const s=e.status;
 if(!rank(p,'谢拉格')||!(s?.cold>0||s?.freeze>0))return 1;
 return coldDamageMultiplier(layers(p,'谢拉格'));
}
function coldDamageMultiplier(stacks){return 1.25+.005*stacks;}
function coldChance(stacks){return Math.min(1,.3+.001*stacks);}
function coldTime(stacks){return 2+.02*stacks;}
function frozenTime(stacks){return freezeDuration+.01*stacks;}
function windImpactDamage(stacks){return 30+Math.floor(stacks/2);}
function statusDurationFactor(p){return p.inventory?.includes('驱逐者瓦斯')?2:1;}
function kjeragDescriptions(stacks,durationFactor){
 const fmt=value=>Number(value.toFixed(2));
 const cold=fmt(coldTime(stacks)*durationFactor),frozen=fmt(frozenTime(stacks)*durationFactor);
 const mult=coldDamageMultiplier(stacks),impact=windImpactDamage(stacks);
 return [
  `攻击命中有 ${fmt(coldChance(stacks)*100)}% 概率施加寒冷，持续 ${cold} 秒，移速降低 ${coldSlow*100}%。再次施加寒冷会冻结目标 ${frozen} 秒，解冻后恢复寒冷。对寒冷或冻结目标的伤害提高 ${fmt((mult-1)*100)}%。`,
  `每 ${windInterval} 秒，寒风会冻结所有敌人 ${frozen} 秒，并将其向随机方向吹动。撞墙造成 ${fmt(impact*mult)} 点伤害（基础 ${impact} 点，已计入冻结增伤）。`
 ];
}
function describe(p,name){
 if(name==='萨尔贡')return sargonDescriptions(layers(p,name));
 if(name==='谢拉格')return kjeragDescriptions(layers(p,name),statusDurationFactor(p));
 if(name==='卡米西尔')return kazimierzDescriptions(layers(p,name));
 return descriptions[name];
}
function freeze(s,duration){
 s.cold=0;s.freeze=s.freezeTotal=duration;
}
function applyCold(e,stacks=0){
 const s=status(e);
 if(s.freeze>0)return;
 if(s.cold>0)freeze(s,frozenTime(stacks));
 else s.cold=coldTime(stacks);
}
function hit(p,e,w){
 const s=status(e);
 const percent=weakenPercent(p);
 if(percent>0){s.weaken=weakenDuration;s.weakenPercent=percent;}
 if(rank(p,'谢拉格')){
  const stacks=layers(p,'谢拉格');
  if(w.random()<coldChance(stacks))applyCold(e,stacks);
 }
 if(rank(p,'叙拉古')===2){
  if(s.panic<=0){s.angle=w.random()*Math.PI*2;s.turn=.35;}
  s.panic=1.5;
 }
 applyIberia(p,e,w);
}
function applyIberia(p,e,w){
 if(!rank(p,'伊比利亚'))return;
 const s=status(e);
 const cap=2+layers(p,'伊比利亚');
 s.dot=4;s.stacks=Math.min(cap,s.stacks+1);
 if(rank(p,'伊比利亚')===2){
  s.poisonSlow=Math.min(.8,.08*s.stacks);
  if(s.stacks===cap)for(const other of w.enemies){
   if(other===e||other.transit||other.hp<=0||distance(e,other)>92)continue;
   const o=status(other);o.dot=4;o.stacks=cap;o.poisonSlow=s.poisonSlow;
  }
 }
}
function kill(p,e,w){
 if(p.weapon==='圣铃'&&e.status?.freeze>0)p.coreStacks.谢拉格=layers(p,'谢拉格')+1;
 const b=p.battle,ag=rank(p,'阿戈尔');
 if(ag){const heal=ag===2?2+.1*layers(p,'阿戈尔'):1+.05*layers(p,'阿戈尔');p.coreStacks.阿戈尔=layers(p,'阿戈尔')+ag;p.hp=Math.min(w.max(),p.hp+heal);}
 if(rank(p,'卡米西尔')===2&&w.random()<.3)w.resetRoll();
 if(rank(p,'乌萨斯')){
  b.kills++;
  if(rank(p,'乌萨斯')===2){
   for(let i=0;i<strength(p,'乌萨斯');i++)w.enemies.push({kind:'幽灵',x:e.x,y:e.y,hp:1,max:1,def:0,r:6,blockWeight:1,speed:105});
  }
 }
 if(rank(p,'莱塔尼亚')){
  const band=rank(p,'莱塔尼亚')===2&&w.random()<.35,arc=buffPower(Math.max(0,p.buffs.奥数));
  const max=(band?60:48)+arc;
  b.allies.push({max,ranged:true,attackRange:52,blockWeight:band?2:1,kind:band?'乐部':'小节',x:e.x,y:e.y,hp:max,attack:8+Math.floor(arc/2),cd:0,r:6});
 }
}
function burst(a,w){
 if(a.hp<=0)return;
 const targets=[...w.enemies],pending=[a];
 a.hp=0;
 while(pending.length){
  const ghost=pending.pop();
  w.ghostBurst?.(ghost);
  for(const e of targets){
   if(e.hp<=0||distance(e,ghost)>=72)continue;
   if(e.kind==='幽灵'){e.hp=0;pending.push(e);}
   else w.damage(e,18,'幽爆',Math.atan2(e.y-ghost.y,e.x-ghost.x));
  }
 }
}
function sandStats(stacks){
 return {interval:Math.max(2,6-.2*stacks),slow:Math.min(65,25+2*stacks),damage:8+2*stacks};
}
function sargonDescriptions(stacks){
 const {interval,slow,damage}=sandStats(stacks);
 return [
  `每 ${Number(interval.toFixed(1))} 秒将周围 3 格半径内所有敌人脚下的地块变为流沙，本局内持续留在原地。流沙上的敌人迟钝，移速降低 ${slow}%。`,
  `流沙每秒向上下左右扩散一格，最多扩散两圈。在流沙上每停留 1 秒，敌人受到 ${damage} 点法术伤害。`
 ];
}
const sandDirections=[[1,0],[-1,0],[0,1],[0,-1]];
function addSandTile(sand,wave,w,x,y,at,front){
 const key=x+','+y;
 if(wave.seen.has(key)||!w.sandFloor(x,y))return;
 wave.seen.add(key);front.push({x,y});
 if(!sand.tiles.has(key))sand.tiles.set(key,{x,y,from:at});
}
function advanceSand(p,dt,w){
 const tier=rank(p,'萨尔贡');if(!tier)return;
 const sand=p.battle.sand,now=p.battle.time,size=w.tileSize;
 const {interval,slow,damage}=sandStats(layers(p,'萨尔贡'));
 sand.elapsed+=dt;
 if(sand.elapsed+1e-9>=interval){
  sand.elapsed%=interval;if(interval-sand.elapsed<1e-9)sand.elapsed=0;
  const at=now-sand.elapsed,wave={seen:new Set(),front:[],next:at+1,rings:2};
  for(const e of w.enemies){
   if(e.transit||e.hp<=0||distance(e,p)>3*size)continue;
   addSandTile(sand,wave,w,Math.floor(e.x/size),Math.floor(e.y/size),at,wave.front);
  }
  if(tier===2&&wave.front.length)sand.waves.push(wave);
 }
 for(const wave of sand.waves){
  while(wave.rings&&wave.next<=now+1e-9){
   const front=[];
   for(const tile of wave.front)for(const [dx,dy] of sandDirections)
    addSandTile(sand,wave,w,tile.x+dx,tile.y+dy,wave.next,front);
   wave.front=front;wave.rings--;wave.next++;
  }
 }
 sand.waves=sand.waves.filter(wave=>wave.rings&&wave.front.length);
 for(const e of [...w.enemies]){
  if(e.transit||e.hp<=0)continue;
  const tile=sand.tiles.get(Math.floor(e.x/size)+','+Math.floor(e.y/size));
  if(!tile&&!e.status?.sandSlow)continue;
  const s=status(e);
  s.sandSlow=tile?slow/100:0;
  if(tier===2&&tile){
   const exposure=Math.max(0,now-Math.max(tile.from,now-dt));
   s.sandTick=(s.sandTick||0)+exposure;
   while(s.sandTick+1e-9>=1&&e.hp>0){s.sandTick=Math.max(0,s.sandTick-1);w.damage(e,damage,'流沙');}
  }
  if(!s.sandSlow)s.sandTick=0;
 }
}
function advance(p,dt,w){
 const b=p.battle;b.time+=dt;
 const durationFactor=statusDurationFactor(p);
 const statusDt=dt/durationFactor;
 advanceSand(p,dt,w);
 if(rank(p,'谢拉格')===2&&(b.wind-=dt)<=0){
  b.wind+=windInterval;const angle=w.random()*Math.PI*2;
  const duration=frozenTime(layers(p,'谢拉格'));
  w.coldGust?.(angle,duration*durationFactor);
  for(const e of w.enemies){if(e.transit)continue;const s=status(e);freeze(s,duration);s.wind=angle;}
 }
 for(const e of w.enemies){
  const s=e.status;if(!s||e.transit||e.hp<=0)continue;
  if(s.freeze>0&&s.wind!==undefined){
   const t=Math.min(dt,s.freeze*durationFactor)*180,dx=Math.cos(s.wind)*t,dy=Math.sin(s.wind)*t,x=e.x,y=e.y;
   w.move(e,dx,dy);
   if(Math.hypot(e.x-x-dx,e.y-y-dy)>.01){w.damage(e,windImpactDamage(layers(p,'谢拉格')),'撞墙',s.wind);delete s.wind;}
  }
  if(s.panic>0&&(s.turn-=dt)<=0){s.angle=w.random()*Math.PI*2;s.turn=.35;}
  if(rank(p,'叙拉古')===2&&(movement(e)<1||s.panic>0)){
   s.bleedTick+=dt;if(s.bleedTick>=1){s.bleedTick-=1;w.damage(e,6*strength(p,'叙拉古'),'失血');}
  }else s.bleedTick=0;
  if(s.dot>0){
   s.dotTick+=dt;if(s.dotTick>=1){s.dotTick-=1;w.damage(e,4*s.stacks,'蚀');}
  }
  if(s.freeze>0){
   const remaining=s.freeze-statusDt;
   s.freeze=Math.max(0,remaining);
   if(remaining<=0){
    delete s.wind;
    s.cold=Math.max(0,coldTime(rank(p,'谢拉格')?layers(p,'谢拉格'):0)+remaining);
    w.shatter?.(e);
   }
  }else s.cold=Math.max(0,s.cold-statusDt);
  for(const k of ['stun','panic','slow','dot'])s[k]=Math.max(0,s[k]-statusDt);
  if(s.weaken>0)s.weaken=Math.max(0,s.weaken-statusDt);
  if(!s.dot){s.stacks=0;s.dotTick=0;}
 }
 advanceAllies(b,dt,w);
}
function advanceAllies(b,dt,w){
 for(const a of [...b.allies]){
  if(a.hp<=0)continue;
  a.hp=Math.max(0,a.hp-a.max*.05*dt);
  const actionTime=w.actionTime?w.actionTime(a,dt):dt;
  a.cd-=actionTime;
  if(a.hp<=0)continue;
  const target=w.attackTarget(a,w.enemies);
  if(target){
   if(a.ranged)w.roam(a,target,w.enemies,actionTime,52);
   if(a.cd<=0){w.damage(target,a.attack,a.kind,Math.atan2(target.y-a.y,target.x-a.x));a.cd=.85;}
  }else {
   const nearest=w.chaseTarget(a,w.enemies);
   if(!nearest)continue;
   const angle=w.direction(a,nearest);
   if(angle!==null)w.walk(a,Math.cos(angle)*actionTime*105,Math.sin(angle)*actionTime*105,w.enemies);
  }
 }
 b.allies=b.allies.filter(a=>a.hp>0);
}
const api={buffPower,weakenDuration,weakenPercent,statusDurationFactor,enemyAttack,enemyDefense,names,descriptions,describe,freezeDuration,applyCold,freshRoom,rank,layers,pick,effective,haste,roll,hit,applyIberia,kill,advance,advanceAllies,movement,multiplier,burst};
if(typeof module!=='undefined')module.exports=api;root.GVFactions=api;
})(globalThis);
