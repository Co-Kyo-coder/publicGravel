const createGameImage = typeof GVAssets === "undefined" ? () => new Image() : GVAssets.createImage;
const C=GV,canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),$=id=>document.getElementById(id);
let p,room=0,enemies=[],bullets=[],sparks=[],keys={},mouse={x:700,y:300,down:false},mode='title',last=0,shot=0,inv=0,dash=0,recharge=0,charges=1,secret=false,chest=false,cleared=false,offers=[],elapsed=0;
let coins=[], groundItems=[], enteringShop=false;
let fallenEnemies=[];
let bombDrones=[];
let healingDrones=[];
const healRadius=64,healFraction=.03;
const summonDuration=2, summonFrameTime=.14;
const bombRadius=46, droneLifetime=10, bombInterval=2;
let bossScene=null;
const bladeName='追猎者', kingdomRadius=82, fearInterval=3.6, fearWindup=.3;
const spikeAngles=[0,-Math.PI/12,Math.PI/12];
let kingdoms=[];
const kingdomMarkTime=.35, kingdomGrowTime=.85;
const shiftFadeTime=.32, shiftCollapseTime=.40;
function kingdomSize(zone){
 if(zone.collapse)return zone.collapse.radius*(1-transitionEase(0,shiftCollapseTime,elapsed-zone.collapse.start));
 const t=clamp((elapsed-zone.born-kingdomMarkTime)/kingdomGrowTime,0,1);
 return kingdomRadius*t*t*(3-2*t);
}
function containsUnit(zone,unit){
 const r=kingdomSize(zone);
 return r>0&&dist(unit,zone)<=r;
}
function inKingdom(unit){return kingdoms.some(zone=>containsUnit(zone,unit));}
function beginKingdomShift(e){
 const source=kingdoms.find(zone=>containsUnit(zone,e));
 if(!source){e.arrivedInKingdom=false;return false;}
 if(e.arrivedInKingdom)return false;
 source.collapse={start:elapsed+shiftFadeTime,radius:kingdomSize(source)};
 e.shiftSource=source;
 e.transit={born:source.collapse.start+shiftCollapseTime};
 e.warningTarget=null;e.warningPoint=null;e.lunge=null;
 return true;
}
function kingdomLanding(center,e){
 if(GVMap.fits(level,center.x,center.y,e.r))return center;
 for(let distance=4;distance<=kingdomRadius;distance+=4){
  for(let i=0;i<16;i++){
   const angle=i*Math.PI/8;
   const point={x:center.x+distance*Math.cos(angle),y:center.y+distance*Math.sin(angle)};
   if(GVMap.fits(level,point.x,point.y,e.r)&&GVMap.sight(level,center,point))return point;
  }
 }
 return e;
}
function finishKingdomShift(e){
 const dest=e.transit;
 if(elapsed<dest.born)return;
 if(dest.x===undefined){
  dest.x=p.x;dest.y=p.y;
  kingdoms.splice(kingdoms.indexOf(e.shiftSource),1,dest);
 }
 if(elapsed-dest.born<kingdomMarkTime+kingdomGrowTime)return;
 const landing=kingdomLanding(dest,e);
 e.x=landing.x;e.y=landing.y;e.shiftSource=null;e.transit=null;
 e.arrivedInKingdom=true;e.cd=Math.max(.65,e.cd);e.look=p.x<e.x?-1:1;
}
function bladeSkills(e,dt){
 if(e.cast){
  e.cast.left-=dt;
  if(e.cast.left>0)return true;
  if(e.cast.kind==='fear'){
   for(const offset of spikeAngles){
    const a=e.cast.angle+offset;
    bullets.push({enemy:true,spike:true,orbDistance:0,x:e.x,y:e.y,vx:420*Math.cos(a),vy:420*Math.sin(a),life:2.5,attack:factions.enemyAttack(e)});
   }
  }
  e.cast=null;
 }
 e.fearCd=Math.max(0,e.fearCd-dt);
 if(e.kingdomQueue.length){
  kingdoms.push({...e.kingdomQueue.shift(),born:elapsed});
  e.cast={kind:'kingdom',left:.64};
 }else if(beginKingdomShift(e))return true;
 else if(!e.fearCd&&GVMap.sight(level,e,p)){
  const angle=Math.atan2(p.y-e.y,p.x-e.x);
  e.cast={kind:'fear',left:fearWindup,angle,length:dist(e,p)};
  e.look=Math.cos(angle)<0?-1:1;
  e.fearCd=fearInterval;
 }else return false;
 e.warningTarget=null;e.warningPoint=null;e.lunge=null;
 return true;
}
function drawKingdom(zone){
 const age=elapsed-zone.born;
 if(age<0)return;
 ctx.save();ctx.translate(zone.x,zone.y);
 const radius=kingdomSize(zone);
 if(!zone.collapse&&radius<kingdomRadius){
  const inset=Math.round(12*(1-clamp(age/kingdomMarkTime,0,1)))+4;
  ctx.fillStyle='#321d36';ctx.fillRect(-3,-3,6,6);
  ctx.fillStyle='#ffc6ed';ctx.fillRect(-1,-1,2,2);
  for(let i=0;i<4;i++){ctx.fillRect(inset,-1,5,2);ctx.rotate(Math.PI/2);}
 }
 if(radius===0){ctx.restore();return;}
 ctx.fillStyle='rgba(27,16,38,.55)';ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.fill();
 if(bladeFX?.naturalWidth){
  ctx.imageSmoothingEnabled=false;
  for(let i=0;i<2;i++){
   ctx.rotate(i?-.42*age:.15*age);
   const r=radius*(i?.71+.04*Math.sin(age*2):1);
   ctx.globalAlpha=i?.43:.70;
   ctx.drawImage(bladeFX,0,0,64,64,-r,-r,2*r,2*r);
  }
 }
 ctx.restore();
}
let entryTime=null;
const entryImpact=.26, entryReveal=.50, entryLanding=1.14, entryDuration=1.40;
function entryJumpProgress(){
 return clamp((entryTime-entryReveal)/(entryLanding-entryReveal),0,1);
}
let bossBarClock=0;
let defeatedBoss=null;
let healthFragments=[];
const fragmentLife=.64;
const healthFrame=typeof Image==='undefined'?null:createGameImage();
if(healthFrame)healthFrame.src='assets/effects/health-frame.png';
const jesseltonSheet=typeof Image==='undefined'?null:createGameImage();
if(jesseltonSheet)jesseltonSheet.src='assets/actors/jesselton.png';
const transformBody=typeof Image==='undefined'?null:createGameImage();
if(transformBody)transformBody.src='assets/actors/jesselton-transform-poses.png';
const transformStones=typeof Image==='undefined'?null:createGameImage();
if(transformStones)transformStones.src='assets/actors/jesselton-stones.png';
let level=GVMap.generate();
const PIXELS=24,UNIT=40/PIXELS;
const rollDuration=.28;
let rollLanding;
const lanceDashHits=new Set();
const dashFlashDuration=.48;
let dashFlash=0;
let bodyFacing=1, rollFacing=1, walking=false, poseTime=0;
let facing=0,stick={x:0,y:0,id:null};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function modal(html,keepPreview=false){
 if(!keepPreview)$('loot-preview').hidden=true;
 $('panel').innerHTML=html;
 $('overlay').classList.remove('hidden');
 mouse.down=false;keys={};resetStick();
}
function close(){ $('overlay').classList.add('hidden');}
function say(s){$('message').textContent=s;}
const factions=C.factions;
function coreIcon(name,size){
 return `<img class="core-icon" src="assets/buffs/factions/${name}.png" width="${size}" height="${size}" alt="">`;
}
function coreSummary(){
 const active=Object.keys(p.cores).map(n=>`<span class="core-entry">${coreIcon(n,16)}${n} ${p.cores[n]===2?'Ⅱ':'Ⅰ'} · ${factions.layers(p,n)}层</span>`);
 const stored=Object.entries(p.coreStacks).filter(([name,count])=>count>0&&!p.cores[name]);
 return active.concat(stored.map(([name,count])=>`${name} · ${count}层`)).join('　');
}
const hallWeapons={
 萨尔贡:{weapon:C.pulseDevice.name,owned:'hasPulseDevice',talks:'pulseTalks',
  line:'修咖啡炉时多绕了一组线圈。给你，砾小姐。试的时候，把杯子放远一点。',
  effect:`每 ${C.pulseDevice.interval} 秒发射一次电流，基础伤害 ${C.pulseDevice.damage}。一次最多命中 ${C.pulseDevice.targets} 个敌人，每次弹跳保留 ${C.pulseDevice.retention*100}% 伤害。每个命中的目标停顿 ${C.pulseDevice.stunTime} 秒。装备时，每击杀一名站在流沙上的敌人，获得 1 层萨尔贡。`},
 谢拉格:{weapon:'圣铃',owned:'hasBell',talks:'bellTalks',
  line:'我是偷偷跑出来的，这个借给你，你不要告诉其他人呀',
  effect:'圣铃的环形冲击造成范围伤害，每个目标有 50% 概率受到寒冷。谢拉格核心独立判定，两者同时触发可直接冻结目标。用圣铃击杀冻结敌人可获得一层谢拉格。'},
 卡米西尔:{weapon:'天马之枪',owned:'hasLance',talks:'lanceTalks',
  line:'同为卡西米尔的骑士，希望此行这把银枪可以为你开辟道路。',
  effect:'天马之枪每 1.4 秒刺击一次，基础伤害 20。冲刺对沿途每个敌人造成一次基础 30 的伤害，每用冲刺击败一个敌人，获得 1 层卡米西尔。每顶天马之盔额外提供 10 层精准。'},
 乌萨斯:{weapon:C.ursusSword.name,owned:'hasUrsusSword',talks:'swordTalks',
  line:'从前列队时，我也佩着这把剑。拿去吧，砾。记得给自己留出挥剑的余地。',
  effect:`每 ${C.ursusSword.interval} 秒挥砍一次，基础伤害 ${C.ursusSword.damage}。每击碎一枚敌方子弹，获得 1 层战内乌萨斯。持剑清场时，每满 10 层乌萨斯获得 1 层本局永久乌萨斯。`},
 莱塔尼亚:{weapon:C.apprenticeStaff.name,owned:'hasStaff',talks:'staffTalks',
  line:'我第一次施术时，用的就是这一把。现在借给你。看，源石发光了！',
  effect:`每 ${C.apprenticeStaff.interval} 秒向 ${C.apprenticeStaff.range/GVMap.size} 格内的一个敌人施术，基础伤害 ${C.apprenticeStaff.damage}。持杖时每获得 1 层奥数，同时获得 1 层莱塔尼亚。商店中奥数法阵的抽取权重为平时的 ${C.apprenticeStaff.circleWeight} 倍。`},
 伊比利亚:{weapon:C.iberianKnife.name,owned:'hasIberianKnife',talks:'knifeTalks',
  line:'这把刀给你。刀刃上有药，出刀之后记得收手。',
  effect:`每 ${C.iberianKnife.interval} 秒挥砍一次，对前方 ${C.iberianKnife.arcDegrees}° 内的敌人各造成 ${C.iberianKnife.damage} 点基础伤害。持刀时，每有一个敌人死于伊比利亚的持续伤害，获得 1 层伊比利亚。`}
};
let hallSpeaker=null;
let cradleRanks={};
function cradleKey(animal){return 'gravels-vengeance.cradle.'+animal;}
function readCradleRank(animal){
 const rank=Number(window.localStorage.getItem(cradleKey(animal)));
 return Number.isInteger(rank)?clamp(rank,0,C.cradles[animal].prices.length):0;
}
function loadCradleRanks(){
 return Object.fromEntries(Object.keys(C.cradles).map(animal=>{
  try{return [animal,readCradleRank(animal)];}catch{return [animal,0];}
 }));
}
function setCradleRank(animal,rank){
 const old=cradleRanks[animal];
 if(level.departure&&animal==='cat')p.coins+=C.cradles.cat.value(rank)-C.cradles.cat.value(old);
 if(level.departure&&animal==='dog'){
  const delta=C.cradles.dog.value(rank)-C.cradles.dog.value(old);
  p.baseHealth+=delta;p.hp=clamp(p.hp+delta,1,C.stats(p).max);
 }
 cradleRanks[animal]=rank;
}
function showCradle(message=''){
 const animal=hallSpeaker.animal,cradle=C.cradles[animal],rank=cradleRanks[animal];
 const cost=cradle.prices[rank],full=rank===cradle.prices.length;
 const effect=cradle.value
  ?cradle.stat+' '+cradle.value(rank)+(full?'':' → '+cradle.value(rank+1))
  :'每个商店第一次刷新免费，休息舱内的商店也生效。';
 const timing=animal==='serpent'||full?'':level.departure?'本次出发即可享受加成。':'从下一局出发时生效。';
 const upgrade=full?'':`<button class="hall-accept" onclick="upgradeCradle(${rank})" ${p.coins<cost?'disabled':''}>升级 · ${cost} 金币</button>`;
 $('overlay').classList.add('hall-dialogue');
 modal(`<div class="hall-speaker"><img class="cradle-portrait" src="assets/maps/lounge/cradle-${animal}.png" alt=""><div><h2>${cradle.name}</h2><p class="cradle-inscription">「${cradle.line}」</p></div></div>
  <div class="hall-effect"><b>${full?'已满级':'永久升级'} · ${rank} / ${cradle.prices.length}</b><p>${effect}</p>${timing?'<p>'+timing+'</p>':''}
  ${full?'':'<p>持有 '+p.coins+' 金币'+(p.coins<cost?' · 还差 '+(cost-p.coins)+' 金币':'')+'</p>'}
  ${message?'<p role="status">'+message+'</p>':''}</div>
  <div class="hall-actions">${upgrade}<button onclick="closeHallDialogue()">离开</button></div>`);
 $('panel').querySelector?.('button:not(:disabled)')?.focus();
}
function inspectCradle(station){
 if(mode!=='hall')return;
 hallSpeaker=station;mode='dialogue';walking=false;
 try{
  setCradleRank(station.animal,readCradleRank(station.animal));hud();
 }catch{showCradle('浏览器存储不可用，请允许本地存储后重试。');return;}
 showCradle();
}
function upgradeCradle(expectedRank){
 if(mode!=='dialogue'||hallSpeaker?.kind!=='cradle')return;
 const animal=hallSpeaker.animal,cost=C.cradles[animal].prices[expectedRank];
 if(cost===undefined||cradleRanks[animal]!==expectedRank)return;
 try{
  const saved=readCradleRank(animal);
  if(saved!==expectedRank){
   setCradleRank(animal,saved);hud();showCradle('已同步浏览器中的等级。');return;
  }
  if(p.coins<cost){showCradle();return;}
  window.localStorage.setItem(cradleKey(animal),String(saved+1));
 }catch{showCradle('升级未保存，请允许浏览器使用本地存储后重试。');return;}
 p.coins-=cost;setCradleRank(animal,expectedRank+1);hud();showCradle('升级已保存。');
}
function talkToDelegate(station){
 if(mode!=='hall')return;
 speechHudRects=null;hallSpeaker=station;mode='dialogue';walking=false;
 const {name,role}=station,rank=factions.rank(p,name),gift=hallWeapons[name];
 let line=station.line,weaponAction='',weaponInfo='';
 if(gift&&rank>0){
  if(!p[gift.owned]){
   p[gift.talks]=(p[gift.talks]||0)+1;
   if(p[gift.talks]>=3){
    p[gift.owned]=true;p.weapon=gift.weapon;captureRunEvent('weapon_equipped');line=gift.line;
    hallSpeaker={...station,line};hud();
   }
  }
  if(p[gift.owned]){
   const other=p.weapon===gift.weapon?'双刀':gift.weapon;
   weaponAction='<button onclick="switchHallWeapon()">换用'+other+'</button>';
   weaponInfo='<p>当前武器 · '+p.weapon+'　｜　'+gift.effect+'</p>';
  }
 }
 const canPick=!level.selectedCore&&rank<2;
 const offeredRank=level.selectedCore===name?rank:Math.min(rank+1,2);
 const status=(offeredRank===1?'一阶核心':'二阶核心')+(rank===offeredRank?' · 已持有':'');
 const effect=factions.describe(p,name)[offeredRank-1];
 const action=rank?'进阶至二阶':'接受核心';
 const chosen=level.selectedCore?'本次已选择'+level.selectedCore+'核心。':'';
 $('overlay').classList.add('hall-dialogue');
 modal(`<div class="hall-speaker">${coreIcon(name,40)}<div><small>${role}</small><h2>${name}</h2></div></div>
  <p class="hall-line">「${line}」</p><div class="hall-effect"><b>${status}</b><p>${effect}</p>${chosen?'<p>'+chosen+'</p>':''}</div>
  ${weaponInfo}
  <div class="hall-actions">${weaponAction}${canPick?'<button class="hall-accept" onclick="confirmHallCore()">'+action+'</button>':''}<button onclick="closeHallDialogue()">${canPick?'再看看':'告别'}</button></div>`);
 $('panel').querySelector?.('button')?.focus();
}
function switchHallWeapon(){
 const gift=hallWeapons[hallSpeaker?.name];
 if(mode!=='dialogue'||!gift||!p[gift.owned]||!factions.rank(p,hallSpeaker.name))return;
 p.weapon=p.weapon===gift.weapon?'双刀':gift.weapon;captureRunEvent('weapon_equipped');
 closeHallDialogue();hud();say('已装备'+p.weapon);
}
function closeHallDialogue(){
 if(mode!=='dialogue')return;
 speechHudRects=null;hallSpeaker=null;mode='hall';shopFocus=null;
 $('overlay').classList.remove('hall-dialogue');close();updateShopPrompt();
 canvas.focus?.({preventScroll:true});
}
function confirmHallCore(){
 if(mode!=='dialogue'||hallSpeaker?.kind!=='core'||level.selectedCore)return;
 const name=hallSpeaker.name;
 if(!factions.pick(p,name))return;
 const gift=hallWeapons[name];
 if(gift&&factions.rank(p,name)===1)p[gift.talks]=1;
 level.selectedCore=name;
 captureRunEvent('core_selected',{core:name});
 closeHallDialogue();hud();
 say(`已${factions.rank(p,name)===2?'进阶':'获得'}${name}核心 · 可继续休整，或从北侧舱门离开`);
}
function playRouteStory(chapter,onFinish){
 mode='story';keys={};resetStick();close();$('loot-preview').hidden=true;
 GVStory.play(chapter,()=>{last=0;captureRunEvent('story_finished',{chapter});onFinish();});
}
let analyticsRunId=null,runSequence=0,phaseStarted=0,pauseStarted=null,pausedMs=0;
function beginTimedPhase(){
 phaseStarted=Date.now();pauseStarted=null;pausedMs=0;
}
function phaseTimes(){
 const now=Date.now(),paused=pausedMs+(pauseStarted===null?0:now-pauseStarted);
 return {phase_elapsed_ms:now-phaseStarted,paused_ms:paused};
}
function captureRunEvent(event,properties={}){
 if(!analyticsRunId)return;
 GVTelemetry.record(event,{run_id:analyticsRunId,event_sequence:++runSequence,stage_number:room,
  screen:mode,weapon:p?.weapon,...phaseTimes(),...properties});
 if(event==='run_ended')analyticsRunId=null;
}
window.addEventListener('pagehide',event=>{
 if(!event.persisted)captureRunEvent('run_ended',{outcome:'unknown',reason:'page_left'});
});
function quitRun(){
 if(mode!=='pause'||!window.confirm('结束本局并返回标题？'))return;
 captureRunEvent('run_ended',{outcome:'quit',reason:'confirmed_exit'});
 window.location.reload();
}
function captureStageEntry(){
 if(!analyticsRunId)return;
 const items={};
 for(const name of p.inventory)items[name]=(items[name]||0)+1;
 const ownedWeapons=['双刀',...Object.values(hallWeapons).filter(gift=>p[gift.owned]).map(gift=>gift.weapon)];
 captureRunEvent('stage_entered',{
  chapter:floorNames[currentFloor()-1],stage:currentFloor()+'-'+localRoom(),
  buffs:p.buffs,effective_buffs:factions.effective(p),core_ranks:p.cores,core_stacks:p.coreStacks,
  items,weapon:p.weapon,owned_weapons:ownedWeapons
 });
}
function start(firstRoom,enhanced=false){
 if(typeof GVAssets!=="undefined"&&!GVAssets.ready)return;
 ending=null;
 const opening=firstRoom===undefined;
 firstRoom??=1;
 cradleRanks=loadCradleRanks();
 lineCounts={};entryTime=null;bossScene=null;fallenEnemies=[];p=C.player(cradleRanks);
 $('boss-intro').hidden=true;
 if(enhanced){
  for(const name of C.names)p.buffs[name]=30;
  p.hp=C.stats(p).max;
 }
 room=firstRoom-1;elapsed=0;enemies=[];coins=[];groundItems=[];sparks=[];bullets=[];p.x=110;p.y=300;
 analyticsRunId=opening&&typeof GVTelemetry!=='undefined'&&window.location?.protocol==='https:'&&typeof fetch==='function'
  ?window.crypto?.randomUUID?.():null;
 runSequence=0;beginTimedPhase();
 captureRunEvent('run_started');
 const departure=()=>enterHall(true);
 if(opening)playRouteStory(0,departure);else departure();
}
const roomsPerFloor=6;
const floorNames=['监狱','冰原','伦蒂尼姆'];
const floorThemes=['prison','snowfield','londinium'];
const totalRooms=roomsPerFloor*floorNames.length;
// Fixed encounter budgets calibrated from full-health-clear entry medians.
// Each row is neutral HP, attack and defense; roster factors describe combat roles.
const stageBudgets=[
 [36,4,1.5],[38,4.5,2],[44,6,2.1],[50,7.2,2.35],[55,8,3],[55,8,3],
 [63,12,5],[81,16,6],[102,22,8],[129,30,10],[190,48,12],[184,43,14],
 [168,24,9],[235,31,11],[297,40,14],[368,52,17],[450,65,20],[496,71,24]
];
function localRoom(){return (room-1)%roomsPerFloor+1;}
let roomEnteredAt=0;
function next(){
 if(!inMarket())return;
 captureRunEvent('selection_finished',{area:mode,selected_core:level.selectedCore||null});
 enterRoom();
}
function onLinkStart(){} // Reserved for link effects.
function enterRoom(){
 setShopControls(false);
 blockPairs=[];coins=[];groundItems=[];$('loot-preview').hidden=true;
 enteringShop=false;$('coin-flights').innerHTML='';
 if(p.weapon==='双刀')C.add(p,'不屈',11);
 if(room===totalRooms){enterEnding();return;}
 room++;
 const theme=floorThemes[currentFloor()-1];
 const arena=localRoom()===roomsPerFloor&&theme!=='snowfield';
 level=arena?(theme==='londinium'?GVMap.royalAvenue():GVMap.prisonArena(theme)):GVMap.generate(Math.random,theme);
 prepareCombat();
 mode='entry';entryTime=0;p.x=level.entry.x;p.y=level.entry.wallY+24;
 secret=!arena;
 spawnEncounter(localRoom()===roomsPerFloor);
 beginTimedPhase();captureStageEntry();
 say('');close();hud();
}
function prepareCombat(){
 delete p.decayTicks;delete p.decayNext;delete p.slamUntil;
 p.battle=factions.freshRoom();p.hp=Math.min(p.hp,C.stats(p).max);bossScene=null;
 facing=0;bodyFacing=1;walking=false;poseTime=0;bellSwungAt=-Infinity;staffCastAt=-Infinity;pulseFiredAt=-Infinity;
 bladeSwing=null;lance.stabbedAt=-Infinity;lance.wake=null;lanceDashHits.clear();daggers.reset();keys={};resetStick();
 enemies=[];bullets=[];sparks=[];fallenEnemies=[];bombDrones=[];kingdoms=[];healingDrones=[];healthFragments=[];
 blockPairs=[];defeatedBoss=null;$('boss-intro').hidden=true;
 shot=inv=dash=recharge=dashFlash=0;
 charges=C.stats(p).charges;chest=false;cleared=false;roomEnteredAt=elapsed;
}
function advanceEntry(dt){
 entryTime=Math.min(entryDuration,entryTime+dt);
 const {wallY,landY}=level.entry;
 const t=entryJumpProgress();
 p.y=landY+(wallY+24-landY)*(1-t)**1.7;
 if(entryTime<entryDuration)return;
 entryTime=null;mode='play';
 if(bossScene)drawBossIntro();
 const suffix=localRoom()===roomsPerFloor?' / '+bossScene.enemy.kind:'';
 say(`${floorNames[currentFloor()-1]} · 第 ${localRoom()} 关${suffix}。击败所有敌人。`);
}
const gravelFrame=64, prisonerFrame=64, strongPrisonerFrame=85, jesseltonFrame=107, jesseltonFoot=100;
const prisonHpFactor={'普通囚犯':1,'囚犯拳手':1.35,'射手囚犯':.85,'强壮囚犯':2.8,'术士囚犯':1.05};
const prisonRoster=Object.keys(prisonHpFactor);
// Each row follows the roster's unlock order.
const prisonGroups=[
 [9], [7,3], [6,3,2], [6,3,2,1], [5,3,3,1,2]
];
const prisonerAtlasOffsets=new Map(prisonRoster.map((kind,i)=>[kind,i*4*prisonerFrame]));
function isPrisoner(e){return prisonerAtlasOffsets.has(e.kind);}
const labRoster=[
 {kind:'军犬',color:'#47424a',attackPeriod:.36,hpFactor:.9,attack:.80,speed:1.2,blockWeight:1},
 {kind:'弩手',color:'#66534b',hpFactor:1,ranged:true},
 {kind:'盾兵',color:'#777258',hpFactor:2.4,def:1.8,speed:.72},
 {kind:'特种炮兵',color:'#974c51',hpFactor:1.2,ranged:true},
 {kind:'双刀兵',color:'#62575a',hpFactor:1.9,attack:1.3,speed:1.45}
];
const snowGroups=[
 [23], [14,12], [12,12,3], [9,9,5,6], [5,6,8,6,7]
];
const tentacleWarrior={kind:'触手战士',hpFactor:1,color:'#763e43'};
const tentacleMass={kind:'触手团',hpFactor:.28,color:'#aa5556',speed:.8,attack:.55,def:4};
const tentacleMage={kind:'触手法师',hpFactor:.82,ranged:true,attack:.65,color:'#a36886'};
const hatredBearer={kind:'集恨者',hpFactor:1.45,speed:.9,color:'#9b7652'};
const supplyCart={kind:'补给车',hpFactor:1.65,speed:.65,blockWeight:2,color:'#894b48'};
const supplyBonus={attack:.30,move:.20};
const slammer={kind:'轰击者',hpFactor:2.15,speed:.75,attack:1.2,blockWeight:2,color:'#b1a49c'};
const slam={radius:38,windup:.65,slow:.30,duration:3,orbSpeed:72};
const townRoomCounts=[26,29,32,36,40];
const townSoldiers=[tentacleWarrior,tentacleMage,hatredBearer,supplyCart,slammer];
const townRoster=[...townSoldiers.map(unit=>unit.kind),...prisonRoster.slice(townSoldiers.length)];
const hatredBonus={attack:.08,move:.05,rate:.06};
function updateHatred(e,count){
 if(count===e.massCount)return;
 const base=e.hatredBase;
 const period=base.period/(1+hatredBonus.rate*count);
 e.cd*=period/e.attackPeriod;
 e.attackPeriod=period;
 e.attack=base.attack*(1+hatredBonus.attack*count);
 e.speed=base.speed*(1+hatredBonus.move*count);
 e.massCount=count;
}
function isTownEnemy(e){return e.kind===slammer.kind||e.kind===supplyCart.kind||e.kind===hatredBearer.kind||e.kind===tentacleMage.kind||e.kind===tentacleWarrior.kind||e.kind===tentacleMass.kind;}
const hunterBase={isBoss:true,hp:9500,max:9500,attack:106,def:18,speed:68,ranged:false,
    attackPeriod:1.45,look:-1,poseClock:0,nextQuarter:3};
const jesseltonFirst={kind:'杰斯顿',isBoss:true,phase:1,r:22,heavy:true,blockWeight:3,hp:1200,max:1200,attack:16,def:3,
   ranged:true,speed:76,attackRange:900,attackPeriod:2.8,cd:2.4,look:1};
const jesseltonSecond={phase:2,hp:1800,max:1800,ranged:false,speed:76,attack:28,def:6,attackPeriod:1.4,cd:1};
const ducareBase={kind:'杜卡雷',isBoss:true,heavy:true,r:22,blockWeight:3,ranged:true,
 hp:7200,max:7200,attack:130,def:26,speed:64,attackRange:360,attackPeriod:2.7,look:1};
const ducareSecondHealth=9600;
const ducareSheets=[1,2].map(phase=>{
 if(typeof Image==='undefined')return null;
 const sheet=createGameImage();sheet.src='assets/actors/ducare-'+phase+'.png';return sheet;
});
function createDucare(){
 return {...ducareBase,x:480,y:240,bloodPhase:1,ringAngle:0,ringAt:elapsed+1,
  mistAt:elapsed+5,swordAt:Infinity,rainAt:Infinity,invulnerableUntil:0,
  clouds:[],drops:[],cast:null};
}
function bloodPoint(origin,r){
 if(GVMap.fits(level,origin.x,origin.y,r))return {x:origin.x,y:origin.y};
 return level.points.filter(q=>GVMap.fits(level,q.x,q.y,r)).sort((a,b)=>dist(origin,a)-dist(origin,b))[0];
}
function bloodSites(count,r,range=330){
 const sites=[bloodPoint(p,r)];
 const pool=level.points.filter(q=>GVMap.fits(level,q.x,q.y,r)&&dist(q,p)<range);
 while(sites.length<count&&pool.length){
  const q=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
  if(sites.every(site=>!site||dist(q,site)>56))sites.push(q);
 }
 return sites.filter(Boolean);
}
function bloodCast(e,row,duration){e.cast={row,start:elapsed,duration};}
function addBloodMist(e,point,expires,summons){
 e.clouds.push({x:point.x,y:point.y,r:37,start:elapsed,next:elapsed+.5,expires,summons});
}
function bloodVolley(e,count,sword){
 const shared=sword?{shifted:false}:null;
 const aim=sword?Math.atan2(p.y-e.y,p.x-e.x):e.ringAngle;
 for(let i=0;i<count;i++){
  const angle=aim+(sword?(i-(count-1)/2)*.14:i*2*Math.PI/count);
  const speed=sword?260:116;
  bullets.push({enemy:true,owner:e,bloodSword:shared,crimson:true,x:e.x,y:e.y,
   vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,turn:sword?0:.34,life:4,attack:factions.enemyAttack(e)});
 }
 e.ringAngle+=.24;
}
function hitBloodProjectile(b,unit){
 const before=unit.hp;
 hurtWithDecay(unit,b.attack);
 if(!b.bloodSword||unit!==p||unit.hp>=before)return;
 const e=b.owner;
 addBloodMist(e,unit,elapsed+2.5,false);
 if(b.bloodSword.shifted)return;
 const landing=bloodPoint(unit,e.r);
 if(landing){b.bloodSword.shifted=true;e.x=landing.x;e.y=landing.y;}
}
function bloodTransition(e){
 e.bloodPhase=2;e.hp=e.max=ducareSecondHealth;e.invulnerableUntil=elapsed+bloodTransitionDuration;
 for(const cloud of e.clouds)cloud.expires=elapsed;
 updateBloodFields(e,[]);
 e.drops=[];e.status=null;e.ringsLeft=0;e.volleyAt=Infinity;
 bullets=bullets.filter(b=>b.owner!==e);
 e.rainAt=elapsed;e.mistAt=e.invulnerableUntil+4;e.swordAt=e.invulnerableUntil+2;
 e.ringAt=e.invulnerableUntil+.5;e.barBeat={at:bossBarClock,refill:true};
 bloodCast(e,6,bloodTransitionDuration);say('杜卡雷 · 君主之红');hud();
}
function updateBloodFields(e,friends){
 for(const cloud of e.clouds){
  if(elapsed>=cloud.expires){
   if(cloud.summons)for(const dx of [-12,0,12]){
    const point=bloodPoint({x:cloud.x+dx,y:cloud.y},9);
    if(point)addEncounterEnemy(point,tentacleMass.kind,tentacleMass,false,false);
   }
  }else if(elapsed>=cloud.next){
   cloud.next+=.65;
   for(const unit of friends)if(unit.hp>0&&dist(unit,cloud)<cloud.r+radius(unit))hurtWithDecay(unit,factions.enemyAttack(e)*.35);
  }
 }
 e.clouds=e.clouds.filter(c=>elapsed<c.expires);
 for(const drop of e.drops)if(!drop.hit&&elapsed>=drop.at){
  drop.hit=true;
  for(const unit of friends)if(unit.hp>0&&dist(unit,drop)<drop.r+radius(unit))hurtWithDecay(unit,factions.enemyAttack(e)*.8);
 }
 e.drops=e.drops.filter(d=>elapsed<d.at+bloodSplashDuration);
}
function updateDucare(e,dt,world,friends){
 const transition=elapsed<e.invulnerableUntil;
 for(const ally of enemies)if(ally!==e&&ally.hp>0&&dist(ally,e)<=140)
  ally.hp=Math.min(ally.max,ally.hp+ally.max*.025*dt);
 updateBloodFields(e,friends);
 if(elapsed>=e.rainAt){
  for(const q of bloodSites(transition?6:2,10,transition?Infinity:330))e.drops.push({...q,r:29,at:elapsed+bloodRainWarning});
  const rapidRain=transition&&elapsed+.85<e.invulnerableUntil;
  e.rainAt=elapsed+(rapidRain ? .85 : 3.8);
  if(!transition&&!e.cast)bloodCast(e,4,.48);
 }
 if(e.cast&&elapsed>=e.cast.start+e.cast.duration)e.cast=null;
 if(transition)return;
 if(e.ringsLeft&&elapsed>=e.volleyAt){
  bloodVolley(e,e.bloodPhase===2?16:10,false);
  e.ringsLeft--;e.volleyAt=elapsed+.17;
 }
 if(e.cast?.row===5&&!e.cast.released&&elapsed>=e.cast.start+.30){
  e.cast.released=true;bloodVolley(e,5,true);
 }
 if(e.cast||!factions.movement(e))return;
 e.look=p.x<e.x?-1:1;
 if(elapsed>=e.mistAt){
  bloodCast(e,3,3.4);
  for(const q of bloodSites(e.bloodPhase===2?5:3,10))addBloodMist(e,q,elapsed+3.4,true);
  e.mistAt=elapsed+12;return;
 }
 if(elapsed>=e.swordAt){
  bloodCast(e,5,.56);e.swordAt=elapsed+7;return;
 }
 const target=nearestFriendly(e);
 if(!target)return;
 e.moving=false;
 if(elapsed>=e.ringAt&&dist(target,e)<=e.attackRange&&GVMap.sight(level,e,target)){
  bloodCast(e,2,.9);e.ringsLeft=e.bloodPhase===2?4:3;e.volleyAt=elapsed+.27;e.ringAt=elapsed+e.attackPeriod;return;
 }
 const start={x:e.x,y:e.y};
 if(dist(e,target)<=e.attackRange&&GVMap.sight(level,e,target))world.roam(e,target,friends,dt,e.speed*.6);
 else{
  const angle=world.direction(e,target);
  if(Number.isFinite(angle))world.walk(e,Math.cos(angle)*e.speed*dt,Math.sin(angle)*e.speed*dt,friends);
 }
 e.moving=dist(e,start)>.01;
}
const bloodTransitionDuration=8,bloodRainWarning=.75,bloodSplashDuration=.42;
function loadSprite(path){
 if(typeof Image==='undefined')return null;
 const sprite=createGameImage();sprite.src='assets/'+path+'.png';return sprite;
}
const bloodRainArt=loadSprite('effects/ducare-rain');
const quicksandArt=loadSprite('effects/sargon-quicksand');
const bloodMistArt=loadSprite('effects/ducare-mist');
const bloodTransformArt=loadSprite('actors/ducare-transition');
function bloodTransformPose(time){
 const frame=Math.min(31,Math.floor(32*clamp(time/bloodTransitionDuration,0,1)));
 return {col:frame%8,row:Math.floor(frame/8)};
}
function drawBloodFields(e){
 ctx.save();
 ctx.imageSmoothingEnabled=false;
 for(const c of e.clouds){
  const age=elapsed-c.start;
  const opacity=clamp(age/.32,0,1)*clamp((c.expires-elapsed)/.36,0,1);
  const frame=(Math.floor(age*9)+Math.floor(Math.abs(c.x+c.y)))%12;
  ctx.globalAlpha=.42+.58*opacity;
  const size=Math.round(c.r*2.15);
  if(bloodMistArt?.naturalWidth)ctx.drawImage(bloodMistArt,frame*64,0,64,64,Math.round(c.x-size/2),Math.round(c.y-size/2),size,size);
  else{ctx.fillStyle='#92345288';ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,2*Math.PI);ctx.fill();}
 }
 ctx.globalAlpha=1;
 for(const d of e.drops){
  if(elapsed>=d.at)continue;
  const progress=clamp(1-(d.at-elapsed)/bloodRainWarning,0,1);
  ctx.fillStyle='rgba(146,26,60,'+(.12+.17*progress)+')';
  ctx.strokeStyle=progress>.78?'#ffabb0':'#ae4863';ctx.lineWidth=1;
  ctx.beginPath();ctx.arc(d.x,d.y,d.r-.5,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(bloodRainArt?.naturalWidth){
   const width=Math.round(d.r*2*64/60);
   ctx.globalAlpha=.7+.3*progress;
   ctx.drawImage(bloodRainArt,0,0,64,64,Math.round(d.x-width/2),Math.round(d.y-width/2),width,width);
   ctx.globalAlpha=1;
  }
 }
 ctx.restore();
}
function drawBloodRain(e){
 if(!bloodRainArt?.naturalWidth)return;
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(const drop of e.drops){
  const age=elapsed-drop.at;
  if(age<0){
   const fall=clamp(1+age/.48,0,1);
   if(!fall)continue;
   const height=Math.round(122*(1-fall*fall));
   ctx.globalAlpha=Math.min(1,fall*4);
   ctx.drawImage(bloodRainArt,86,0,20,64,Math.round(drop.x-10),Math.round(drop.y-height-64),20,64);
  }else{
   const t=clamp(age/bloodSplashDuration,0,1);
   const width=Math.round(drop.r*(1.25+.95*Math.sin(t*Math.PI/2)));
   const height=Math.round(12+28*Math.sin(Math.PI*Math.sqrt(t)));
   ctx.globalAlpha=1-t*t;
   ctx.drawImage(bloodRainArt,128,21,64,39,Math.round(drop.x-width/2),Math.round(drop.y-height+4),width,height);
  }
 }
 ctx.restore();
}
function spawnEncounter(boss){
 if(boss&&level.theme!=='snowfield'){
  const e=level.theme==='londinium'?createDucare():{...jesseltonFirst,x:480,y:240};
  enemies.push(e);
  bossScene={enemy:e,type:'intro',time:0,duration:4.8};
  return;
 }
 const snow=level.theme==='snowfield';
 const roster=snow?labRoster.map(unit=>unit.kind):level.theme==='prison'?prisonRoster:townRoster;
 const groups=snow?snowGroups:level.theme==='prison'?prisonGroups:null;
 const counts=groups?.[localRoom()-1];
 const lineup=counts?.flatMap((size,index)=>Array(size).fill(roster[index]));
 const count=lineup?.length??(snow?Math.round((6+room)*.75):townRoomCounts[localRoom()-1]);
 const candidates=level.points.filter(q=>q.x>400&&GVMap.fits(level,q.x,q.y,13));
 let available=candidates.slice();
 for(let i=0;i<count;i++){
  const heavy=boss&&i===0;
  if(!available.length)available=candidates.slice();
  const pool=heavy?available.filter(q=>GVMap.fits(level,q.x,q.y,27)):available;
  const spawn=pool[Math.floor(Math.random()*pool.length)];
  available.splice(available.indexOf(spawn),1);
  const slot=(i-(boss?1:0))%Math.min(localRoom(),roster.length);
  const kind=heavy?bladeName:lineup?.[i]??roster[slot];
  const stats=(snow?labRoster:townSoldiers).find(unit=>unit.kind===kind);
  const enemy=addEncounterEnemy(spawn,kind,stats,heavy,prisonerAtlasOffsets.has(kind));
  if(heavy){
   Object.assign(enemy,hunterBase,{kingdomQueue:[],fearCd:2.4});
   bossScene={enemy,type:'intro',time:0,duration:4.8};
  }
 }
}
function buildEncounterEnemy(spawn,kind,lab,heavy,prisoner,stage){
  const boxer=kind==='囚犯拳手',archer=kind==='射手囚犯',caster=kind==='术士囚犯';
  const strength=boxer?1.3:(lab?.strength??1);
  const [baseHp,baseAttack,baseDefense]=stageBudgets[stage-1];
  const hp=heavy?hunterBase.max:Math.round(baseHp*(prisonHpFactor[kind]??lab.hpFactor));
  const enemy={x:spawn.x,y:spawn.y,hp,max:hp,attack:baseAttack*strength*(lab?.attack??1),def:baseDefense*strength*(lab?.def??1),
   kind,color:lab?.color,
   ...(prisoner?{strikes:0,look:1,poseClock:Math.random(),moving:false}:{}),
   blockWeight:heavy?3:(lab?.blockWeight??strength),attackRange:260,speed:heavy?45:(55+stage*3)*(lab?.speed??strength),r:heavy?27:13,
   ranged:archer||caster||(lab?.ranged??(heavy&&stage>roomsPerFloor)),attackPeriod:caster?2.4:archer?4:heavy?1.25:1/strength,cd:caster?2.4:archer?4:(1+Math.random())/strength,heavy};
  if(kind===slammer.kind)enemy.attackPeriod=2.6;
  if(kind===hatredBearer.kind){
   enemy.massCount=0;
   enemy.hatredBase={attack:enemy.attack,speed:enemy.speed,period:enemy.attackPeriod};
  }
  if(isTownEnemy(enemy)){
   enemy.look=-1;enemy.poseClock=Math.random();
   if(kind===tentacleMass.kind){
    enemy.r=9;
    enemy.supplyBase={attack:enemy.attack,speed:enemy.speed};
   }
  }
  if(kind==='军犬'){
   enemy.attackPeriod=lab.attackPeriod;
   enemy.cd=.28+Math.random()*.22;
   enemy.look=-1;
   enemy.poseClock=Math.random();
  }
  if(kind==='盾兵'||kind==='双刀兵')enemy.healCallReady=true;
  if(kind==='盾兵'){
   enemy.look=-1;
   enemy.poseClock=Math.random();
  }
  if(kind==='特种炮兵'){
   enemy.look=-1;
   enemy.poseClock=Math.random();
   enemy.attackRange=350;
  }
  if(kind==='弩手'||kind==='双刀兵'){
   enemy.bombCallReady=true;
   enemy.droneCd=3+Math.random()*5;
   enemy.poseClock=Math.random();
   enemy.look=-1;
  }

  return enemy;
}
function addEncounterEnemy(spawn,kind,lab,heavy,prisoner){
 const enemy=buildEncounterEnemy(spawn,kind,lab,heavy,prisoner,room);
 enemies.push(enemy);return enemy;
}
function liberatePrisoner(e){
 if(e.strikes===3)return;
 e.strikes=3;
 if(e.kind==='术士囚犯')e.attackPeriod=1.2;
 else{
  if(e.kind==='强壮囚犯')e.def*=1.5;
  else e.speed*=1.35;
  e.attack*=1.3;
  e.attackPeriod=e.kind==='射手囚犯'?1.6:e.attackPeriod/1.5;
 }
 e.cd=Math.min(e.cd,e.attackPeriod);
}
function advanceHealthFeedback(dt){
 bossBarClock+=dt;
 if(healthFragments.length)healthFragments=healthFragments.filter(f=>bossBarClock-f.at<fragmentLife);
}
function drawHudLoss(id){
 const layer=$(id+'-loss');
 let html='';
 for(const f of healthFragments){
  if(f.bar!==id)continue;
  const t=clamp((bossBarClock-f.at)/fragmentLife,0,1);
  const lift=Math.round((1-(1-t)**2)*(id==='boss'?22:15));
  html+='<b style="left:'+f.left*100+'%;width:'+f.width*100+'%;transform:translateY(-'+lift+'px);opacity:'+(1-t*t).toFixed(2)+'"></b>';
 }
 if(layer.innerHTML!==html)layer.innerHTML=html;
}
function updateHealthBar(id,unit,max){
 const track=$(id+'-health');
 const hp=clamp(unit.hp,0,max);
 track.ariaValueNow=String(Math.ceil(hp));
 const shownMax=id==='player'?Math.ceil(max):max;
 track.ariaValueMax=String(shownMax);
 $(id+'-fill').style.width=hp/max*100+'%';
 drawHudLoss(id);
 $(id+'-hp').textContent=Math.ceil(hp)+' / '+shownMax;
}
function animateBossBar(boss){
 const panel=$('boss-panel'),sheen=$('boss-sheen'),beat=boss.barBeat;
 const age=beat?bossBarClock-beat.at:Infinity;
 if(age>=.66){
  panel.style.transform='';sheen.style.opacity='0';
  boss.barBeat=null;
  return;
 }
 const shake=1-clamp(age/.16,0,1);
 const lift=Math.sin(Math.PI*clamp((age-.16)/.5,0,1))**2;
 const x=Math.round((beat.refill?6:4)*Math.cos(age*105)*shake);
 const y=Math.round(2*Math.sin(age*90)*shake-(beat.refill?10:7)*lift);
 panel.style.transform=`translate(${x}px,${y}px)`;
 sheen.style.opacity=beat.refill?String(Math.min(1,(.66-age)/.10)):'0';
 if(beat.refill)sheen.style.left=(-24+124*age/.66)+'%';
}
function drawBossHealth(boss){
 let shown=boss;
 if(bossScene?.enemy===boss&&bossScene.depleted){
  if(bossScene.time<rockTimes.split)shown=bossScene.depleted;
  else{
   boss.barBeat={at:bossBarClock-(bossScene.time-rockTimes.split),refill:true};
   bossScene.depleted=null;
  }
 }
 $('boss-panel').className=shown.final?'final-boss phase-'+(shown.final.phase===2?'two':'one'):(shown.phase??shown.bloodPhase)===2?'phase-two':'';
 $('boss-name').textContent=shown.final?shown.kind+' · '+(shown.final.phase===1?'常态':'过载'):shown.bloodPhase?'杜卡雷 · '+(shown.bloodPhase===1?'一':'二')+'阶段':shown.phase?`杰斯顿 · ${shown.phase===1?'一':'二'}阶段`:shown.kind;
 if(shown.final)$('boss-action').textContent=finalMoveLabel(shown.final);
 updateHealthBar('boss',shown,shown.max);
 animateBossBar(shown);
}
const unyieldingThreshold=200;
function hasEndOfTime(){return p.inventory.includes(C.endOfTime.name);}
function hud(){if(!p)return;const s=C.stats(p),effective=factions.effective(p); 
 const revealed=hasEndOfTime();
 $('chip-不屈').hidden=!revealed;
 if(revealed)$('count-不屈').textContent=String(p.buffs.不屈);
 for(const name of C.names){
  const count=$('count-'+name), layers=Number(effective[name].toFixed(2));
  if(count.textContent===String(layers))continue;
  count.textContent=String(layers);
  $('chip-'+name).className='buff-chip'+(layers===0?' empty':layers<0?' negative':'');
 }
 updateHealthBar('player',p,s.max);
 $('wallet').textContent='◈ '+p.coins;
 $('dash-count').textContent=`◇ 冲刺 ${charges}/${s.charges}`;
 const cores=coreSummary();
 if($('hud-cores').innerHTML!==cores)$('hud-cores').innerHTML=cores;
 if(defeatedBoss&&bossBarClock>=defeatedBoss.until)defeatedBoss=null;
 const boss=level.finalMech||enemies.find(e=>e.isBoss&&e.hp>0)||defeatedBoss?.enemy;
 $('boss-panel').hidden=!boss;
 $('room-location').hidden=!!boss;
 $('location').className=boss?'boss-active':'';
 if(boss){
  drawBossHealth(boss);
 }else{
  $('floor-name').textContent=level.hall?'罗德岛休息舱':level.royalAvenue?'王城大道':floorNames[currentFloor()-1];
  $('room-number').textContent=level.hall?hallDestination():level.shop?'补给站':String(localRoom()).padStart(2,'0')+' / '+String(roomsPerFloor).padStart(2,'0');
 }
 $('stats').textContent=`${p.weapon} · 攻击 ${(s.attack*(p.weapon==='圣铃'?bellPower:1)).toFixed(1)} · 攻速 ${(1/s.rate).toFixed(1)}/秒`;$('inventory').textContent=p.inventory.join(' · ')||'尚未获得道具';}
let shopRefreshes=0;
function currentFloor(){return Math.ceil(room/roomsPerFloor);}
function refreshPrice(count=shopRefreshes){return cradleRanks.serpent&&count===0?0:4*2**count;}
const merchantSprite=loadSprite('actors/merchant-idle');
let refreshPressedUntil=0, shopClock=0, merchantLine='', speechUntil=0, shopFocus=null;
const timepiecePhrases=['哇哦，','你真是一个','诚实守信的人。','我这里有一个','特殊的好东西','你可以瞧一瞧。'];
const shopGreetings={
 cyber:'摊子搬过来了。老客人，照旧。新客人，也照旧。',
 prison:'欢迎光临。铁门带上，别让狱卒闻着钱味。',
 snowfield:'欢迎光临。靴子上的雪抖一抖，货可怕潮。',
 londinium:'欢迎光临。钟楼都塌了，我这儿还开着。',
 timepiece:timepiecePhrases.join('')
};
const merchantLines={
 bought:['谢谢惠顾。','眼光不错。尤其是付钱那一下。','拿好。掉地上再捡，可别付我第二遍。'],
 poor:['嘿，小妞，你的钱可不够。','你的钱在哪？我看不到。','我数过两遍了。要不你再翻翻另一只口袋？','看随便看，赊账得找隔壁。隔壁没开。'],
 sold:['嘿，把你的脏手拿开。','这块布不卖。布上那件？刚才卖给你了。','那儿只剩个印子了，你也要？'],
 empty:['哇哦，看来今天可以提前收摊了。','连箱底都给你搬空了。劳驾，把布角递给我。'],
 refresh:['行，给你翻翻箱底。手别伸进来。','新货来了。上回那价钱？上回的事了。','听见铜钮响了？我最喜欢这声。'],
 healed:['绑好了。别刚出门就把线崩开。','药钱收到了，疼可不归我管。'],
 healthy:['一点血都没掉。你想给披风缠绷带？','这卷先给你留着。回头真挨了揍再来。'],
 chat:['随便看。嘿，随便的是眼睛。','左边是药箱，右边是换货钮。两个都认钱。','你问我怕不怕打仗？我怕你忘带钱包。','听，外头又响了。先挑你的，我数我的。']
};
let lineCounts={};
function merchantSays(line,duration=Math.max(2.6,line.length*.15)){
 speechHudRects=null;
 merchantLine=line;speechUntil=shopClock+duration;
}
function introduceTimepiece(){
 level.greeted=true;
 merchantSays(shopGreetings.timepiece,7.2);
}
function merchantRemark(event){
 const lines=merchantLines[event],count=lineCounts[event]||0;
 // Keep the opening line recognizable and vary repeat visits within a run.
 merchantSays(lines[count%lines.length]);lineCounts[event]=count+1;
}
function setShopControls(active){
 fitPixelCanvas(active);
 $('loot-preview').style.top=$('loot-preview').style.left='';
 $('touch-controls').className=active?'shopping':'';
 $('loot-preview').className=active?(level.hall?'shop-preview hall-preview':'shop-preview'):'';
 $('dash-count').hidden=active;
 $('controls-help').textContent=active?'WASD / 方向键移动 · E 互动 · Esc 暂停':'WASD / 方向键移动 · 自动近战攻击 · 空格冲刺 · E 互动 · Esc 暂停';
}
function shop(){
 if(mode!=='play'||!cleared)return;
 if(localRoom()===roomsPerFloor){playRouteStory(currentFloor(),enterHall);return;}
 enterMarket(GVMap.merchantRoom(level.theme,level.materialSeed,currentFloor()===2&&localRoom()===5));
}
function hallDestination(){
 if(room===totalRooms)return '终章 · 前往长廊';
 return `出勤 · ${floorNames[Math.floor(room/roomsPerFloor)]} ${room%roomsPerFloor+1} / ${roomsPerFloor}`;
}
function enterHall(departure=false){
 const hall=GVHallMap.create();
 hall.departure=departure;
 enterMarket(hall);
}
function inMarket(){return mode==='shop'||mode==='hall';}
function enterMarket(map){
 level=map;mode=level.hall?'hall':'shop';hallSpeaker=null;
 beginTimedPhase();captureRunEvent(level.hall?'hall_entered':'shop_entered');
 p.battle.dashBoostRemaining=0;shopRefreshes=0;refreshPressedUntil=0;shopClock=0;shopFocus=null;
 offers=C.shop(p,Math.random,Math.max(1,currentFloor()));
 if(p.timepieceDue&&!level.unattended){
  level.reservedTimepiece=true;offers[1]=C.endOfTime;p.timepieceDue=false;
 }
 Object.assign(p,level.spawn);keys={};resetStick();walking=false;poseTime=0;dash=inv=0;
 cleared=true;secret=false;enteringShop=false;entryTime=null;bossScene=null;defeatedBoss=null;
 fallenEnemies=[];enemies=[];sparks=[];bullets=[];coins=[];groundItems=[];
 bombDrones=[];healingDrones=[];kingdoms=[];healthFragments=[];
 $('boss-intro').hidden=true;$('coin-flights').innerHTML='';$('loot-preview').hidden=true;
 setShopControls(true);close();hud();
 say(level.hall?'E / 互动 · 与代表交谈可选核心，靠近摇篮可照料，北侧舱门可直接出发':'走近摊位查看货物 · E / 互动交易 · 北门离店');
 speechUntil=0;
 if(level.unattended)say('摊位前留着一块木牌。');
 else if(!level.hall&&!level.reservedTimepiece)merchantSays(shopGreetings[level.theme]);
}
function refreshShop(){
 if(!inMarket()||level.unattended)return;
 const price=refreshPrice();
 if(p.coins<price){merchantRemark('poor');return;}
 offers=C.shop(p,Math.random,Math.max(1,currentFloor()),shopRefreshes+1);
 if(level.reservedTimepiece)offers[1]=C.endOfTime;
 p.coins-=price;shopRefreshes++;refreshPressedUntil=shopClock+.23;shopFocus=null;
 merchantRemark('refresh');hud();
}
function description(i){const specials={pegasusHelm:'装备天马之枪时额外获得 10 层精准',projection:'失去全部助力，再重新获得相同层数，重新触发助力效果',arm:'每有2层精准，获得1层精准',beacon:'除助力外，层数最高的已激活BUFF增加当前助力层数',mimic:'每有2层助力，获得1层助力',card:'所有普通BUFF各增加已激活普通BUFF的种数',reaction:'对已有异常状态的敌人造成伤害时获得1层精准',field:'持有不退者之盾时，增加后坚守层数翻倍',gas:'敌人受到的异常状态持续时间翻倍',dice:'每局限获一次。清空普通BUFF，将失去的正层数总和赋给一个随机普通BUFF',coin:'立刻获得2金币（受远见影响）',armor:'坚守不足10时再获得6层',coupon:'按有效远见层数的一半取整，计入远见加成后收益减半并向下取整',highest:'最高的已激活BUFF +2',equal:'最低的已激活BUFF补至最高',activate:'每局限获一次。激活所有零层BUFF，各获得拾取前正层数BUFF的平均层数（向下取整，无正层数时为1层）。获得助力时照常触发加层。'};return Object.entries(i.buffs).map(([n,v])=>`${n} ${v>0?'+':''}${v}`).join('，')+(i.special?(Object.keys(i.buffs).length?'；':'')+specials[i.special]:'');}
function uniqueBadge(item){
 return item?.uniquePerRun?' <span class="unique-badge" title="每局只能获得一次">独有</span>':'';
}
function itemIcon(name){
 return C.illustratedItems.includes(name)?`<img class="gear-icon" src="assets/equipment/${name}.png" width="48" height="48" alt="">`:'';
}
function impactText(changes){
 if(!changes.length)return '当前构筑下无数值变化';
 return changes.map(({label,before,after})=>{
  const health=label==='当前生命'||label==='生命上限';
  const fmt=health?Math.ceil:n=>Number(n.toFixed(3));
  const delta=health?fmt(after)-fmt(before):fmt(after-before);
  return `${label} ${delta>0?'+':''}${delta}（${fmt(before)} → ${fmt(after)}）`;
 }).join('<br>');
}
function previewText(item){
 if(item===C.endOfTime)return '购得后生效';
 if(item.special==='dice')return '拾取时随机决定，重新分配 '+C.names.reduce((sum,n)=>sum+Math.max(0,p.buffs[n]),0)+' 层';
 if(item.special==='reaction'||item.special==='gas')return '在战斗中生效';
 return impactText(C.preview(p,item));
}
function backpack(){
 const groups=new Map();
 p.inventory.forEach((name,index)=>{
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(index);
 });
 return Array.from(groups,([name,indices])=>{
  const item=name===C.endOfTime.name?C.endOfTime:C.items.find(i=>i.name===name);
  const repeated=indices.length>1;
  const history=indices.flatMap((index,copy)=>{
   const changes=p.itemEffects?.[index];
   if(!changes)return [];
   return [(repeated?`第 ${copy+1} 件<br>`:'')+impactText(changes)];
  });
  let effects='';
  if(history.length)effects=repeated
   ?`<details><summary>获得时的影响</summary><small>${history.join('<br>')}</small></details>`
   :`<small>获得时的影响<br>${history[0]}</small>`;
  return `<div class="owned-item">${itemIcon(name)}<div><b>${name}${repeated?' ×'+indices.length:''}${uniqueBadge(item)}</b><div>${item?.description||(item?description(item):'')}</div>${effects}</div></div>`;
 }).join('')||'尚未获得道具';
}
function offerPrice(item){return (6+item.tier*4)*(p.tookUnpaidGoods&&!level.unattended?2:1);}
const timepieceBlackAt=.84,timepieceReturnAt=4.06,timepieceDuration=4.8;
let timepieceElapsed=0,timepieceDisplaySlot=-1;
function drawTimepieceMessage(){
 const t=timepieceElapsed,style=$('overlay').style;
 const dark=transitionEase(0,timepieceBlackAt,t)*(1-transitionEase(timepieceReturnAt,timepieceDuration,t));
 const ink=transitionEase(.90,1.18,t)*(1-transitionEase(3.78,timepieceReturnAt,t));
 style.setProperty?.('--timepiece-dark',dark.toFixed(3));
 style.setProperty?.('--timepiece-ink',ink.toFixed(3));
 // Only the letters tremble. Leave a quiet interval between each short, pixel-stepped echo.
 const beat=Math.floor(Math.max(0,t-.90)*14)%12;
 const x=beat===1?-1:beat===2?1:0,y=beat===2?-1:beat===3?1:0;
 style.setProperty?.('--timepiece-x',x+'px');
 style.setProperty?.('--timepiece-y',y+'px');
 style.setProperty?.('--timepiece-echo',(1+Math.abs(x)+Math.abs(y))+'px');
}
function returnToMarket(){
 mode=level.hall?'hall':'shop';shopFocus=null;close();updateShopPrompt();
 canvas.focus?.({preventScroll:true});
}
function finishUnattendedPurchase(choice){
 if(mode!=='unattended-choice')return;
 const index=level.pendingPurchase,item=offers[index];
 if(choice==='pay'&&item&&p.coins<offerPrice(item))return;
 if(!['pay','take','cancel'].includes(choice))return;
 delete level.pendingPurchase;
 returnToMarket();
 if(choice==='cancel'||!item)return;
 if(choice==='take')p.tookUnpaidGoods=true;
 else p.coins-=offerPrice(item);
 C.apply(p,item);offers[index]=null;
 if(!p.tookUnpaidGoods&&offers.every(slot=>!slot))p.timepieceDue=true;
 shopFocus=null;hud();updateShopPrompt();
}
function buy(index){
 if(!inMarket())return;
 const item=offers[index];
 if(!item){if(!level.unattended)merchantRemark('sold');return;}
 const price=offerPrice(item);
 if(level.unattended){
  mode='unattended-choice';level.pendingPurchase=index;
  modal(`<div class="unattended-choice"><small>无人摊位</small><h2>${item.name}${uniqueBadge(item)}</h2><p>${description(item)}</p><p>标价 ${price} 金币 · 持有 ${p.coins} 金币</p>
   <div class="hall-actions"><button class="hall-accept" onclick="finishUnattendedPurchase('pay')" ${p.coins<price?'disabled':''}>付钱 · ${price} 金币</button>
   <button onclick="finishUnattendedPurchase('take')">不付钱</button><button onclick="finishUnattendedPurchase('cancel')">放回</button></div></div>`);
  $('panel').querySelector?.('button:not(:disabled)')?.focus();return;
 }
 if(p.coins<price){merchantRemark('poor');return;}
 p.coins-=price;C.apply(p,item);offers[index]=null;
 if(item===C.endOfTime){
  level.reservedTimepiece=false;mode='timepiece';timepieceElapsed=0;timepieceDisplaySlot=index;
  modal('<p class="timepiece-message" role="status">只要到达不了新的循环，过错就还有机会挽回。</p>',true);
  drawTimepieceMessage();
  return;
 }
 shopFocus=null;
 merchantRemark(offers.some(Boolean)?'bought':'empty');hud();
}
function heal(){
 if(!inMarket()||level.unattended)return;
 const max=C.stats(p).max;
 if(p.hp>=max){merchantRemark('healthy');return;}
 if(p.coins<8){merchantRemark('poor');return;}
 p.coins-=8;p.hp=Math.min(max,p.hp+35);shopFocus=null;hud();
 merchantRemark('healed');
}
function nearbyStation(){
 let nearest=null,range=43;
 for(const station of level.stations){
  const distance=dist(p,station);
  if(distance<range){nearest=station;range=distance;}
 }
 return nearest;
}
function trade(){
 const station=nearbyStation();
 if(!station)return;
 switch(station.kind){
  case 'goods':buy(station.index);break;
  case 'heal':heal();break;
  case 'refresh':refreshShop();break;
  case 'core':talkToDelegate(station);return;
  case 'cradle':inspectCradle(station);return;
  case 'exit':next();return;
  case 'merchant':
   if(level.reservedTimepiece)introduceTimepiece();
   else merchantRemark('chat');
   break;
  case 'sign':merchantSays('有事外出，请自觉付钱');break;
 }
 if(inMarket())updateShopPrompt();
}
function updateShopPrompt(){
 const station=nearbyStation(),panel=$('loot-preview');
 // Greet on approach to the stall, even if Gravel walks straight to the clock.
 if(level.reservedTimepiece&&!level.greeted&&dist(p,level.merchant)<=135)introduceTimepiece();
 if(station===shopFocus)return;
 speechHudRects=null;
 shopFocus=station;panel.hidden=!station;
 if(!station)return;
 let title,details='',action;
 switch(station.kind){
  case 'goods':{
   const item=offers[station.index];
   title=item?item.name+uniqueBadge(item):'已售出';
   if(item){
    details='<section class="shop-item-details" aria-label="装备效果"><div>稀有度 '+item.tier+' · '+(item.description||description(item))+'</div><small>'+previewText(item)+'</small></section>';
    action=(level.unattended?'E / 互动取货':p.coins<offerPrice(item)?'金币不足':'E / 互动购买')+' · '+offerPrice(item)+' 金币';
   }else action=level.unattended?'货位已空':'刷新后补货';
   break;
  }
  case 'refresh':{
   const price=refreshPrice();
   title='换一批货';details='<div>提高本店稀有装备出现概率，下次刷新 '+refreshPrice(shopRefreshes+1)+' 金币。</div>';
   action=price===0?'E / 互动刷新 · 羽蛇首刷免费':(p.coins<price?'金币不足':'E / 互动刷新')+' · '+price+' 金币';break;
  }
  case 'heal':
   title='包扎伤口';details='<div>恢复 35 生命</div>';
   action=p.hp>=C.stats(p).max?'生命已满':(p.coins<8?'金币不足':'E / 互动治疗')+' · 8 金币';break;
  case 'core':{
   const rank=factions.rank(p,station.name);
   title=station.name+' · '+station.role;
   details='<div>'+(level.selectedCore?'本次已选择'+level.selectedCore:rank===2?'已达二阶':rank?'可进阶至二阶':'可解锁一阶核心')+'</div>';
   action='E / 互动交谈';break;
  }
  case 'cradle':{
   const {name,prices}=C.cradles[station.animal],rank=cradleRanks[station.animal];
   title=name;details='<div>'+(rank===prices.length?'已满级':'永久升级')+' · '+rank+' / '+prices.length+'</div>';
   action='E / 互动查看';break;
  }
  case 'exit':title=level.hall?hallDestination():room===totalRooms?'完成逃脱':'前往下一关';action=level.hall?'E / 互动离舱':'E / 互动离店';break;
  case 'merchant':
   title='行商';action='E / 互动交谈';
   if(level.hall&&!level.greeted){merchantSays(shopGreetings.cyber);level.greeted=true;}break;
  case 'sign':title='木牌';action='E / 互动阅读';break;
 }
 panel.innerHTML='<strong>'+title+'</strong>'+details+'<b>'+action+'</b>';
}
function updateShop(dt){
 shopClock+=dt;
 const {x,y}=movementInput(),oldX=p.x,oldY=p.y;
 const distance=190*C.stats(p).moveMultiplier*dt;
 GVMap.move(level,p,x*distance,y*distance,p.r);
 const moved=dist(p,{x:oldX,y:oldY})>.01;
 if(Math.abs(x)>.05)bodyFacing=x<0?-1:1;
 poseTime=moved===walking?poseTime+dt:0;walking=moved;
 updateShopPrompt();
}
function pauseBuffs(){
 const s=C.stats(p), b=factions.effective(p), fmt=n=>Number(n.toFixed(2));
 const effects={
  精准:`攻击力 ${s.precisionPercent>=0?'+':''}${fmt(s.precisionPercent)}%（前 24 层每层 2%，之后收益递减），当前攻击力 ${fmt(s.attack)}`,
  迅捷:`移速 ×${fmt(s.moveMultiplier)}（200 层达到 ×2.5），冲刺充能 ${fmt(s.cooldown)} 秒`,
  灵巧:`基础攻击间隔 ${fmt(s.rate)} 秒`,
  坚守:`生命上限 ${Math.ceil(s.max)}`,
  助力:`每满 3 层，其他已有 BUFF +1 层；当前进度 ${b.助力%3}/3`,
  远见:`金币收益 ×${fmt(C.coinMultiplier(p))}`,
  奇迹:`装备稀有度每升一级，抽取权重额外 ×${fmt(C.rarityFactor(p))}`,
  突袭:`冲刺距离 ${s.dash}，可存 ${s.charges} 次；冲刺后 ${C.dashBoostDuration(p)} 秒内攻击力 +${fmt(C.dashBonusPercent(p))}%（基础 2 秒，每满 10 层增加 1 秒）`,
  聚合:b.聚合<0?`每秒流失 ${fmt(-s.regen)} 生命，最低 1 点`:`每秒恢复 ${fmt(s.regen)} 生命`,
  奥数:`命中后，敌人防御降低 ${fmt(factions.weakenPercent(p))}%，受到的伤害提高 ${fmt(p.buffs.奥数)}%（每层奥数 +1%），持续 ${factions.weakenDuration*factions.statusDurationFactor(p)} 秒。再次命中刷新持续时间。`
 };
 if(hasEndOfTime()){
  effects.不屈=p.buffs.不屈>=unyieldingThreshold
   ? '只要有坚定的意志，生死的界限也可以被抹除。'
   : `${unyieldingThreshold}层以上生效。`;
 }
 return Object.entries(effects).map(([name,effect])=>`<div class="pause-buff"><img src="assets/buffs/${name}.png" alt="" width="28" height="28"><div><b>${name}</b> <span>${b[name]} 层</span><small>${effect}</small></div></div>`).join('');
}
const monsterItemChance=.02;
function scatter(origin,angle){
 const drop={x:origin.x,y:origin.y,originX:origin.x,originY:origin.y,age:0,duration:.6+Math.random()*.15};
 const radius=17+Math.random()*16;
 GVMap.move(level,drop,Math.cos(angle)*radius,Math.sin(angle)*radius,12);
 return drop;
}
function dropLoot(origin,baseCoins,withItem){
 const total=C.rewardAmount(p,baseCoins),count=Math.min(total,8),direction=Math.random()*Math.PI*2;
 for(let i=0;i<count;i++){
  const angle=direction+(i+Math.random()*.4)*Math.PI*2/count;
  coins.push({...scatter(origin,angle),phase:'drop',value:Math.floor(total/count)+(i<total%count?1:0)});
 }
 if(withItem)groundItems.push({...scatter(origin,direction+Math.PI),item:C.lootItem(p,Math.random,currentFloor(),groundItems.map(drop=>drop.item.name))});
}
const deathFlightSteps=80,deathFlightDuration=.64,deathFlightDistance=210;
function advanceDeathFlight(body){
 const progress=clamp((elapsed-body.fallenAt)/deathFlightDuration,0,1);
 const end=Math.floor(progress*deathFlightSteps);
 while(body.flightStep<end){
  const step=body.flightStep++;
  // Integrate a linearly decreasing speed in fixed increments for stable wall contacts.
  const distance=deathFlightDistance*(2*deathFlightSteps-2*step-1)/deathFlightSteps**2;
  const x=body.x+body.flightX*distance,y=body.y+body.flightY*distance;
  if(GVMap.fits(level,x,body.y,body.r))body.x=x;
  else body.flightX*=-.72;
  if(GVMap.fits(level,body.x,y,body.r))body.y=y;
  else body.flightY*=-.72;
 }
 body.lift=32*4*progress*(1-progress);
}
function clearCombatRoom(){
 if(cleared||mode!=='play'||level.finalArena)return;
 cleared=true;captureRunEvent('stage_completed');bullets=[];C.reward(p,room===1?18:8);
 const boss=localRoom()===roomsPerFloor;
 let message=boss?'首领已击败！从出口返回罗德岛休息舱。':'区域肃清！墙边出口按 E 进入商店。';
 if(p.weapon===C.ursusSword.name){
  const earned=Math.floor(factions.layers(p,'乌萨斯')/10);
  if(earned>0){
   p.coreStacks.乌萨斯=(p.coreStacks.乌萨斯||0)+earned;
   message+=` 仪杖剑：永久乌萨斯 +${earned}。`;
  }
 }
 if(room>=roomsPerFloor*2&&room<totalRooms){
  const oldMax=C.stats(p).max;
  for(const name of ['精准','灵巧','坚守'])C.add(p,name,2);
  p.hp+=C.stats(p).max-oldMax;
  message+=' 精准、灵巧、坚守各 +2 层。';
 }
 if(secret&&!level.hidden.revealed)message+='留意墙上的裂缝。';
 say(message);
}
function monsterLoot(enemy,angle=Math.atan2(enemy.y-p.y,enemy.x-p.x),source){
 if(enemy.final){beginFinalVictory(enemy);return;}
 if(isTownEnemy(enemy)){
  if(enemy.deathHandled)return;
  enemy.deathHandled=true;
  if(enemy.kind===tentacleWarrior.kind||enemy.kind===tentacleMage.kind)addEncounterEnemy(enemy,tentacleMass.kind,tentacleMass,false,false);
 }
 if(enemy.bloodPhase===1){bloodTransition(enemy);return;}
 if(enemy.bloodPhase===2)bullets=bullets.filter(b=>b.owner!==enemy);
 if(enemy.phase===1){
  const look=enemy.moving&&!enemy.warningTarget?enemy.look:(p.x<enemy.x?-1:1);
  const depleted={isBoss:true,phase:1,hp:0,max:enemy.max,barBeat:enemy.barBeat};
  Object.assign(enemy,jesseltonSecond);
  enemy.barBeat=null;
  enemy.specialCd=3;enemy.warningTarget=null;enemy.status=null;
  enemy.hitAt=enemy.damageFlashAt=enemy.attackAt=-Infinity;
  bullets=[];sparks=[];bossScene={enemy,type:'transform',time:0,duration:5,look,depleted};
  say('杰斯顿 · 第二阶段');hud();return;
 }
 if(enemy.kind===bladeName){kingdoms=[];bullets=bullets.filter(b=>!b.spike&&!b.crystalOrb);}
 if(enemy.isBoss&&level.royalAvenue)level.royalBossDefeated=true;
 if(enemy.isBoss)defeatedBoss={enemy,until:bossBarClock+.66};
 if(enemy.bloodPhase||isPrisoner(enemy)||isTownEnemy(enemy)||level.theme==='snowfield'&&enemy.kind!=='幽灵'){
  fallenEnemies.push({...enemy,fallenAt:elapsed,flightStep:0,flightX:Math.cos(angle),flightY:Math.sin(angle),lift:0});
 }
 if(source==='天马之枪冲刺')p.coreStacks.卡米西尔=factions.layers(p,'卡米西尔')+1;
 if(source===factions.iberiaDot&&p.weapon===C.iberianKnife.name)p.coreStacks.伊比利亚=factions.layers(p,'伊比利亚')+1;
 if(p.weapon===C.pulseDevice.name&&factions.sandTileAt(p.battle.sand,enemy,GVMap.size))p.coreStacks.萨尔贡=factions.layers(p,'萨尔贡')+1;
 factions.kill(p,enemy,combatWorld());
 const gold=enemy.heavy?6:(Math.random()<.25?2:0);
 dropLoot(enemy,gold,Math.random()<monsterItemChance);
}
function dropPosition(drop,t){
 const progress=1-(1-t)**2;
 const [start,end,height]=t<.48?[0,.48,12]:t<.8?[.48,.8,5]:[.8,1,2];
 const phase=(t-start)/(end-start);
 const floor=Math.round(drop.originY+(drop.y-drop.originY)*progress);
 return {x:Math.round(drop.originX+(drop.x-drop.originX)*progress),floor,y:floor-Math.round(height*4*phase*(1-phase))};
}
function nearbyItem(){
 let nearest=null,range=44;
 for(const drop of groundItems){
  const distance=dist(p,drop);
  if(drop.age>=drop.duration&&distance<range&&GVMap.sight(level,p,drop)){nearest=drop;range=distance;}
 }
 return nearest;
}
// One native tile pixel occupies two backing pixels, including during camera movement.
const worldScale=2*PIXELS/GVMap.size;
let marketDisplayScale=1;
const introReturnAt=4.0;
function drawBossIntro(){
 const time=bossScene.time;
 const blade=bossScene.enemy.kind===bladeName;
 const final=!!bossScene.enemy.final;
 $('intro-name').textContent=final?bossScene.enemy.kind:bossScene.enemy.bloodPhase?'杜卡雷':blade?bladeName:'杰斯顿·威廉姆斯';
 $('intro-role').textContent=final?'终章 · 检修车间':bossScene.enemy.bloodPhase?'君主之红':blade?'皇帝的利刃':'厕所清洁工';
 const matte=transitionEase(0,.40,time)*(1-transitionEase(3.43,3.94,time));
 const text=transitionEase(.90,1.30,time)*(1-transitionEase(3.36,3.76,time));
 $('boss-intro').hidden=false;
 $('intro-top').style.transform='translateY('+(-100*(1-matte))+'%)';
 $('intro-bottom').style.transform='translateY('+(100*(1-matte))+'%)';
 $('intro-credit').style.opacity=String(text);
 $('intro-credit').style.transform='translateX('+Math.round(-26*(1-text))+'px)';
}
function updateBossCamera(dt){
 if(level.finalArena||localRoom()!==roomsPerFloor)return;
 const pull=level.cameraPull??={x:0,y:0,wall:0};
 const boss=enemies.find(e=>e.isBoss&&e.hp>0&&!e.transit);
 let x=0,y=0;
 if(boss){
  const dx=boss.x-p.x,dy=boss.y-16-p.y;
  const weight=.36*(1-transitionEase(96,340,Math.hypot(dx,dy)));
  x=dx*weight;y=dy*weight;
 }
 const ease=1-Math.exp(-7*dt);
 pull.x+=(x-pull.x)*ease;pull.y+=(y-pull.y)*ease;
 pull.wall+=((level.royalBossDefeated?1:0)-pull.wall)*ease;
}
function cameraView(){
 if(level.finalArena){
  // Keep both ends of the machine's charge lane visible.
  const b=level.bounds;
  let scale=Math.min(canvas.width/(b.right-b.left+72),canvas.height/(b.bottom-b.top+96));
  let focusX=level.center.x,focusY=level.center.y-16;
  if(ending?.phase==='walk'){
   // Crossing the open west door gradually reveals the actual arena on the same world plane.
   const u=transitionEase(b.left-170,level.center.x-46,p.x);
   const near=Math.min(canvas.width/420,canvas.height/250);
   const startY=level.center.y+(canvas.height/2-Math.round(canvas.height*.57))/near;
   focusX=(p.x+52)*(1-u)+focusX*u;
   focusY=startY+(focusY-startY)*u;
   scale=near+(scale-near)*u;
  }
  const width=canvas.width/scale,height=canvas.height/scale;
  return {x:Math.round((focusX-width/2)*scale)/scale,
   y:Math.round((focusY-height/2)*scale)/scale,width,height,scale};
 }
 const mapW=GVMap.cols*GVMap.size,mapH=GVMap.rows*GVMap.size;
 const intro=entryTime===null&&bossScene?.type==='intro';
 const blend=entryTime===null&&bossScene?1-transitionEase(intro?introReturnAt:bossScene.duration-.6,bossScene.duration,bossScene.time):0;
 // A small overscan keeps the world inside the viewport during the impact kick.
 const impactAge=entryTime===null?-1:entryTime-entryImpact;
 const recoil=impactAge>=0?Math.max(0,1-impactAge/.22)**2:0;
 const kickX=7*recoil*Math.cos(impactAge*80),kickY=-5*recoil*Math.cos(impactAge*62);
 const royalIntro=intro&&level.royalAvenue;
 // On short displays, keep both the gate and some fighting room in view.
 const gridScale=level?.shop?worldScale*marketDisplayScale:worldScale;
 const baseScale=level?.royalAvenue&&canvas.height/worldScale<340
  ? Math.max(worldScale*2/3,canvas.width/mapW) : gridScale;
 const sceneScale=royalIntro
  ? Math.max(canvas.width/mapW,Math.min(baseScale*1.1,canvas.height/420,canvas.width/780))
  : baseScale*(intro?2.55:1.65);
 const scale=baseScale+(sceneScale-baseScale)*blend+baseScale*.04*recoil;
 const width=canvas.width/scale,height=canvas.height/scale;
 const pan=intro&&!royalIntro ? .23*width*transitionEase(0,.90,bossScene.time) : 0;
 const fixedShop=level.shop&&!level.hall;
 const pull=level.cameraPull;
 const followX=p?p.x+clamp(pull?.x||0,-width*.18,width*.18):mapW/2;
 const focusX=fixedShop?480:followX+((bossScene?.enemy.x??followX)-pan-followX)*blend;
 const wallPull=p&&level.royalAvenue?(pull?.wall||0)*Math.min(135,height*.39)*clamp((375-p.y)/125,0,1):0;
 const followY=p?p.y+clamp(pull?.y||0,-height*.18,height*.18)-wallPull:mapH/2;
 const sceneY=royalIntro?112:(bossScene?.enemy.y??followY)-30;
 const focusY=fixedShop?285:entryTime!==null?level.entry.landY:p?followY+(sceneY-followY)*blend:mapH/2;
 const north=level.royalAvenue?-royalHeadroom*Math.max(pull?.wall||0,royalIntro?blend:0):0;
 const origin=(focus,span,limit,min=0)=>clamp(Math.round((focus-span/2)*gridScale)/gridScale,min,limit-span);
 return {x:clamp(origin(focusX,width,mapW)+kickX,0,mapW-width),
  y:clamp(origin(focusY,height,mapH,north)+kickY,north,mapH-height),width,height,scale};
}
function screenPoint(x,y,field,view){
 return {x:field.left+(x-view.x)*field.width/view.width,y:field.top+(y-view.y)*field.height/view.height};
}
function showLootPreview(){
 const drop=mode==='play'&&nearbyItem(),panel=$('loot-preview');
 panel.hidden=!drop;
 if(!drop)return;
 const item=drop.item;
 const html=`<strong>${item.name}${uniqueBadge(item)}</strong><div>${description(item)}</div><small>${previewText(item)}</small><b>E / 互动拾取</b>`;
 if(panel.innerHTML!==html)panel.innerHTML=html;
 const field=canvas.getBoundingClientRect();
 const view=cameraView(),anchor=screenPoint(Math.round(drop.x),Math.round(drop.y),field,view);
 const anchorX=anchor.x,floorY=anchor.y,scaleY=field.height/view.height;
 const margin=6;
 const above=floorY-22*scaleY-margin-panel.offsetHeight;
 const top=above>=margin?above:floorY+2*scaleY+margin;
 panel.style.left=Math.round(clamp(anchorX-panel.offsetWidth/2,margin,window.innerWidth-panel.offsetWidth-margin))+'px';
 panel.style.top=Math.round(clamp(top,margin,window.innerHeight-panel.offsetHeight-margin))+'px';
}
const groundIcons=new Map();
if(typeof Image!=='undefined'){
 for(const name of C.illustratedItems)groundIcons.set(name,loadSprite('equipment/'+name));
}
const lootColors=['#e0e8ef','#7ee59a','#70bdff','#c493ff','#ffd16a','#ff786d'];
function drawLootLight(x,y,tier){
 const pulse=.9+.1*Math.sin(elapsed*3+x*.1);
 ctx.save();
 ctx.fillStyle=lootColors[tier-1]??lootColors[0];
 // Stack translucent bands so the beam fades toward its tip.
 for(let band=0;band<6;band++){
  const width=band<2?8:band<4?6:4;
  ctx.globalAlpha=(6-band)*.055*pulse;
  ctx.fillRect(x-width/2,y-12-(band+1)*6,width,6);
  ctx.fillRect(x-1,y-12-(band+1)*6,2,6);
 }
 for(const radius of [18,13,8]){
  ctx.globalAlpha=.13*pulse;
  ctx.beginPath();
  ctx.ellipse(x,y-10,radius,radius*.8,0,0,Math.PI*2);
  ctx.fill();
 }
 ctx.restore();
}
function drawGroundItems(){
 for(const drop of groundItems){
  const {x,y,floor}=dropPosition(drop,Math.min(1,drop.age/drop.duration));
  ctx.fillStyle='#27252c';ctx.fillRect(x-9,floor-1,18,3);
  drawLootLight(x,y,drop.item.tier);
  drawItemIcon(drop.item.name,x,y);
 }
}
function drawItemIcon(name,x,y,size=24){
  const img=groundIcons.get(name);
  if(img?.naturalWidth){ctx.imageSmoothingEnabled=false;ctx.drawImage(img,x-size/2,y-size+2,size,size);}
  else{ctx.fillStyle='#694a37';ctx.fillRect(x-8,y-13,16,12);ctx.fillStyle='#e2ba72';ctx.fillRect(x-7,y-12,14,3);ctx.fillRect(x-2,y-12,4,10);}
}
function chestGlow(q){
 const pulse=(1+Math.sin(elapsed*3))/2;
 ctx.save();
 for(let i=3;i>=1;i--){
  const radius=16+i*5+pulse*3;
  ctx.fillStyle=`rgba(255,196,80,${(.065+pulse*.045)*(chest ? .4 : 1)})`;
  ctx.beginPath();ctx.arc(q.x,q.y-4,radius,0,2*Math.PI);ctx.fill();
 }
 ctx.restore();
}
const flightDuration=.48;
function updateCoins(dt){
 for(const coin of coins){
  coin.age+=dt;
  if(coin.phase==='drop'&&coin.age>=coin.duration){coin.phase='ground';coin.age=0;}
  else if(coin.phase==='ground'&&dist(p,coin)<46&&GVMap.sight(level,p,coin)){
   coin.phase='fly';coin.age=0;
   coin.icon=document.createElement('i');
   $('coin-flights').appendChild(coin.icon);
  }else if(coin.phase==='fly'&&coin.age>=flightDuration){
   coin.icon.remove();coin.phase='paid';p.coins+=coin.value;
  }
 }
 coins=coins.filter(coin=>coin.phase!=='paid');
}
function drawCoins(view){
 let field,wallet;
 for(const coin of coins){
  if(coin.phase==='fly'){
   field??=canvas.getBoundingClientRect();
   wallet??=$('wallet').getBoundingClientRect();
   const t=clamp(coin.age/flightDuration,0,1);
   const {x:fromX,y:fromY}=screenPoint(coin.x,coin.y-4,field,view);
   const toX=wallet.left+wallet.height*.35,toY=wallet.top+wallet.height*.5;
   const arc=Math.min(95,Math.hypot(toX-fromX,toY-fromY)*.28);
   coin.icon.style.transform=`translate(${fromX+(toX-fromX)*t}px,${fromY+(toY-fromY)*t-4*arc*t*(1-t)}px)`;
   continue;
  }
  const t=coin.phase==='drop'?coin.age/coin.duration:1;
  const {x,floor,y:lifted}=dropPosition(coin,t);
  const y=lifted-4;
  ctx.fillStyle='#242027';ctx.fillRect(x-5,floor,10,2);
  ctx.fillStyle='#875326';ctx.fillRect(x-4,y-3,8,6);
  ctx.fillStyle='#ffcc53';ctx.fillRect(x-3,y-4,6,7);
  ctx.fillStyle='#fff0ad';ctx.fillRect(x-2,y-3,2,4);
 }
}
function canPause(){return mode==='play'||mode==='entry'||inMarket();}
function pause(){
 if(canPause()){
  pauseStarted=Date.now();captureRunEvent('pause_started');
  const resume=level.hall?'返回休息舱':level.shop?'返回商店':'返回战斗';
  mode='pause';modal(`<h2>暂停 / 本局构筑</h2><p>${coreSummary()}</p>${Object.keys(p.cores).map(n=>'<div>'+n+' · '+factions.describe(p,n).slice(0,p.cores[n]).join(' ')+'</div>').join('')}<p>${$('stats').textContent}</p><div class="pause-buffs">${pauseBuffs()}</div><h3>背包</h3><div class="backpack">${backpack()}</div><button onclick="openBestiary()">怪物图鉴</button> <button onclick="pause()">${resume}</button> <button onclick="quitRun()">结束本局</button>`);
 }else if(mode==='pause'){
  if(pauseStarted!==null){pausedMs+=Date.now()-pauseStarted;pauseStarted=null;captureRunEvent('pause_finished');}
  mode=level.hall?'hall':level.shop?'shop':entryTime===null?'play':'entry';shopFocus=null;close();
 }
}
function interact(){
 if(inMarket()){trade();return;}
 if(mode!=='play')return;
 const drop=nearbyItem();
 if(drop){
  groundItems.splice(groundItems.indexOf(drop),1);
  C.apply(p,drop.item);hud();showLootPreview();say(`已拾取：${drop.item.name}`);return;
 }
 if(!cleared||level.finalArena)return;
 if(secret&&level.hidden.revealed&&!chest&&dist(p,level.treasure)<65&&GVMap.sight(level,p,level.treasure)){
  chest=true;dropLoot(level.treasure,5,true);say('宝箱已开启，靠近装备可查看效果。');
 }else if(dist(p,level.exit)<65&&GVMap.sight(level,p,level.exit)){
  if(coins.some(c=>c.phase==='fly'))enteringShop=true;else shop();
 }
}
const stickZone=$('stick-zone'), joystick=$('joystick');
function resetStick(){
 stick.x=stick.y=0;stick.id=null;
 joystick.style.left=joystick.style.top=joystick.style.bottom=joystick.style.transform='';
 $('knob').style.transform='translate(0px,0px)';
}
function moveStick(e){
 const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
 const limit=r.width*.3,n=Math.max(limit,Math.hypot(dx,dy));
 stick.x=dx/n;stick.y=dy/n;
 $('knob').style.transform=`translate(${stick.x*limit}px,${stick.y*limit}px)`;
}
stickZone.addEventListener('pointerdown',e=>{
 if((mode!=='play'&&mode!=='ending'&&!inMarket())||stick.id!==null)return;
 e.preventDefault();stick.id=e.pointerId;
 const r=stickZone.getBoundingClientRect();
 joystick.style.left=(e.clientX-r.left)+'px';joystick.style.top=(e.clientY-r.top)+'px';
 joystick.style.bottom='auto';joystick.style.transform='translate(-50%,-50%)';
 stickZone.setPointerCapture(e.pointerId);
});
stickZone.addEventListener('pointermove',e=>{if(e.pointerId===stick.id)moveStick(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])stickZone.addEventListener(type,e=>{if(e.pointerId===stick.id)resetStick();});
function requestDash(){
 if(mode==='play'&&charges>0&&dash<=0)keys.dashPressed=true;
}
$('dash').addEventListener('pointerdown',e=>{e.preventDefault();requestDash();});
$('interact').onclick=interact;
$('pause').onclick=pause;
window.addEventListener('resize',()=>{keys={};resetStick();fitPixelCanvas();});
window.addEventListener('blur',()=>{keys={};resetStick();if(canPause())pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&canPause())pause();});
window.addEventListener('keydown',e=>{
 if(mode==='unattended-choice'){if(e.code==='Escape'&&!e.repeat)finishUnattendedPurchase('cancel');return;}
 if(mode==='dialogue'){if(e.code==='Escape'&&!e.repeat)closeHallDialogue();return;}
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 if(e.code==='Escape'&&!e.repeat){pause();return;}
 if(mode==='play'||mode==='ending'||inMarket()){
  if(e.code==='Space'){if(!e.repeat)requestDash();return;}
  keys[e.code]=true;if(e.code==='KeyE'&&!e.repeat)interact();
 }
});
window.addEventListener('keyup',e=>keys[e.code]=false);
// Each contact spends the lighter unit's weight on both sides.
let blockPairs=[];
const weight=unit=>unit.blockWeight??1;
const radius=unit=>unit.r??12;
function touching(a,b){
 return a.hp>0&&b.hp>0&&dist(a,b)<=radius(a)+radius(b)+.01&&GVMap.sight(level,a,b);
}
function closest(origin,units,accept){
 let best=null,distance=Infinity;
 for(const unit of units){
  const d=dist(origin,unit);
  if(!unit.transit&&unit.hp>0&&d<distance&&accept(unit)){best=unit;distance=d;}
 }
 return best;
}
function combatWorld(){
 const fields=new Map();
 const links=new Map(),used=new Map();
 function canBlock(a,b){
  if(a.transit||b.transit)return false;
  const cost=Math.min(weight(a),weight(b));
  return (used.get(a)||0)+cost<=weight(a)&&(used.get(b)||0)+cost<=weight(b);
 }
 function connect(a,b){
  if(links.get(a)?.includes(b)||!canBlock(a,b)||!touching(a,b))return;
  const cost=Math.min(weight(a),weight(b));
  for(const [unit,other] of [[a,b],[b,a]]){
   if(!links.has(unit))links.set(unit,[]);
   links.get(unit).push(other);
   used.set(unit,(used.get(unit)||0)+cost);
  }
  blockPairs.push([a,b]);
 }
 function refresh(){
  const friends=[p,...p.battle.allies],living=new Set([...friends,...enemies]);
  const previous=blockPairs;
  blockPairs=[];links.clear();used.clear();
  for(const [a,b] of previous)if(living.has(a)&&living.has(b))connect(a,b);
  const contacts=[];
  for(const e of enemies)for(const f of friends){
   if(!links.get(e)?.includes(f)&&canBlock(f,e)&&touching(f,e))contacts.push({e,f,d:dist(e,f)});
  }
  contacts.sort((a,b)=>a.d-b.d);
  for(const {e,f} of contacts)connect(f,e);
 }
 function blocker(a){return closest(a,links.get(a)||[],b=>touching(a,b));}
 function chaseTarget(a,units){return closest(a,units,b=>a.ranged||canBlock(a,b));}
 function attackTarget(a,units,range=a.attackRange??260){
  if(!a.ranged)return blocker(a);
  return closest(a,units,b=>dist(a,b)<=range&&GVMap.sight(level,a,b));
 }
 function walk(a,dx,dy,opponents){
  if(a!==p&&a.ranged&&blocker(a))return;
  const length=Math.hypot(dx,dy);
  if(!length)return;
  let step=length;
  for(const b of opponents){
   if(b.hp<=0||(!links.get(a)?.includes(b)&&!canBlock(a,b)))continue;
   const x=b.x-a.x,y=b.y-a.y,reach=radius(a)+radius(b);
   if(Math.hypot(x,y)>length+reach||!GVMap.sight(level,a,b))continue;
   const ahead=(x*dx+y*dy)/length;
   if(ahead<=0)continue;
   const side=(x*dy-y*dx)/length;
   if(Math.abs(side)>=reach)continue;
   step=Math.min(step,Math.max(0,ahead-Math.sqrt(reach*reach-side*side)));
  }
  GVMap.move(level,a,dx*step/length,dy*step/length,radius(a));
  for(const b of opponents)connect(a,b);
 }
 function roam(unit,target,opponents,dt,speed){
  if(!target||dt<=0||!speed)return;
  unit.roamTime=(unit.roamTime||0)-dt;
  if(unit.roamTime<=0){
   unit.roamSide=Math.random()<.5?-1:1;
   unit.roamTime=.45+Math.random()*.65;
  }
  const distance=dist(unit,target),reach=unit.attackRange??260;
  const radial=distance<radius(unit)+radius(target)+5?.45:distance>reach*.85?-.35:0;
  const angle=Math.atan2(unit.y-target.y,unit.x-target.x);
  const step=Math.min(dt*speed,reach*.12),beforeX=unit.x,beforeY=unit.y;
  for(const side of [unit.roamSide,-unit.roamSide]){
   const dx=(Math.cos(angle)*radial-Math.sin(angle)*side)*step;
   const dy=(Math.sin(angle)*radial+Math.cos(angle)*side)*step;
   const next={x:beforeX+dx,y:beforeY+dy};
   if(dist(next,target)>reach||!GVMap.fits(level,next.x,next.y,radius(unit))||!GVMap.sight(level,next,target))continue;
   walk(unit,dx,dy,opponents);
   if(dist(unit,{x:beforeX,y:beforeY})>.001){unit.roamSide=side;break;}
  }
 }
 return {coldGust(angle,life){sparks.push({coldGust:true,angle,life,t:life});},actionTime:slamActionTime,refresh,attackTarget,blocker,chaseTarget,walk,roam,get enemies(){return enemies;},ghostBurst(e){sparks.push({x:e.x,y:e.y,t:.48,text:'幽爆',color:'#c3e5fa'});},random:Math.random,shatter:shatterIce,max:()=>C.stats(p).max,resetRoll(){const max=C.stats(p).charges;if(charges<max)dashFlash=dashFlashDuration;charges=max;recharge=0;},
  tileSize:GVMap.size,sandFloor:(x,y)=>level.visibleFloor(x,y)&&level.walkable(x,y),
  move:(o,x,y)=>GVMap.move(level,o,x,y,o.r),sight:(a,b)=>GVMap.sight(level,a,b),
  direction(a,b){
   if(GVMap.sight(level,a,b))return Math.atan2(b.y-a.y,b.x-a.x);
   if(!fields.has(b))fields.set(b,GVMap.field(level,b));
   return GVMap.direction(level,a,b,fields.get(b));
  },
   damage(e,n,label,angle){if(enemyProtected(e))return;if(e.kind==='幽灵'){factions.burst(e,this,p);return;}C.damageEquipment(p,e);const before=e.hp,amount=takeEnemyDamage(e,n*factions.multiplier(p,e));
    showHealthLoss(e,before,elapsed,angle);
   if(amount>0)e.damageFlashAt=elapsed;
   if(label!==factions.iberiaDot)factions.applyIberia(p,e);
   if(label==='小节'||label==='乐部')spawnDamage(e,amount,'measure');
   else spawnDamage(e,amount,label===factions.iberiaDot||label==='流沙'?'arcane':'normal',label);
   if(e.hp<=0)monsterLoot(e,angle,label);}
 };
}
function enemyProtected(e){
 return e.hp<=0||e.invulnerableUntil>elapsed||e.transit||bossScene?.enemy===e||
  (e.final&&(e.final.action==='shift'||e.hp<=GVFinalBoss.damageFloor(e)));
}
function takeEnemyDamage(enemy,amount){
 const applied=enemy.final?Math.min(amount,enemy.hp-GVFinalBoss.damageFloor(enemy)):amount;
 enemy.hp-=applied;
 return applied;
}
const worldTextFont='12px "Fusion Pixel", monospace';
const worldNumberFont='8px "Fusion Pixel Numeric", "Fusion Pixel", monospace';
const damageGlyphs = {
 '0':['111','101','101','101','111'], '1':['010','110','010','010','111'],
 '2':['111','001','111','100','111'], '3':['111','001','011','001','111'],
 '4':['101','101','111','001','001'], '5':['111','100','111','001','111'],
 '6':['111','100','111','101','111'], '7':['111','001','010','010','010'],
 '8':['111','101','111','101','111'], '9':['111','101','111','001','111'],
 '-':['000','000','111','000','000']
};
const damagePalettes = {
 normal:['#fff1cb','#ffd368','#ffa14c','#ff7041'],
 measure:['#a6f6ec','#70e9d9','#43d9cb','#20c7bd'],
 arcane:['#ead9ff','#d9acff','#c684ff','#b973ff'],
 incoming:['#ffcbcb','#ffa4a3','#ff8286','#ff637c']
};
const damageLifetime=.74;
const hitBurstLife=.28;
function showHealthLoss(unit,before,start=elapsed,angle=0,incoming=false){
 if(before<=0||unit.hp>=before)return;
 if(unit.kind===bladeName&&unit.hp>0){
  while(unit.nextQuarter>0&&unit.hp<=unit.max*unit.nextQuarter/4){
   unit.kingdomQueue.push({x:p.x,y:p.y});
   unit.nextQuarter--;
  }
 }
 if(unit.healCallReady&&unit.hp>0&&unit.hp<=unit.max/2)unit.halfHealthReached=true;
 const max=unit===p?C.stats(p).max:unit.max;
 if(max>0){
  const hp=clamp(unit.hp,0,max),lost=clamp(before,0,max)-hp;
  const bar=unit===p?'player':unit.isBoss?'boss':null;
  if(lost>0)healthFragments.push({unit,bar,ally:incoming,left:hp/max,width:lost/max,at:bossBarClock});
 }
 if(unit.isBoss)unit.barBeat={at:bossBarClock,refill:false};
 const height=unit.isBoss?32:unit.kind==='强壮囚犯'?23:unit.r===6?6:16;
 sparks.push({hitBurst:true,x:unit.x,y:unit.y-height,start,angle,incoming,t:start-elapsed+hitBurstLife});
}
function drawHitBurst(s){
 const t=(elapsed-s.start)/hitBurstLife;
 if(t<0||t>=1)return;
 const snap=n=>Math.round(n/UNIT)*UNIT;
 ctx.save();
 ctx.globalAlpha=Math.min(1,(1-t)*2.4);
 if(t<.3){
  ctx.fillStyle=s.incoming?'#ff9b99':'#ffe198';
  ctx.fillRect(snap(s.x)-6*UNIT,snap(s.y)-UNIT,13*UNIT,3*UNIT);
  ctx.fillStyle='#fff6e3';
  ctx.fillRect(snap(s.x)-UNIT,snap(s.y)-5*UNIT,3*UNIT,11*UNIT);
 }
 for(let i=0;i<7;i++){
  const a=s.angle+i*Math.PI*2/7,r=(5+(i%3)*2)+(15+(i%2)*7)*t;
  const x=snap(s.x+Math.cos(a)*r),y=snap(s.y+Math.sin(a)*r-8*t+11*t*t);
  ctx.fillStyle=s.incoming?'#9d465d':'#b26a41';
  ctx.fillRect(x-UNIT,y-UNIT,4*UNIT,3*UNIT);
  ctx.fillStyle=s.incoming?'#ffaaa6':'#ffe3a2';
  ctx.fillRect(x,y-UNIT,(i%2+1)*UNIT,UNIT);
 }
 ctx.restore();
}
function spawnDamage(target,amount,kind='normal',label='',impactAt,direction){
 if(amount<=0)return;
 const value=Math.ceil(amount),tier=value<12?0:value<30?1:value<60?2:3;
 const start=impactAt??elapsed;
 const side=direction??(Math.random()<.5?-1:1);
 sparks.push({x:target.x,y:target.y,start,impactAt,t:start-elapsed+damageLifetime,
  glint:kind==='normal',digits:(kind==='incoming'?'-':'')+value,label,text:label?label+' −'+value:String(value),
  color:damagePalettes[kind][tier],size:1.65+tier*.38,side,
  vx:side*(27+Math.random()*35),vy:-(100+Math.random()*26)});
}
function drawDamage(s){
 const age=elapsed-s.start;
 if(age<0||age>=damageLifetime)return;
 const x=Math.round(s.x+s.vx*age+s.side*4),y=Math.round(s.y-14+s.vy*age+172*age*age);
 // A short overshoot followed by a smaller rebound, pivoting around the number's centre.
 const scale=age<.055?1+.65*age/.055:age<.16?1.65-.77*(age-.055)/.105:
  age<.24?.88+.12*(age-.16)/.08:1;
 const pixel=s.size*scale,width=(s.digits.length*4-1)*pixel;
 const left=x-width/2,top=y-2.5*pixel;
 ctx.save();
 ctx.globalAlpha=Math.min(1,(damageLifetime-age)/.19);
 // Outline the complete silhouette before painting the highlighted face.
 for(const outline of [true,false]){
  const edge=outline?Math.ceil(pixel*.55):0;
  for(let i=0;i<s.digits.length;i++){
   const glyph=damageGlyphs[s.digits[i]];
   for(let row=0;row<5;row++){
    ctx.fillStyle=outline?'#261c30':row===0?'#fff7eb':s.color;
    for(let col=0;col<3;col++)if(glyph[row][col]==='1'){
     const dx=left+(4*i+col)*pixel,dy=top+row*pixel;
     ctx.fillRect(Math.round(dx)-edge,Math.round(dy)-edge,
      Math.round(dx+pixel)-Math.round(dx)+2*edge,Math.round(dy+pixel)-Math.round(dy)+2*edge);
    }
   }
  }
 }
 if(s.label){ctx.textAlign='center';ctx.fillStyle=s.color;ctx.fillText(s.label,x,Math.round(top)-3);}
 ctx.restore();
}
const bellRadius=92,bellPower=.55,bellPulseLife=.42;
const frostRing=loadSprite('effects/bell-frost-ring'),windRibbon=loadSprite('effects/kjerag-wind');
const bellSprite=loadSprite('weapons/sacred-bell');
const sweepingBlades={
 [C.iberianKnife.name]:{weapon:C.iberianKnife,sprite:loadSprite('weapons/iberian-knife'),trail:loadSprite('effects/iberian-slash'),duration:.14},
 [C.ursusSword.name]:{weapon:C.ursusSword,sprite:loadSprite('weapons/ursus-sword'),trail:loadSprite('effects/ursus-slash'),duration:.34}
};
let bladeSwing=null;
function beginBladeSwing(target,rate,blade){
 const angle=Math.atan2(target.y-p.y,target.x-p.x);
 bladeSwing={at:elapsed,angle,duration:Math.min(blade.duration,rate),side:-(bladeSwing?.side??-1)};
 shot=rate;
 return bladeSwing;
}
function swordTarget(enemy,range){
 let target=enemy,nearest=enemy?dist(p,enemy):range;
 const rivets=level.finalMech?.final.shots;
 for(const bullet of rivets?.length?bullets.concat(rivets):bullets){
  if(!bullet.enemy||bullet.life<=0)continue;
  const distance=dist(p,bullet);
  if(distance<=nearest&&GVMap.sight(level,p,bullet)){target=bullet;nearest=distance;}
 }
 return target;
}
function sweepBlade(target,stats,world,blade){
 const {angle}=beginBladeSwing(target,stats.rate,blade);
 const ux=Math.cos(angle),uy=Math.sin(angle),edge=Math.cos(blade.weapon.arcDegrees*Math.PI/360);
 function inSweep(point){
  const dx=point.x-p.x,dy=point.y-p.y,distance=Math.hypot(dx,dy);
  return distance<=stats.attackRange&&dx*ux+dy*uy>=distance*edge&&GVMap.sight(level,p,point);
 }
 if(blade.weapon===C.ursusSword){
  function survivesSwing(bullet){
   if(!bullet.enemy||bullet.life<=0||!inSweep(bullet))return true;
   sparks.push({hitBurst:true,x:bullet.x,y:bullet.y,start:elapsed,angle,t:hitBurstLife});
   p.battle.brokenProjectiles=(p.battle.brokenProjectiles||0)+1;
   return false;
  }
  bullets=bullets.filter(survivesSwing);
  const mech=level.finalMech?.final;
  if(mech?.shots.length)mech.shots=mech.shots.filter(survivesSwing);
 }
 // A death may spawn a new enemy. It can be hit starting with the next swing.
 for(const enemy of [...enemies]){
  if(enemy.hp<=0||enemy.transit||!inSweep(enemy))continue;
  playerHit(enemy,stats.attack,world,undefined,Math.atan2(enemy.y-p.y,enemy.x-p.x),blade.weapon.name);
 }
}
function drawBlade(){
 const {sprite,trail,weapon}=sweepingBlades[p.weapon];
 if(!sprite?.naturalWidth)return;
 const phase=bladeSwing&&!level.shop?(elapsed-bladeSwing.at)/bladeSwing.duration:1;
 const active=phase>=0&&phase<1;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(Math.round(p.x),Math.round(p.y-8));
 if(active){
  ctx.rotate(bladeSwing.angle);ctx.scale(1,bladeSwing.side);
  if(trail?.naturalWidth){
   const frame=Math.floor(phase*4),size=trail.naturalHeight,r=weapon.range;
   ctx.drawImage(trail,frame*size,0,size,size,-r,-r,2*r,2*r);
  }
  ctx.rotate((2*phase-1)*weapon.arcDegrees*Math.PI/360);
  ctx.translate(19,0);
 }else{
  ctx.translate(bodyFacing*13,0);ctx.scale(bodyFacing,1);ctx.rotate(-Math.PI*.32);
 }
 ctx.scale(UNIT*.75,UNIT*.75);ctx.drawImage(sprite,-6,-8);
 ctx.restore();
}
const staffSprite=loadSprite('weapons/apprentice-staff');
const pulseSprite=loadSprite('weapons/sargon-pulse');
const pulseArcLife=.09,pulsePixel=UNIT*.75;
let pulseFiredAt=-Infinity,pulseAngle=0;
function nextPulseTarget(origin,candidates,range){
 return closest(origin,candidates,e=>!(e.invulnerableUntil>elapsed)&&bossScene?.enemy!==e&&
  dist(origin,e)<=range&&GVMap.sight(level,origin,e));
}
function pulseArc(x,y,endX,endY){
 const dx=endX-x,dy=endY-y,length=Math.hypot(dx,dy);
 const bends=Math.max(1,Math.ceil(length/16)),points=[{x,y}];
 for(let i=1;i<bends;i++){
  const fraction=i/bends;
  const offset=(i%2?1:-1)*(2+2*Math.sin(elapsed*31+i*2));
  points.push({x:x+dx*fraction-dy/length*offset,y:y+dy*fraction+dx/length*offset});
 }
 points.push({x:endX,y:endY});
 sparks.push({pulseArc:true,points,t:pulseArcLife});
}
function firePulse(target,rate){
 const gripX=p.x+bodyFacing*13,gripY=p.y-10;
 pulseAngle=Math.atan2(target.y-8-gripY,target.x-gripX);
 pulseFiredAt=elapsed;shot=rate;
 const tip=22*pulsePixel;
 pulseArc(gripX+tip*Math.cos(pulseAngle),gripY+tip*Math.sin(pulseAngle),target.x,target.y-8);
 return {at:elapsed,angle:pulseAngle};
}
function chainPulse(target,stats,world){
 const device=C.pulseDevice,remaining=new Set(enemies);
 let angle=firePulse(target,stats.rate).angle,scale=1;
 for(let hit=1;target&&hit<=device.targets;hit++){
  remaining.delete(target);
  playerHit(target,stats.attack,world,undefined,angle,device.name,scale);
  if(hit===device.targets||bossScene)break;
  const next=nextPulseTarget(target,remaining,device.jumpRange);
  if(!next)break;
  pulseArc(target.x,target.y-8,next.x,next.y-8);
  angle=Math.atan2(next.y-target.y,next.x-target.x);
  target=next;scale*=device.retention;
 }
}
function drawPulseDevice(){
 if(!pulseSprite?.naturalWidth)return;
 const active=!level.shop&&elapsed-pulseFiredAt<.16;
 const angle=active?pulseAngle:bodyFacing>0?-.18:Math.PI+.18;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(Math.round(p.x+bodyFacing*13),Math.round(p.y-10));ctx.rotate(angle);
 ctx.scale(pulsePixel,Math.cos(angle)<0?-pulsePixel:pulsePixel);
 ctx.drawImage(pulseSprite,-7,-10);ctx.restore();
}
function drawPulseArc(s){
 ctx.save();ctx.globalAlpha=Math.min(1,1.5*s.t/pulseArcLife);
 for(let i=1;i<s.points.length;i++){
  const a=s.points[i-1],b=s.points[i];
  const dx=b.x-a.x,dy=b.y-a.y,steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/UNIT));
  for(let j=0;j<=steps;j++){
   const x=Math.round((a.x+dx*j/steps)/UNIT)*UNIT,y=Math.round((a.y+dy*j/steps)/UNIT)*UNIT;
   ctx.fillStyle='#447e89';ctx.fillRect(x,y,2*UNIT,2*UNIT);
   ctx.fillStyle='#d6fff1';ctx.fillRect(x,y,UNIT,UNIT);
  }
 }
 ctx.restore();
}
const staffRay=loadSprite('effects/apprentice-ray');
const staffPixel=UNIT*.75,staffBeamLife=.22;
let staffCastAt=-Infinity,staffAngle=0;
function castStaff(target,rate){
 const gripX=p.x+bodyFacing*15,gripY=p.y-11;
 const endX=target.x,endY=target.y-8;
 staffAngle=Math.atan2(endY-gripY,endX-gripX);
 staffCastAt=elapsed;shot=rate;
 const tip=17*staffPixel;
 sparks.push({staffBeam:true,t:staffBeamLife,x:gripX+tip*Math.cos(staffAngle),
  y:gripY+tip*Math.sin(staffAngle),endX,endY});
}
function drawStaff(){
 if(!staffSprite?.naturalWidth)return;
 const idle=bodyFacing>0?-Math.PI*.42:-Math.PI*.58;
 const recoil=level.shop?0:clamp(1-(elapsed-staffCastAt)/.32,0,1);
 const turn=Math.atan2(Math.sin(staffAngle-idle),Math.cos(staffAngle-idle));
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(Math.round(p.x+bodyFacing*15),Math.round(p.y-11));
 ctx.rotate(idle+turn*Math.min(1,recoil*2)+Math.PI/2);ctx.scale(staffPixel,staffPixel);
 ctx.drawImage(staffSprite,-8,-24);ctx.restore();
}
function drawStaffBeam(s){
 const fade=clamp(s.t/staffBeamLife,0,1);
 const dx=s.endX-s.x,dy=s.endY-s.y;
 ctx.save();ctx.globalAlpha=fade;
 if(staffRay?.naturalWidth){
  ctx.save();ctx.imageSmoothingEnabled=false;
  ctx.translate(Math.round(s.x),Math.round(s.y));ctx.rotate(Math.atan2(dy,dx));
  const height=3+Math.round(6*fade);
  ctx.drawImage(staffRay,0,-Math.floor(height/2),Math.hypot(dx,dy),height);ctx.restore();
 }
 const spread=Math.round(3+10*(1-fade)),x=Math.round(s.endX),y=Math.round(s.endY);
 ctx.fillStyle='#ffe29c';
 for(const sign of [-1,1]){
  ctx.fillRect(x+sign*spread-1,y-1,3,2);
  ctx.fillRect(x-1,y+sign*spread-1,2,3);
 }
 ctx.restore();
}
let bellSwungAt=-Infinity;
function ringBell(world,stats,targets){
 shot=stats.rate;bellSwungAt=elapsed;
 sparks.push({bellPulse:true,x:p.x,y:p.y,t:bellPulseLife});
 for(const enemy of targets){
  const angle=Math.atan2(enemy.y-p.y,enemy.x-p.x);
  playerHit(enemy,stats.attack*bellPower,world,elapsed,angle,'圣铃');
 }
}
function hitLancePath(x0,y0,x1,y1,power,world){
 const dx=x1-x0,dy=y1-y0,lengthSq=dx*dx+dy*dy;
 for(const enemy of enemies){
  if(enemy.hp<=0||enemy.transit||enemy.invulnerableUntil>elapsed||bossScene?.enemy===enemy||lanceDashHits.has(enemy))continue;
  const t=clamp(((enemy.x-x0)*dx+(enemy.y-y0)*dy)/lengthSq,0,1);
  const point={x:x0+t*dx,y:y0+t*dy};
  if(dist(point,enemy)>p.r+radius(enemy)||!GVMap.sight(level,point,enemy))continue;
  lanceDashHits.add(enemy);
  playerHit(enemy,power,world,elapsed,Math.atan2(dy,dx),'天马之枪冲刺');
 }
}
const lanceSprite=loadSprite('weapons/pegasus-lance');
const lanceFlashSprite=loadSprite('effects/pegasus-thrust');
const lanceWakeSprite=loadSprite('effects/pegasus-wake');
const lanceTipDistance=58;
const lanceWakeLife=.24;
function drawLanceWake(wake){
 if(!lanceWakeSprite?.naturalWidth)return;
 const length=Math.hypot(wake.endX-wake.x,wake.endY-wake.y);
 const fade=clamp(wake.t/lanceWakeLife,0,1);
 const width=Math.round(Math.min(125,length)*(.55+.45*fade));
 if(width<3)return;
 const height=Math.round(Math.min(34,width*.54)*(.65+.35*fade));
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=fade*.92;
 ctx.translate(Math.round(wake.endX),Math.round(wake.endY-8));
 ctx.rotate(wake.angle);
 ctx.drawImage(lanceWakeSprite,-width,-Math.round(height/2),width,height);
 ctx.restore();
}
const lance={
 stabbedAt:-Infinity,angle:0,reach:0,duration:0,wake:null,
 trace(x0,y0,x1,y1,dt){
  const angle=Math.atan2(y1-y0,x1-x0);
  // Start a separate feather where a wall redirects the roll.
  if(!this.wake||this.wake.t<=0||Math.cos(this.wake.angle-angle)<.995){
   this.wake={lanceWake:true,x:x0,y:y0,angle};
   sparks.push(this.wake);
  }
  this.wake.endX=x1;this.wake.endY=y1;this.wake.t=lanceWakeLife+dt;
 },
 stab(target,rate){
  shot=rate;this.stabbedAt=elapsed;this.duration=Math.min(.32,rate);
  const dx=target.x-(p.x+bodyFacing*12),dy=target.y-p.y;
  this.angle=Math.atan2(dy,dx);this.reach=Math.max(0,Math.hypot(dx,dy)-32);
 },
 draw(){
  if(!lanceSprite?.naturalWidth)return;
  const phase=(elapsed-this.stabbedAt)/this.duration;
  const thrust=phase>=0&&phase<1;
  const angle=dash>0?Math.atan2(p.dy,p.dx):thrust?this.angle:bodyFacing===1?-Math.PI/3:-2*Math.PI/3;
  const reach=dash>0?12:thrust?this.reach*Math.min(phase/.34,(1-phase)/.66):0;
  ctx.save();ctx.imageSmoothingEnabled=false;
  const gripX=Math.round((p.x+bodyFacing*12+Math.cos(angle)*reach)/actorPixel)*actorPixel;
  const gripY=Math.round((p.y-12+Math.sin(angle)*reach)/actorPixel)*actorPixel;
  ctx.translate(gripX,gripY);
  if(thrust&&dash<=0&&!level.shop&&lanceFlashSprite?.naturalWidth){
   const strength=clamp(Math.min(phase/.27,(.88-phase)/.54),0,1);
   const width=Math.round(44+56*strength),height=Math.round(9+19*strength);
   ctx.save();ctx.rotate(angle);ctx.globalAlpha=strength;
   ctx.drawImage(lanceFlashSprite,Math.round(lanceTipDistance-width*.58),-Math.round(height/2),width,height);
   ctx.restore();
  }
  // The horizontal sprite pivots at the grip, four pixels from the left and eight from the top.
  ctx.rotate(angle);ctx.scale(actorPixel,actorPixel);
  ctx.imageSmoothingEnabled=true;
  ctx.drawImage(lanceSprite,-4,-8);
  ctx.restore();
 }
};
function thrustAt(target,rate){
 const weapon=p.weapon==='天马之枪'?lance:daggers;
 weapon.stab(target,rate);
 return {at:elapsed+weapon.duration*.34,angle:weapon.angle};
}
function drawBell(){
 if(!bellSprite?.naturalWidth)return;
 const swing=clamp((elapsed-bellSwungAt)/bellPulseLife,0,1);
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(Math.round(p.x+bodyFacing*15),Math.round(p.y-10+Math.sin(elapsed*4)));
 ctx.rotate(bodyFacing*Math.sin(swing*2*Math.PI)*(1-swing)*.8);
 ctx.drawImage(bellSprite,-9,-3,18,24);ctx.restore();
}
function drawBellPulse(s){
 if(!frostRing?.naturalWidth)return;
 const t=clamp(1-s.t/bellPulseLife,0,1);
 const radius=Math.round(12+(bellRadius-12)*(1-(1-t)**3));
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(Math.round(s.x),Math.round(s.y));
 const fade=Math.min(1,s.t/.18);
 ctx.save();
 ctx.globalAlpha=fade;
 ctx.rotate(t*Math.PI/7);
 ctx.drawImage(frostRing,-radius,-radius,radius*2,radius*2);
 ctx.restore();
 const innerRadius=Math.round(radius*.72);
 ctx.globalAlpha=fade*.68;
 ctx.rotate(Math.PI/4-t*Math.PI/6);
 ctx.drawImage(frostRing,-innerRadius,-innerRadius,innerRadius*2,innerRadius*2);
 ctx.restore();
}
function drawColdGust(s,view){
 if(!windRibbon?.naturalWidth)return;
 const age=s.life-s.t,dx=Math.cos(s.angle),dy=Math.sin(s.angle);
 const fade=Math.min(1,age/.12,s.t/.24);
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(let i=0;i<22;i++){
  const phase=(age*(.84+(i%3)*.15)+i*.381966)%1;
  const travel=(phase-.5)*210;
  const x=view.x+((i*.618034+.13)%1)*view.width+dx*travel;
  const y=view.y+((i*.414214+.27)%1)*view.height+dy*travel;
  if(!level.visibleFloor(Math.floor(x/40),Math.floor(y/40)))continue;
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(s.angle);
  const width=46+i%4*11,height=Math.round(width*windRibbon.height/windRibbon.width);
  ctx.globalAlpha=fade*Math.sin(Math.PI*phase)*.8;
  ctx.drawImage(windRibbon,-width/2,-height/2,width,height);ctx.restore();
 }
 ctx.restore();
}
function playerHit(enemy,power,world,impactAt,angle,source,damageScale=1){
 if(enemyProtected(enemy))return;
 if(enemy.kind==='幽灵'){factions.burst(enemy,world,p);return;}
 const damage=C.damage(power,factions.enemyDefense(enemy))*factions.multiplier(p,enemy)*damageScale;
 C.damageEquipment(p,enemy);
 if(source==='圣铃'&&world.random()<.5){
  const stacks=factions.rank(p,'谢拉格')?factions.layers(p,'谢拉格'):0;
  factions.applyCold(enemy,stacks);
 }
 factions.hit(p,enemy,world);
 if(source===C.pulseDevice.name){
  enemy.status.stun=Math.max(enemy.status.stun||0,C.pulseDevice.stunTime);
 }
 const before=enemy.hp;
 const applied=takeEnemyDamage(enemy,damage);
 showHealthLoss(enemy,before,impactAt,angle);
 if(applied>0&&impactAt===undefined)enemy.damageFlashAt=elapsed;
 spawnDamage(enemy,applied,'normal','',impactAt);
 if(enemy.hp<=0)monsterLoot(enemy,angle,source);
}
function drawCrystalBurst(s){
 const t=1-s.t/s.life;
 ctx.save();
 ctx.globalAlpha=Math.min(1,s.t*7);
 for(let i=0;i<9;i++){
  const a=s.angle+i*2.4,reach=(12+(i%4)*5)*t;
  ctx.save();
  ctx.translate(Math.round(s.x+Math.cos(a)*reach),Math.round(s.y+Math.sin(a)*reach+11*t*t));
  ctx.rotate(a+t*(i%2?2:-2));
  ctx.fillStyle='#180f21';ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(0,-3);ctx.lineTo(7,0);ctx.lineTo(-1,3);ctx.closePath();ctx.fill();
  ctx.fillStyle='#b56b96';ctx.fillRect(-2,-2,5,1);
  ctx.restore();
 }
 ctx.restore();
}
function advanceCrystal(b,dt){
 const time=Math.min(dt,b.life),length=Math.hypot(b.vx,b.vy)*time;
 const steps=Math.max(1,Math.ceil(length/4));
 for(let i=0;i<steps;i++){
  const end={x:b.x+b.vx*time/steps,y:b.y+b.vy*time/steps};
  const wall=!GVMap.sight(level,b,end);
  if(!wall){b.x=end.x;b.y=end.y;}
  const victim=wall?null:nearestFriendly(b,3);
  if(wall||victim){
   if(b.spike)sparks.push({crystalBurst:true,x:b.x,y:b.y,angle:Math.atan2(b.vy,b.vx),life:.36,t:.36});
   if(victim)hurtFriendly(victim,b.attack*(b.spike&&victim===p&&inKingdom(p)?2:1));
   b.life=0;return;
  }
  if(b.spike){
   b.orbDistance=(b.orbDistance??0)+length/steps;
   if(b.orbDistance>=82){
    b.orbDistance-=82;
    for(const side of [-1,1])bullets.push({enemy:true,crystalOrb:true,x:b.x,y:b.y,
     vx:-side*b.vy*.36,vy:side*b.vx*.36,attack:b.attack*.4,life:.8});
   }
  }
 }
 b.life-=time;
}
function nearestFriendly(origin,hitRadius){
 let target=null,best=Infinity;
 function consider(unit,radius){
  if(unit.hp<=0)return;
  const distance=dist(origin,unit);
  if(distance<best&&(hitRadius===undefined||distance<radius+hitRadius)){target=unit;best=distance;}
 }
 consider(p,12);
 for(const ally of p.battle.allies)consider(ally,ally.r);
 return target;
}
const attackFlashDuration=.10;
const meleeLungeReach=32,meleeLungeSpeed=240;
const lungeDustLife=.26;
function traceLunge(e,lunge,x,y){
 if(e.phase||Math.hypot(e.x-x,e.y-y)<.01)return;
 if(!lunge.dust){
  lunge.dust={lungeDust:true,x,y,angle:lunge.angle,born:elapsed,wide:e.kind==='强壮囚犯'};
  sparks.push(lunge.dust);
 }
 lunge.dust.endX=e.x;lunge.dust.endY=e.y;
 lunge.dust.lastMove=elapsed;lunge.dust.t=lungeDustLife;
}
function drawLungeDust(s){
 const fade=clamp((elapsed-s.lastMove)/lungeDustLife,0,1);
 const travel=Math.hypot(s.endX-s.x,s.endY-s.y);
 const ux=Math.cos(s.angle),uy=Math.sin(s.angle);
 const spread=s.wide?1.35:1,age=elapsed-s.born;
 const snap=n=>Math.round(n/UNIT)*UNIT;
 ctx.save();
 ctx.globalAlpha=1-fade;
 // Two scuffs and a broken centre streak follow the feet along the travelled segment.
 for(let lane=-1;lane<=1;lane++){
  const side=lane*(9+fade*5)*spread,back=lane===0?12:7;
  const length=12+travel*.55,steps=Math.ceil(length/UNIT);
  for(let j=0;j<steps;j++){
   if(lane===0&&(j%6<2))continue;
   const along=travel-back-j*UNIT-fade*5;
   const x=snap(s.x+ux*along-uy*side),y=snap(s.y+uy*along+ux*side);
   ctx.fillStyle=j<steps*.55?'#ced9d7':'#829da3';
   ctx.fillRect(x,y,2*UNIT,UNIT);
  }
 }
 for(let i=0;i<6;i++){
  const side=(i%2?1:-1)*(6+i*1.6+age*21)*spread;
  const back=9+(i>>1)*5+age*18;
  const x=snap(s.x-ux*back-uy*side),y=snap(s.y-uy*back+ux*side-age*12);
  const size=Math.max(1,Math.round((3+(i%3))*(1-fade)))*UNIT;
  ctx.fillStyle='#697e88';
  ctx.fillRect(x-UNIT,y,size+2*UNIT,size);
  ctx.fillStyle='#b5c5c3';
  ctx.fillRect(x,y-UNIT,size,Math.max(UNIT,size-UNIT));
 }
 ctx.restore();
}
const rushSpikeSpacing=32,rushSpikeRadius=7,rushSpikeDamage=16;
const rushSpikeRise=.18,rushSpikeEnd=rushSpikeRise+3,rushSpikeLife=rushSpikeEnd+.24;
const jesseltonRushCount=5;
function rushWindup(remaining){return remaining===jesseltonRushCount?.68:.44;}
function withinSweep(point,x,y,dx,dy,reach,from=0,to=1){
 const squared=dx*dx+dy*dy;
 const t=squared?clamp(((point.x-x)*dx+(point.y-y)*dy)/squared,from,to):from;
 return Math.hypot(point.x-x-t*dx,point.y-y-t*dy)<=reach;
}
function leaveRushSpikes(rush,start,dx,dy,length){
 if(!length)return;
 let offset=rush.nextSpike;
 for(;offset<=length;offset+=rushSpikeSpacing){
  const x=start.x+dx*offset/length,y=start.y+dy*offset/length;
  if(GVMap.fits(level,x,y,rushSpikeRadius)){
   const look=Math.cos(rush.angle)<0?-1:1;
   (level.rushSpikes??=[]).push({x,y,born:elapsed,look,frame:rush.distance>48?2:3});
  }
 }
 rush.nextSpike=offset-length;
}
function updateRushSpikes(walkX,walkY,walkTime){
 const spikes=level.rushSpikes;
 if(!spikes?.length)return;
 level.rushSpikes=spikes.filter(s=>elapsed-s.born<rushSpikeLife);
 if(walkTime<=0||inv>0||cleared)return;
 // Only sweep the part of this update spent walking or standing, after a possible roll.
 const start=elapsed-walkTime;
 for(const spike of level.rushSpikes){
  const from=Math.max(0,(spike.born+rushSpikeRise-start)/walkTime);
  const to=Math.min(1,(spike.born+rushSpikeEnd-start)/walkTime);
  if(from<to&&withinSweep(spike,walkX,walkY,p.x-walkX,p.y-walkY,rushSpikeRadius+radius(p),from,to)){
   hurt(rushSpikeDamage);return;
  }
 }
}
function jesseltonRush(e,friends,dt){
 if(!e.rush){
  e.rush={remaining:jesseltonRushCount,windup:rushWindup(jesseltonRushCount)};
 }
 const rush=e.rush;
 if(rush.windup!==undefined){
  if(rush.angle===undefined){
   const target=nearestFriendly(e);
   if(!target){e.rush=null;e.specialCd=1;return false;}
   rush.angle=Math.atan2(target.y-e.y,target.x-e.x);
   e.look=Math.cos(rush.angle)<0?-1:1;
  }
  rush.windup-=dt;
  if(rush.windup>0)return true;
  delete rush.windup;
  rush.distance=190;rush.nextSpike=rushSpikeSpacing/2;rush.hit=new Set();e.attackFlashUntil=elapsed+attackFlashDuration;
 }
 const start={x:e.x,y:e.y},step=Math.min(540*dt,rush.distance);
 GVMap.move(level,e,Math.cos(rush.angle)*step,Math.sin(rush.angle)*step,e.r);
 const dx=e.x-start.x,dy=e.y-start.y,length=Math.hypot(dx,dy);
 if(length&&rush.distance===190)e.rushFlare={...start,angle:rush.angle,born:elapsed};
 leaveRushSpikes(rush,start,dx,dy,length);
 for(const unit of friends){
  if(unit.hp<=0||rush.hit.has(unit))continue;
  if(!withinSweep(unit,start.x,start.y,dx,dy,e.r+radius(unit)))continue;
  rush.hit.add(unit);hurtFriendly(unit,factions.enemyAttack(e));
 }
 rush.distance-=step;
 if(rush.distance<.01||length+.01<step){
  e.rushFlare={x:e.x,y:e.y,angle:rush.angle,born:elapsed};
  if(--rush.remaining){rush.windup=rushWindup(rush.remaining);delete rush.angle;}
  else{e.rush=null;e.specialCd=6;}
 }
 return true;
}
function enemyAttackPeriod(e){
 if(e.bloodPhase)return e.attackPeriod;
 if(e.kind===tentacleMage.kind)return 3.2;
 return e.ranged&&!isPrisoner(e)&&!e.phase?1.6:e.attackPeriod;
}
function attackWarningDuration(e){
 if(e.kind===slammer.kind)return slam.windup;
 if(e.kind==='特种炮兵'&&e.ranged)return 1.25;
 if(e.kind==='军犬')return .11;
 return enemyAttackPeriod(e)*.12;
}
const mageDecayTicks=3,mageDecayDamage=4;
function traceMageBeam(map,origin,angle,friends,monsters){
 const receivers=new Set(friends);
 const targets=[...friends,...monsters.filter(unit=>unit!==origin&&!unit.transit)];
 let x=origin.x,y=origin.y,dx=Math.cos(angle),dy=Math.sin(angle),remaining=780;
 const points=[{x,y}],epsilon=.001;
 let hit=null;
 for(let segment=0;segment<3&&remaining>epsilon;segment++){
  let distance=remaining,normal=null,victim=null;
  // Slab entry gives the first contacted face and handles diagonal corner hits.
  function box(left,top,right,bottom,reflect){
   if((Math.abs(dx)<1e-9&&(x<=left||x>=right))||(Math.abs(dy)<1e-9&&(y<=top||y>=bottom)))return;
   const tx=Math.abs(dx)<1e-9?[-Infinity,Infinity]:[(left-x)/dx,(right-x)/dx];
   const ty=Math.abs(dy)<1e-9?[-Infinity,Infinity]:[(top-y)/dy,(bottom-y)/dy];
   const ax=Math.min(...tx),ay=Math.min(...ty),near=Math.max(ax,ay);
   if(near<0||near>distance||near>Math.min(Math.max(...tx),Math.max(...ty)))return;
   distance=near;
   normal=reflect?{x:ax>=ay-epsilon?-Math.sign(dx):0,y:ay>=ax-epsilon?-Math.sign(dy):0}:null;
  }
  const size=GVMap.size;
  for(let row=0;row<GVMap.rows;row++)for(let col=0;col<GVMap.cols;col++){
   if(!map.floor(col,row))box(col*size,row*size,(col+1)*size,(row+1)*size,true);
   else{
    const base=map.blockers?.[row*GVMap.cols+col];
    if(base)box(base.left,base.top,base.right,base.bottom,false);
   }
  }
  for(const unit of targets){
   if(unit.hp<=0)continue;
   const ox=x-unit.x,oy=y-unit.y,along=-(ox*dx+oy*dy);
   const disc=along*along-ox*ox-oy*oy+radius(unit)**2;
   if(disc<=0)continue;
   const t=along-Math.sqrt(disc);
   // A ray starting inside its first target makes immediate contact.
   const touch=t<0&&segment===0&&along+Math.sqrt(disc)>0?0:t;
   if(touch<0||touch>=distance)continue;
   distance=touch;victim=unit;
   const nx=x+dx*touch-unit.x,ny=y+dy*touch-unit.y,length=Math.hypot(nx,ny);
   normal=t<0||!length?{x:-dx,y:-dy}:{x:nx/length,y:ny/length};
  }
  x+=dx*distance;y+=dy*distance;points.push({x,y});
  if(receivers.has(victim)){hit=victim;break;}
  if(!normal)break;
  const norm=Math.hypot(normal.x,normal.y),nx=normal.x/norm,ny=normal.y/norm;
  if(!victim&&nx&&ny){dx=-dx;dy=-dy;}
  else{const dot=dx*nx+dy*ny;dx-=2*dot*nx;dy-=2*dot*ny;}
  x+=dx*epsilon;y+=dy*epsilon;remaining-=distance+epsilon;
 }
 return {points,hit};
}
function castMageBeam(e,angle,friends){
 const {points,hit}=traceMageBeam(level,e,angle,friends,enemies);
 sparks.push({mageBeam:points,t:.24});
 if(!hit)return;
 hurtWithDecay(hit,factions.enemyAttack(e));
}
function hurtWithDecay(hit,attack){
 const hp=hit.hp;
 hurtFriendly(hit,attack);
 if(hit.hp<hp&&hit.hp>0){
  hit.decayNext??=elapsed+1;
  hit.decayTicks=mageDecayTicks;
 }
}
function advanceMageDecay(unit){
 while(unit.decayTicks>0&&unit.hp>0&&elapsed>=unit.decayNext){
  unit.decayTicks--;unit.decayNext++;
  hurtFriendly(unit,mageDecayDamage,true);
  sparks.push({x:unit.x,y:unit.y-15,text:'凋亡',color:'#dca5de',t:.5});
 }
 if(!unit.decayTicks)delete unit.decayNext;
}
function drawMageBeam(s){
 ctx.save();ctx.globalAlpha=Math.min(1,s.t*7);
 ctx.beginPath();
 s.mageBeam.forEach(({x,y},i)=>{if(i)ctx.lineTo(x,y-8);else ctx.moveTo(x,y-8);});
 for(const [width,color] of [[7,'#75224d'],[4,'#ef4272'],[1.5,'#fff1cf']]){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 }
 ctx.restore();
}
function slamActionTime(unit,dt){
 const slowedTime=clamp((unit.slamUntil??0)-(elapsed-dt),0,dt);
 return dt-slowedTime*slam.slow;
}
function slamGround(e,point,friends){
 sparks.push({...point,slamImpact:true,t:.32});
 for(const unit of friends){
  if(unit.hp<=0||dist(point,unit)>slam.radius+radius(unit)||!GVMap.sight(level,point,unit))continue;
  const before=unit.hp;
  hurtFriendly(unit,factions.enemyAttack(e));
  if(unit.hp>0&&unit.hp<before){
   unit.slamUntil=elapsed+slam.duration;
   sparks.push({x:unit.x,y:unit.y-20,text:'迟缓',color:'#deacd5',t:.65});
  }
 }
 const count=5+Math.floor(Math.random()*3),rotation=Math.random()*Math.PI*2;
 for(let i=0;i<count;i++){
  const angle=rotation+(i+(Math.random()-.5)*.55)*2*Math.PI/count;
  const dx=Math.cos(angle),dy=Math.sin(angle);
  const origin={x:point.x+dx*20,y:point.y+dy*20};
  if(GVMap.sight(level,point,origin))bullets.push({...origin,enemy:true,spell:true,
   vx:dx*slam.orbSpeed,vy:dy*slam.orbSpeed,attack:factions.enemyAttack(e)*.45,life:4});
 }
}
const summonHitProtection=.25;
function hurtFriendly(unit,n,ongoing=false){
 if(unit===p){hurt(n,ongoing);return;}
 if((!ongoing&&unit.protectedUntil>elapsed)||unit.hp<=0||n<=0)return;
 const before=unit.hp;
 unit.hp=Math.max(0,unit.hp-n);
 showHealthLoss(unit,before,elapsed,0,true);
 if(!ongoing)unit.protectedUntil=elapsed+summonHitProtection;
 spawnDamage(unit,n,'incoming');
}
function hurt(n,ongoing=false){
 if(mode==='finalVictory'||(!ongoing&&(inv>0||dash>0))||n<=0||p.hp<=0)return;
 const before=p.hp;
 p.hp=Math.max(0,p.hp-n);
 showHealthLoss(p,before,elapsed,0,true);
 if(!ongoing)inv=.65;
 spawnDamage(p,n,'incoming');
 if(p.hp===0){
  mode='dead';
  if(level.finalArena){
   captureRunEvent('run_ended',{outcome:'defeat',stage:'真结局首领战',phase:level.finalMech.final.phase});
   showFinalResult(false);
  }else{
   captureRunEvent('run_ended',{outcome:'defeat'});
   modal(`<h2>这次，止步于此。</h2><p>抵达第 ${room} 关。下一次尝试新的构筑。</p><button onclick="start()">重新出发</button>`);
  }
 }
}
function movementInput(){
 let x=+!!(keys.KeyD||keys.ArrowRight)-+!!(keys.KeyA||keys.ArrowLeft);
 let y=+!!(keys.KeyS||keys.ArrowDown)-+!!(keys.KeyW||keys.ArrowUp);
 if(!x&&!y){x=stick.x;y=stick.y;}
 const len=Math.hypot(x,y);
 if(len>1){x/=len;y/=len;}
 return {x,y,len};
}
function update(dt,sceneDt=dt){
 if(mode==='timepiece'){
  if(document.hidden)return;
  timepieceElapsed+=sceneDt;
  if(timepieceDisplaySlot!==-1&&timepieceElapsed>=timepieceBlackAt){
   // The purchase has already settled. Change the visible stall and HUD behind the fully dark frame.
   timepieceDisplaySlot=-1;speechUntil=0;shopFocus=null;hud();updateShopPrompt();
  }
  drawTimepieceMessage();
  if(timepieceElapsed>=timepieceDuration)returnToMarket();
  return;
 }
 if(mode==='ending'){updateEnding(document.hidden?0:dt);return;}
 if(mode==='finalVictory'){updateFinalVictory(document.hidden?0:dt);return;}
 if(mode==='dialogue'){shopClock+=dt;poseTime+=dt;return;}
 if(inMarket()){updateShop(dt);return;}
 if(mode==='entry'){advanceEntry(sceneDt);return;}
 if(mode!=='play')return;
 updateBossCamera(dt);
 const uiDt=bossScene?sceneDt:dt;
 advanceHealthFeedback(uiDt);
 if(bossScene){
  keys.dashPressed=false;
  bossScene.time+=uiDt;
  if(bossScene.type==='intro')drawBossIntro();
  drawHudLoss('player');
  drawBossHealth(bossScene.enemy);
  if(bossScene.time>=bossScene.duration){
   if(bossScene.type==='transform'){
    const arrivals=[
     [300,160,'射手囚犯'],[480,120,'术士囚犯'],[660,160,'普通囚犯'],[680,300,'射手囚犯'],
     [660,440,'术士囚犯'],[480,510,'囚犯拳手'],[300,440,'射手囚犯'],[280,300,'术士囚犯']
    ];
    for(const [x,y,kind] of arrivals)liberatePrisoner(addEncounterEnemy({x,y},kind,null,false,true));
   }
   $('boss-intro').hidden=true;
   bossScene=null;
  }
  return;
 }
 dashFlash=Math.max(0,dashFlash-dt);elapsed+=dt;const world=combatWorld();world.refresh();if(!cleared)factions.advance(p,dt,world);else factions.advanceAllies(p.battle,dt,world);
 if(mode==='finalVictory')return;
 p.battle.dashBoostRemaining=Math.max(0,p.battle.dashBoostRemaining-dt);
 let s=C.stats(p);inv-=dt;const actionDt=slamActionTime(p,dt)*(inKingdom(p)?.40:1);shot-=actionDt;daggers.remaining=Math.max(0,daggers.remaining-actionDt);if(charges<s.charges){recharge+=dt;if(recharge>=s.cooldown){charges++;recharge=charges<s.charges?recharge-s.cooldown:0;dashFlash=dashFlashDuration;}}else recharge=0;p.hp=clamp(p.hp+s.regen*dt,1,s.max);const {x,y,len}=movementInput();if(len)facing=Math.atan2(y,x);if(Math.abs(x)>.05)bodyFacing=x<0?-1:1;const dashPressed=keys.dashPressed;keys.dashPressed=false;
 if(dashPressed&&charges>0&&dash<=0){
  charges--;inv=Math.max(inv,factions.roll(p));
  if(p.buffs.突袭>0)p.battle.dashBoostRemaining=C.dashBoostDuration(p);
  lanceDashHits.clear();lance.wake=null;
  s=C.stats(p);dash=rollDuration;rollLanding={x:p.x,y:p.y};rollFacing=bodyFacing;
  p.dx=Math.cos(facing);p.dy=Math.sin(facing);
 }
const beforeX=p.x,beforeY=p.y;
const rollTime=Math.min(dt,dash);
if(rollTime>0){
 const distance=s.dash*rollTime/rollDuration;
 const onStep=s.dashAttack?(x0,y0,x1,y1)=>{
  lance.trace(x0,y0,x1,y1,dt);
  hitLancePath(x0,y0,x1,y1,s.dashAttack,world);
 }:null;
 GVMap.move(level,p,p.dx*distance,p.dy*distance,p.r,rollLanding,onStep);
 dash-=rollTime;
 if(dash===0){p.x=rollLanding.x;p.y=rollLanding.y;}
}
const walkTime=dt-rollTime;
const walkX=p.x,walkY=p.y;
if(rollTime>0)level.glide=null;
if(walkTime>0){
 const speed=190*s.moveMultiplier;
 let vx=x*speed,vy=y*speed;
 if(level.theme==='snowfield'){
  if(level.icyAt(p.x,p.y)){
   const grip=1-Math.exp(-(len?3.2:1.65)*walkTime);
   vx=(level.glide?.x||0)*(1-grip)+vx*grip;
   vy=(level.glide?.y||0)*(1-grip)+vy*grip;
   if(!len&&Math.hypot(vx,vy)<2)vx=vy=0;
  }
  level.glide={x:vx,y:vy};
 }
 const stride=slamActionTime(p,walkTime)*(inKingdom(p)?.40:1);
 GVMap.move(level,p,vx*stride,vy*stride,p.r);
 if(level.glide){
  if(Math.abs(p.x-walkX)<.001)level.glide.x=0;
  if(Math.abs(p.y-walkY)<.001)level.glide.y=0;
 }
}
updateRushSpikes(walkX,walkY,walkTime);
if(mode==='dead'){hud();return;}
world.refresh();
const moved=Math.hypot(p.x-beforeX,p.y-beforeY)>.01;
poseTime=moved===walking?poseTime+dt:0;
walking=moved;
if(GVMap.explore(level,p))say('发现隐藏房间！清场后可开启里面的宝箱。');
if(level.theme==='snowfield')trackSnowSteps(walkX,walkY,p.x,p.y);
const wieldingBell=p.weapon==='圣铃';
const wieldingStaff=p.weapon===C.apprenticeStaff.name;
const wieldingPulse=p.weapon===C.pulseDevice.name;
const blade=sweepingBlades[p.weapon];
const bellTargets=wieldingBell&&shot<=0?enemies.filter(e=>e.hp>0&&!e.transit&&dist(p,e)<=bellRadius&&GVMap.sight(level,p,e)):[];
let target;
if(wieldingBell)target=bellTargets[0];
else if(wieldingPulse)target=shot<=0?nextPulseTarget(p,enemies,s.attackRange):null;
else target=world.attackTarget(p,enemies,s.attackRange);
if(blade?.weapon===C.ursusSword&&shot<=0)target=swordTarget(target,s.attackRange);
if(wieldingBell&&target)ringBell(world,s,bellTargets);
else if(wieldingPulse&&target&&shot<=0)chainPulse(target,s,world);
else if(blade&&target&&shot<=0)sweepBlade(target,s,world,blade);
else if(wieldingStaff&&target&&shot<=0){
 castStaff(target,s.rate);
 playerHit(target,s.attack,world,elapsed,staffAngle,C.apprenticeStaff.name);
}
else if(target&&shot<=0){
 const impact=thrustAt(target,s.rate);
 target.hitAt=impact.at;target.hitAngle=impact.angle;
 playerHit(target,s.attack,world,impact.at,impact.angle);
}
if(!target&&shot<=0){
 const objects=level.props.filter(q=>q.hp>0).map(q=>{const center={x:q.x+20+(q.offsetX||0),y:q.y+20+(q.offsetY||0)};const base=GVMap.propBase(q);const edge={x:clamp(p.x,base.left-1,base.right+1),y:clamp(p.y,base.top-1,base.bottom+1)};return {prop:q,...center,edge};});
 const wall=level.breakables.filter(w=>w.hp>0).map(w=>({...w,wall:w,edge:{x:p.x+(w.x-p.x)*.35,y:p.y+(w.y-p.y)*.35}}));
 const object=[...objects,...wall].filter(q=>dist(p,q)<64&&GVMap.sight(level,p,q.edge)).sort((a,b)=>dist(p,a)-dist(p,b))[0];
 if(object){
  const struck=object.prop||object.wall;
  if(wieldingBell){
   ringBell(world,s,[]);struck.impact={at:elapsed,angle:Math.atan2(object.y-p.y,object.x-p.x)};
  }else if(wieldingStaff){
   castStaff(object,s.rate);struck.impact={at:elapsed,angle:staffAngle};
  }else if(wieldingPulse)struck.impact=firePulse(object,s.rate);
  else if(blade)struck.impact=beginBladeSwing(object,s.rate,blade);
  else struck.impact=thrustAt(object,s.rate);
  if(object.prop){const broken=GVMap.damageProp(level,object.prop);
   if(broken&&object.prop.kind==='crate')dropLoot(object,1+Math.floor(Math.random()*2),Math.random()<.08);}
  else GVMap.damageWall(level,object.wall);
 }
}
for(const food of level.props)if(food.heal&&!food.collected&&p.hp<s.max){const point={x:food.x+20+(food.offsetX||0),y:food.y+20+(food.offsetY||0)};if(dist(p,point)<24&&GVMap.sight(level,p,point)){const gain=Math.min(food.heal,s.max-p.hp);p.hp+=gain;food.collected=true;sparks.push({...point,t:.7,text:`+${Math.ceil(gain)}`,color:'#8bd39c'});}}

enemies=enemies.filter(e=>e.hp>0);
for(const body of fallenEnemies)if(body.flightStep<deathFlightSteps)advanceDeathFlight(body);
const navigation=new Map(),heavyNavigation=new Map();
const cartPresent=enemies.some(e=>e.kind===supplyCart.kind&&e.hp>0);
const massCount=level.theme==='londinium'?enemies.reduce((n,e)=>n+Number(e.kind===tentacleMass.kind&&e.hp>0),0):0;
for(const e of enemies){
 if(e.hp<=0||mode!=='play'||bossScene)continue;
 if(e.final){
  GVFinalBoss.update(e,dt,{player:p,friends:[p,...p.battle.allies],bounds:level.bounds,
   fits:(x,y,r)=>GVMap.fits(level,x,y,r),movement:factions.movement(e),
   move:(dx,dy)=>GVMap.move(level,e,dx,dy,e.r),
   hit:(unit,multiplier)=>hurtFriendly(unit,factions.enemyAttack(e)*multiplier)});
  continue;
 }
 if(e.bloodPhase){updateDucare(e,dt,world,[p,...p.battle.allies]);continue;}
 if(e.kind===tentacleMass.kind){
  e.attack=e.supplyBase.attack*(cartPresent?1+supplyBonus.attack:1);
  e.speed=e.supplyBase.speed*(cartPresent?1+supplyBonus.move:1);
 }
 if(e.kind===hatredBearer.kind)updateHatred(e,massCount);
 if(e.transit){finishKingdomShift(e);continue;}
 if(isPrisoner(e)||isTownEnemy(e)||e.phase===1||e.kind==='军犬'||e.kind==='弩手'||e.kind==='盾兵'||e.kind==='特种炮兵'||e.kind==='双刀兵')e.moving=false;
 const pushTime=advanceKnockback(e,dt);
 if(e.summonPoint){
  if(elapsed-e.summonedAt<summonDuration)continue;
  launchSummonedDrone(e);
 }
 const speedFactor=factions.movement(e);
 if(!speedFactor){e.warningTarget=null;e.lunge=null;continue;}
 const chaseTime=(dt-pushTime)*speedFactor;
 const fromX=e.x,fromY=e.y;
 if(isPrisoner(e)||isTownEnemy(e)||e.kind==='军犬'||e.kind==='弩手'||e.kind==='盾兵'||e.kind==='特种炮兵'||e.kind==='双刀兵')e.poseClock+=dt*speedFactor;
 const friends=[p,...p.battle.allies];
 if(e.status?.panic>0){
  e.warningTarget=null;e.lunge=null;
  const dx=Math.cos(e.status.angle)*e.speed*chaseTime,dy=Math.sin(e.status.angle)*e.speed*chaseTime;
  if(e.ranged)world.walk(e,dx,dy,friends);
  else GVMap.move(level,e,dx,dy,e.r);
  trackPrisonerStep(e,fromX,fromY);
  continue;
 }
 if(e.kind===bladeName){
  e.moving=false;e.poseClock+=chaseTime;
  if(bladeSkills(e,chaseTime))continue;
 }
 if(e.phase===2){
  e.specialCd=Math.max(0,e.specialCd-dt);
  if(e.rush||(e.specialCd===0&&!e.warningTarget)){
   jesseltonRush(e,friends,chaseTime);
   continue;
  }
 }
 const shooterTarget=e.ranged&&world.attackTarget(e,friends);
 if(e.healCallReady&&(e.halfHealthReached||e.hp<=e.max/2)){
  e.warningTarget=null;
  e.warningPoint=null;
  e.lunge=null;
  e.healCallReady=false;
  beginDroneCall(e,e,'heal');
  continue;
 }
 if(e.kind==='弩手'&&shooterTarget&&shooterTarget.x!==e.x)e.look=Math.sign(shooterTarget.x-e.x);
 if(e.bombCallReady){
  e.droneCd-=dt;
  if(e.droneCd<=0&&!e.warningTarget&&!(elapsed-e.firedAt<.24)){
   const aim=e.ranged?shooterTarget:closest(e,friends,f=>dist(e,f)<=e.attackRange&&GVMap.sight(level,e,f));
   if(aim){
    e.bombCallReady=false;
    beginDroneCall(e,aim,'bomb');
    continue;
   }
  }
 }
 const blocker=world.blocker(e);
 const target=shooterTarget||blocker||(e.phase===2?p:e.ranged?nearestFriendly(e):world.chaseTarget(e,friends));
 if(!target&&!e.warningTarget)continue;
 if((e.kind==='盾兵'||e.kind==='双刀兵'||e.kind==='特种炮兵')&&target&&target.x!==e.x&&!e.warningTarget)e.look=Math.sign(target.x-e.x);
 if(shooterTarget){
  const shakingGlass=e.phase===1&&(e.warningTarget||elapsed-(e.attackAt??-Infinity)<.15||e.cd-dt<=attackWarningDuration(e));
  if(!shakingGlass&&e.kind!=='特种炮兵')world.roam(e,shooterTarget,friends,chaseTime,e.speed*.55);
  trackPrisonerStep(e,fromX,fromY);
  if(isPrisoner(e)&&shooterTarget.x!==e.x)e.look=Math.sign(shooterTarget.x-e.x);
 }
 else if(!blocker&&!e.warningTarget){
  const fields=e.heavy?heavyNavigation:navigation;
  if(!fields.has(target))fields.set(target,GVMap.field(level,target,e.heavy?27:13));
  const movement=GVMap.direction(level,e,target,fields.get(target));
  if(movement!==null){
   world.walk(e,Math.cos(movement)*e.speed*chaseTime,Math.sin(movement)*e.speed*chaseTime,friends);
   trackPrisonerStep(e,fromX,fromY);
   if(e.phase===2&&Math.hypot(e.x-fromX,e.y-fromY)>.01)e.stepUntil=elapsed+.05;
  }
 }
 if(e.kind==='幽灵')continue;
 e.cd-=dt;
 const warningDuration=attackWarningDuration(e);
 if(e.cd>warningDuration)continue;
 if(!e.warningTarget){
  let victim=world.attackTarget(e,friends);
  if(!victim&&!e.ranged&&e.kind!=='盾兵'&&e.kind!==slammer.kind&&target){
   const gap=dist(e,target)-radius(e)-radius(target);
   if(gap>0&&gap<=(e.kind===bladeName?120:e.kind==='军犬'?92:meleeLungeReach)&&GVMap.clearApproach(level,e,target,radius(e))){
    victim=target;
    e.lunge={angle:Math.atan2(target.y-e.y,target.x-e.x),remaining:gap};
    if(target.x!==e.x)e.look=Math.sign(target.x-e.x);
   }
  }
  if(!victim)continue;
  e.warningPoint={x:victim.x,y:victim.y};
  e.warningTarget=victim;
  if(e.phase===1){
   const rotation=Math.random()*Math.PI*2;
   e.volleyAngles=Array.from({length:16},(_,i)=>rotation+(i+(Math.random()-.5)*.55)*Math.PI/8);
  }
  if((isTownEnemy(e)||e.kind===bladeName||e.kind==='军犬')&&victim.x!==e.x)e.look=Math.sign(victim.x-e.x);
  e.cd=warningDuration;
  continue;
 }
 if(e.cd>0)continue;
 if(e.lunge){
  const lunge=e.lunge;
  const speed=e.kind===bladeName?610:e.kind==='军犬'?520:meleeLungeSpeed;
  const step=Math.min(lunge.remaining,speed*Math.min(chaseTime,-e.cd*speedFactor));
  if(step<=0)continue;
  world.walk(e,Math.cos(lunge.angle)*step,Math.sin(lunge.angle)*step,friends);
   traceLunge(e,lunge,fromX,fromY);
  trackPrisonerStep(e,fromX,fromY);
  lunge.remaining-=step;
  if(lunge.remaining>.001&&!world.blocker(e)&&Math.hypot(e.x-fromX,e.y-fromY)>.001)continue;
  e.lunge=null;
 }
 const victim=e.warningTarget,point=e.warningPoint;
 e.warningTarget=null;
 e.warningPoint=null;
 e.attackFlashUntil=elapsed+attackFlashDuration;
 if(e.phase)e.attackAt=elapsed;
 if(e.ranged){
  const aim=Math.atan2(point.y-e.y,point.x-e.x);
  if(e.kind===tentacleMage.kind){
   castMageBeam(e,aim,friends);
  }else if(e.kind==='特种炮兵'){
   e.launchedAt=elapsed;
   const muzzle=artilleryMuzzle(e,point);
   bullets.push({rocket:true,enemy:true,x:e.x,y:e.y,vx:Math.cos(aim)*320,vy:Math.sin(aim)*320,
    remaining:dist(e,point),range:dist(e,point),offsetX:muzzle.x-e.x,offsetY:muzzle.y-e.y,
    renderAngle:Math.atan2(point.y-muzzle.y,point.x-muzzle.x),attack:factions.enemyAttack(e)*3,life:2});
   e.ranged=false;
   e.speed*=2.2;
   e.attackPeriod=.32;
  }else if(e.phase===1){
   for(const angle of e.volleyAngles){
    const speed=85+Math.random()*32;
    bullets.push({x:e.x,y:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:6,enemy:true,spell:true,attack:factions.enemyAttack(e)});
   }
  }else if(e.kind==='射手囚犯'||e.kind==='弩手'){
   if(e.kind==='弩手')e.firedAt=elapsed;
   const halfSpread=9*Math.PI/180;
   for(const angle of (e.strikes===3?[aim-halfSpread,aim+halfSpread]:[aim])){
    bullets.push({x:e.x,y:e.y,vx:Math.cos(angle)*460,vy:Math.sin(angle)*460,life:2,enemy:true,arrow:true,attack:factions.enemyAttack(e)});
   }
  }else if(e.kind==='术士囚犯'){
   const count=e.strikes===3?7:3;
   for(let i=0;i<count;i++){
    const angle=aim+(i/(count-1)-.5)*Math.PI/3;
    bullets.push({x:e.x,y:e.y,vx:Math.cos(angle)*90,vy:Math.sin(angle)*90,life:4,enemy:true,spell:true,attack:factions.enemyAttack(e)});
   }
  }else{
   bullets.push({x:e.x,y:e.y,vx:Math.cos(aim)*210,vy:Math.sin(aim)*210,life:4,enemy:true,attack:factions.enemyAttack(e)});
  }
 }else if(e.kind===slammer.kind){
  slamGround(e,point,friends);
 }else if(world.blocker(e)===victim&&dist(point,victim)<=(victim.r??12)){
  if(isPrisoner(e)||e.kind==='盾兵'||e.kind==='双刀兵'||e.kind==='特种炮兵'){
   const angle=Math.atan2(point.y-e.y,point.x-e.x);
   const edge=Math.min(victim.r??12,dist(e,victim)/2);
   sparks.push({meleeImpact:true,x:victim.x-Math.cos(angle)*edge,y:victim.y-Math.sin(angle)*edge-9,angle,t:meleeImpactDuration});
  }
  if(e.kind===tentacleMass.kind&&cartPresent)hurtWithDecay(victim,factions.enemyAttack(e));
  else hurtFriendly(victim,factions.enemyAttack(e));
 }
 if(isPrisoner(e)){
  if(point.x!==e.x)e.look=Math.sign(point.x-e.x);
  e.swingAt=e.poseClock;
  if(e.strikes===2)liberatePrisoner(e);
  else if(e.strikes<2)e.strikes++;
 }
 e.cd=enemyAttackPeriod(e);
}
if(p.decayTicks)advanceMageDecay(p);
for(const ally of p.battle.allies)if(ally.decayTicks)advanceMageDecay(ally);
updateBombDrones();
updateHealingDrones();
if(mode==='dead'){hud();return;}
updateFrostParticles(dt);
const activeBullets=bullets;
const activeBulletCount=activeBullets.length;
for(let n=0;n<activeBulletCount;n++){const b=activeBullets[n];if(b.turn){const a=Math.atan2(b.vy,b.vx)+b.turn*dt,speed=Math.hypot(b.vx,b.vy);b.vx=Math.cos(a)*speed;b.vy=Math.sin(a)*speed;}if(b.spike||b.crystalOrb){advanceCrystal(b,dt);continue;}if(b.rocket){advanceRocket(b,dt);continue;}const end={x:b.x+b.vx*dt,y:b.y+b.vy*dt};if(!GVMap.sight(level,b,end)){b.life=0;continue;}b.x=end.x;b.y=end.y;b.life-=dt;if(b.enemy){const unit=nearestFriendly(b,3);if(unit){if(b.crimson)hitBloodProjectile(b,unit);else hurtFriendly(unit,b.attack);b.life=0;}}else for(const e of enemies){if(!e.transit&&e.hp>0&&dist(b,e)<e.r+4){playerHit(e,s.attack,world,undefined,Math.atan2(b.vy,b.vx));b.life=0;break;}}}enemies=enemies.filter(e=>e.hp>0);bullets=bullets.filter(b=>b.life>0&&b.x>20&&b.x<940&&b.y>20&&b.y<580);sparks.forEach(s=>{s.t-=dt;if(s.text&&!s.digits)s.y-=dt*25;});sparks=sparks.filter(s=>s.t>0);if(!enemies.length&&!cleared)clearCombatRoom();
for(const drop of groundItems)drop.age=Math.min(drop.duration,drop.age+dt);updateCoins(dt);showLootPreview();hud();if(enteringShop&&mode==='play'&&!coins.some(c=>c.phase==='fly')){enteringShop=false;shop();}}
// Fallback atlas cells are sampled at 24 native pixels per map cell.
const mapTiles=[];
let mapReady=false;
if(typeof Image!=='undefined'){
 const atlas=createGameImage();
 atlas.onload=()=>{for(let i=0;i<16;i++){
  const tile=document.createElement('canvas');tile.width=tile.height=PIXELS;
  const t=tile.getContext('2d');t.imageSmoothingEnabled=false;
  const w=atlas.naturalWidth/4,h=atlas.naturalHeight/4;
  const inset=i<2?.115:.035;
  t.drawImage(atlas,(i%4+inset)*w,(Math.floor(i/4)+inset)*h,w*(1-2*inset),h*(1-2*inset),0,0,PIXELS,PIXELS);
  mapTiles[i]??=tile;
 }mapReady=true;};
 atlas.onerror=()=>{mapReady=false;};
 atlas.src='assets/maps/prison-atlas-v2.png';
}
function tile(id,x,y,w=64,h=w){ctx.imageSmoothingEnabled=false;ctx.drawImage(mapTiles[id],Math.round(x),Math.round(y),w,h);}
// Native 24px-per-cell nearest-neighbor exports; source artwork remains untouched.
const wallImages={};
if(typeof Image!=='undefined')for(const [name,id] of [['wall-top',null],['wall-side',null],['floor',0],['floor-cracked',1],['chest-closed',12],['chest-open',13],['door-closed',null],['door-open',null]]){const img=createGameImage();img.onload=()=>{if(img.naturalWidth!==(name.startsWith('door-')?26:PIXELS)||img.naturalHeight!==(name.startsWith('door-')?32:PIXELS)){console.warn(`Pixel asset size mismatch: ${name}`);return;}if(id===null)wallImages[name]=img;else{mapTiles[id]=img;}};img.src=`assets/maps/dungeon/${name}.png`;}
function cellHash(x,y){return GVMap.materialHash(level.materialSeed,x,y);}
const wangSheets={prison:{},londinium:{},snowfield:{}};
if(typeof Image!=='undefined')for(const [theme,sheets] of Object.entries(wangSheets)){
 const families=theme==='snowfield'?['wall-side','ice']:['floor','wall-top','wall-side'];
 const folder=theme==='prison'?'dungeon':theme;
 for(const family of families){
  const image=createGameImage();
  image.onload=()=>{
   const columns=image.naturalWidth/PIXELS,rows=image.naturalHeight/PIXELS;
   sheets[family]=Array.from({length:rows},(_,row)=>Array.from({length:columns},(_,col)=>({
    image,sx:col*PIXELS,sy:row*PIXELS
   })));
  };
  image.src=`assets/maps/${folder}/wang-${family}.png`;
 }
}
const snowProps={fence:'barricade','fence-vertical':'barricade-end',crate:'supply-crate',
 barrel:'fuel-drum','field-tent':'field-tent','empty-bottles':'empty-bottles'};
const snowImages={};
const snowDrifts=typeof Image==='undefined'?null:createGameImage();
if(snowDrifts)snowDrifts.src='assets/maps/snowfield/snow-drifts.png';
if(typeof Image!=='undefined')for(const name of [...Object.values(snowProps),'stone-door-open','stone-door-closed']){
 const img=createGameImage(),size=name==='field-tent'?48:PIXELS;
 img.onload=()=>{const door=name.startsWith('stone-door');if(img.naturalWidth===(door?26:size)&&img.naturalHeight===(door?32:size))snowImages[name]=img;};
 img.src=`assets/maps/snowfield/${name}.png`;
}
const townProps={bunk:'shattered-newsstand',barrel:'dented-postbox',crate:'boarded-delivery-case',
 lamp:'buckled-lantern',drain:'blast-scar',bucket:'brick-pile',sack:'fallen-sign',
 fence:'shutter-barrier','fence-vertical':'shutter-end'};
const townImages={};
if(typeof Image!=='undefined'){
 for(const [kind,name] of Object.entries(townProps)){
  const img=createGameImage(),size=kind==='bunk'?2*PIXELS:PIXELS;
  img.onload=()=>{if(img.naturalWidth===size&&img.naturalHeight===size)townImages[name]=img;};
  img.src='assets/maps/londinium/'+name+'.png';
 }
 const shoulder=createGameImage();
 shoulder.onload=()=>{townImages['floor-0']=shoulder;};
 shoulder.src='assets/maps/londinium/floor-0.png';
}
function material(family,x,y){
 const sheet=wangSheets[level.theme]?.[family];
 if(!sheet)return null;
 level.wangMasks??=GVMap.wangMasks(level.materialSeed);
 const mask=level.wangMasks[y*GVMap.cols+x];
 const hash=cellHash(x,y)>>>2;
 let variant;
 if(level.theme==='londinium'){
  const roll=hash%24;
  variant=roll<15?0:roll<20?1:roll<22?2:3;
 }else if(family==='ice'){
  const shape=hash>>>8;
  variant=hash%6===0?4+(shape%2):shape%4;
 }else if(level.theme==='snowfield'){
  const sample=hash%3===0?hash:cellHash(Math.floor(x/3)+49,Math.floor(y/2)+37);
  variant=sample%sheet.length;
 }else{
  variant=hash%8;
  if(family==='floor'&&variant===0&&(x+y*7)%29===0)variant=8;
 }
 return sheet[variant][family==='wall-side'?mask&3:mask];
}
function drawMaterial(family,col,row){
 const tile=material(family,col,row);
 if(!tile)return false;
 const size=GVMap.size;
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(tile.image,tile.sx,tile.sy,PIXELS,PIXELS,col*size,row*size,size,size);
 return true;
}
function wall(name,x,y,w,h){
 const snow=level.theme==='snowfield';
 if(drawMaterial(name,x/GVMap.size,y/GVMap.size))return;
 const img=!snow&&wallImages[name];
 if(img){ctx.imageSmoothingEnabled=false;ctx.drawImage(img,x,y,w,h);return;}
 ctx.fillStyle=name==='wall-top'?(snow?'#e5ebfa':'#424b58'):(snow?'#618fb8':'#252c38');
 ctx.fillRect(x,y,w,h);
 if(!snow){ctx.strokeStyle='#171d27';ctx.strokeRect(x,y,w,h);}
}
const propImages={};
const debrisSprites={crate:['crate-debris-1','crate-debris-2','crate-debris-3'],
 fence:['fence-debris-1','fence-debris-2','fence-debris-3']};
if(typeof Image!=='undefined')for(const name of ['bunk','crate','barrel','lamp','drain','paper','rag','splinters','glass','oil','damp','rust','water','mold','soot','bread','apple','bucket','sack','fence','fence-vertical','debris',...debrisSprites.crate,...debrisSprites.fence,'rope','oil-large','damp-large','rust-large','water-large','mold-large','soot-large']){const img=createGameImage();img.onload=()=>{const size=name==='bunk'||name.endsWith('-large')?48:PIXELS;if(img.naturalWidth===size&&img.naturalHeight===size)propImages[name]=img;};img.src=`assets/maps/dungeon/${name}.png`;}
function drawImpactChips(x,y,age,angle,broken,stone){
 const duration=broken?.34:.23;
 if(age<0||age>=duration)return;
 const count=broken?10:4;
 for(let i=0;i<count;i++){
  const direction=angle+(i/(count-1)-.5)*(broken?4.8:2.6);
  const speed=42+(i*19)%47;
  const px=x+Math.cos(direction)*speed*age;
  const py=y+(Math.sin(direction)*speed-42)*age+175*age*age;
  ctx.fillStyle=stone?(i%2?'#74899a':'#a0b3bc'):(i%2?'#b47850':'#f5c875');
  const width=age<duration*.6?(2+i%2)*UNIT:UNIT;
  ctx.fillRect(Math.round(px/UNIT)*UNIT,Math.round(py/UNIT)*UNIT,width,UNIT);
 }
}
function drawProp(prop){
  const age=elapsed-(prop.impact?.at??-Infinity);
  const recoil=age>=0&&age<.16&&!prop.destroyed?3*UNIT*Math.sin(age/.16*2*Math.PI)*(1-age/.16):0;
  const angle=prop.impact?.angle||0;
  const x=prop.x+(prop.offsetX||0)+Math.round(Math.cos(angle)*recoil/UNIT)*UNIT;
  const y=prop.y+(prop.offsetY||0)+Math.round(Math.sin(angle)*recoil/UNIT)*UNIT;
  let img=level.theme==='snowfield'&&snowProps[prop.kind]?snowImages[snowProps[prop.kind]]:propImages[prop.kind];
  if(level.theme==='londinium'&&townProps[prop.kind])img=townImages[townProps[prop.kind]];
  if(prop.destroyed&&age>=0){
   const variants=prop.kind==='crate'?debrisSprites.crate:debrisSprites.fence;
   const index=cellHash(Math.floor(prop.x/40),Math.floor(prop.y/40))%variants.length;
   img=propImages[variants[index]]||propImages.debris;
  }
  if(img){ctx.imageSmoothingEnabled=false;ctx.drawImage(img,x,y,prop.w*40,prop.h*40);}
  else{ctx.fillStyle=prop.solid?'#7a6859':'#54626c';ctx.fillRect(x+5,y+5,prop.w*40-10,prop.h*40-10);}
  if(prop.heal){ctx.fillStyle='#8bd39c';ctx.fillRect(x+10*UNIT,y+3*UNIT,5*UNIT,UNIT);ctx.fillRect(x+12*UNIT,y+UNIT,UNIT,5*UNIT);}
  if(prop.hp>0&&prop.hp<prop.maxHp&&age>=0){ctx.fillStyle='#1c2027';for(const [dx,dy]of [[10,9],[11,10],[10,11],[9,12],[10,13]])ctx.fillRect(x+dx*UNIT,y+dy*UNIT,UNIT,UNIT);}
  if(prop.impact)drawImpactChips(x+20,y+20,age,angle,prop.destroyed,false);
}
function drawDecals(){for(const q of level.decals){const img=propImages[q.kind];if(img)ctx.drawImage(img,q.x,q.y,q.w*40,q.h*40);}}
const snowStepLength=16,snowStepLife=12;
function trackSnowSteps(fromX,fromY,toX,toY){
 const trail=level.snowTrail??={prints:[],distance:0,side:1};
 while(trail.prints.length&&elapsed-trail.prints[0].at>=snowStepLife)trail.prints.shift();
 const dx=toX-fromX,dy=toY-fromY,length=Math.hypot(dx,dy);
 if(!length)return;
 const ux=dx/length,uy=dy/length;
 const direction=(Math.round(Math.atan2(dx,-dy)/(Math.PI/4))+8)%8;
 for(let step=snowStepLength-trail.distance;step<=length;step+=snowStepLength){
  const x=fromX+ux*step-uy*trail.side*2.5*UNIT;
  const y=fromY+uy*step+ux*trail.side*2.5*UNIT+3*UNIT;
  trail.side*=-1;
  if(level.visibleFloor(Math.floor(x/40),Math.floor(y/40))&&!level.icyAt(x,y)){
   trail.prints.push({x:Math.round(x/UNIT)*UNIT,y:Math.round(y/UNIT)*UNIT,direction,at:elapsed});
   if(trail.prints.length>56)trail.prints.shift();
  }
 }
 trail.distance=(trail.distance+length)%snowStepLength;
}
// Toe, gap and heel are authored on the native grid, including the diagonal stamp.
const bootShapes=[['.ss.','sdds','sdd.','.ll.','....','.ss.','.ll.'],
                  ['...ss','..sds','..ddl','..ll.','.....','ss...','ll...']];
const bootStamps=Array.from({length:8},(_,direction)=>{
 const shape=bootShapes[direction%2],dots=[];
 shape.forEach((line,y)=>[...line].forEach((ink,x)=>{
  if(ink==='.')return;
  let px=x-2,py=y-3;
  for(let turn=0;turn<Math.floor(direction/2);turn++)[px,py]=[-py,px];
  dots.push({px,py,ink});
 }));
 return dots;
});
const printInks={d:'#607993',s:'#839bb1',l:'#e6edf1'};
function drawSnowSteps(){
 if(!level.snowTrail?.prints.length)return;
 ctx.save();
 for(const step of level.snowTrail.prints){
  ctx.globalAlpha=.85*clamp((snowStepLife-elapsed+step.at)/4,0,1);
  for(const dot of bootStamps[step.direction]){
   ctx.fillStyle=printInks[dot.ink];
   ctx.fillRect(step.x+dot.px*UNIT,step.y+dot.py*UNIT,UNIT,UNIT);
  }
 }
 ctx.restore();
}
function drawPropShadow(left,right,baseY,depth){
 // Clip stepped shadows to the visible floor, including beside hidden rooms.
 const bottom=baseY+depth;
 ctx.save();
 ctx.beginPath();
 for(let row=Math.floor(baseY/40);row<Math.ceil(bottom/40);row++){
  for(let col=Math.floor(left/40);col<Math.ceil(right/40);col++){
   if(level.visibleFloor(col,row))ctx.rect(col*40,row*40,40,40);
  }
 }
 ctx.clip();
 if(level.theme==='snowfield'){
  // Cut the shadow back toward its tip so a tent casts a low, stepped wedge.
  const width=right-left;
  for(let offset=0;offset<depth;offset+=UNIT){
   const t=offset/depth,inset=Math.round(width*t*t*.34/UNIT)*UNIT;
   ctx.fillStyle=t<.48?'rgba(50,75,110,.23)':'rgba(50,75,110,.12)';
   ctx.fillRect(left+inset+Math.round(2*t)*UNIT,baseY+offset,width-inset*2,UNIT);
  }
 }else{
  ctx.fillStyle='rgba(12,19,32,.39)';
  ctx.fillRect(left,baseY,right-left,depth-UNIT);
  ctx.fillStyle='rgba(12,19,32,.22)';
  ctx.fillRect(left+UNIT,bottom-UNIT,right-left-2*UNIT,UNIT);
 }
 ctx.restore();
}
function drawSceneShadows(){
 for(const prop of level.props){
  if(prop.collected||prop.destroyed||prop.wallMounted)continue;
  if(prop.solid){
   const base=GVMap.propBase(prop);
   const artTop=prop.y+(prop.offsetY||0);
   const depth=Math.max(3,Math.round((base.bottom-artTop)/UNIT*.26))*UNIT;
   drawPropShadow(base.left,base.right,base.bottom-UNIT,depth);
  }else if(prop.heal||prop.kind==='lamp'){
   const x=prop.x+(prop.offsetX||0),y=prop.y+(prop.offsetY||0);
   const lamp=prop.kind==='lamp';
   drawPropShadow(x+7*UNIT,x+17*UNIT,y+(lamp?24:18)*UNIT,(lamp?5:3)*UNIT);
  }
 }
 if(secret&&level.hidden.revealed){
  const q=level.treasure;
  drawPropShadow(q.x-9*UNIT,q.x+9*UNIT,q.y+8*UNIT,6*UNIT);
 }
}
function drawWallCapRim(col,row){
 // A visible floor cell and the vertical wall face immediately above it
 // both sit below the cap. Use the same visibility rule as the terrain.
 const belowCap=(x,y)=>level.visibleFloor(x,y)||level.visibleFloor(x,y+1);
 const left=belowCap(col-1,row),right=belowCap(col+1,row);
 const top=level.visibleFloor(col,row-1),bottom=belowCap(col,row+1);
 drawStoneRim(col,row,left,right,top,bottom,'#74899a');
}
function drawStoneRim(col,row,left,right,top,bottom,highlight){
 if(!(left||right||top||bottom))return;
 const x=col*40,y=row*40,edge=2*UNIT;
 ctx.fillStyle=highlight;
 if(left)ctx.fillRect(x+edge,y,UNIT,40);
 if(right)ctx.fillRect(x+40-edge-UNIT,y,UNIT,40);
 if(top)ctx.fillRect(x,y+edge,40,UNIT);
 if(bottom)ctx.fillRect(x,y+40-edge-UNIT,40,UNIT);
 ctx.fillStyle='#101522';
 if(left)ctx.fillRect(x,y,edge,40);
 if(right)ctx.fillRect(x+40-edge,y,edge,40);
 if(top)ctx.fillRect(x,y,40,edge);
 if(bottom)ctx.fillRect(x,y+40-edge,40,edge);
}
function paintSnowEdges(ink){
 // Draw only exposed boundaries. Each cross-section is 1 native pixel wide.
 // Height 0 is walkable snow, 1 is ice face, 2 is the snow shelf.
 const height=(x,y)=>level.visibleFloor(x,y)?0:level.visibleFloor(x,y+1)?1:2;
 for(let row=0;row<GVMap.rows;row++)for(let col=0;col<GVMap.cols;col++){
  const from=height(col,row);
  if(!from)continue;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
   const to=height(col+dx,row+dy);
   if(from<=to)continue;
   const x0=(col+(dx===1?1:0))*PIXELS,y0=(row+(dy===1?1:0))*PIXELS;
   const noise=k=>cellHash(dx?x0+k:y0+39,dx?y0+71:x0+k)%5-2;
   const face=from===1?material('wall-side',col,row):null;
   for(let i=0;i<PIXELS;i++){
    const k=Math.floor(i/6),t=i%6/6;
    const lip=Math.round((1-t)*noise(k)+t*noise(k+1));
    const mark=(n,length,color)=>{
     ink.fillStyle=color;
     if(dx)ink.fillRect(x0+(dx>0?n:-n-length),y0+i,length,1);
     else ink.fillRect(x0+i,y0+(dy>0?n:-n-length),1,length);
    };
    if(from===2){
     // Snow extends across the boundary in small ledges, with a blue underside.
     mark(-3,lip+4,'#dee6ee');
     mark(lip,1,i%7<4?'#f5f6f5':'#eaf0f3');
     mark(lip+1,1,to===1?'#8cb9d0':'#9fabca');
     if(noise(k)>0&&dy>=0)mark(lip+2,1,'rgba(82,112,147,.28)');
    }else{
     // The toe of the cliff breaks into blue chips and uneven cast shadow.
     const edge=Math.max(0,lip);
     if(edge){
      if(face){
       const sx=dx>0?PIXELS-edge:dx<0?0:i,sy=dy>0?PIXELS-edge:dy<0?0:i;
       ink.drawImage(face.image,face.sx+sx,face.sy+sy,dx?edge:1,dy?edge:1,x0+(dx?Math.min(0,dx*edge):i),y0+(dy?Math.min(0,dy*edge):i),dx?edge:1,dy?edge:1);
      }else mark(0,edge,'#5782a5');
     }
     mark(edge,1,'#4d7199');
     mark(edge+1,dy>0?2:1,'rgba(63,91,128,.25)');
    }
   }
  }
 }
}
function drawSnowEdges(){
 const visibility=(level.hidden.open?1:0)+(level.hidden.revealed?2:0)+(wangSheets.snowfield['wall-side']?4:0);
 if(!level.snowEdgeLayer||level.snowEdgeVisibility!==visibility){
  if(!document.createElement){
   ctx.save();ctx.scale(UNIT,UNIT);paintSnowEdges(ctx);ctx.restore();return;
  }
  const layer=document.createElement('canvas');
  layer.width=GVMap.cols*PIXELS;layer.height=GVMap.rows*PIXELS;
  paintSnowEdges(layer.getContext('2d'));
  level.snowEdgeLayer=layer;level.snowEdgeVisibility=visibility;
 }
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(level.snowEdgeLayer,0,0,GVMap.cols*40,GVMap.rows*40);
}
function drawSnowSurface(col,row,cap){
 if(!snowDrifts?.naturalWidth)return false;
 const cols=snowDrifts.naturalWidth/PIXELS,rows=snowDrifts.naturalHeight/(2*PIXELS);
 const seed=level.materialSeed;
 const sx=((col+seed%cols)%cols)*PIXELS;
 const sy=((row+(seed>>>8)%rows)%rows+(cap?rows:0))*PIXELS;
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(snowDrifts,sx,sy,PIXELS,PIXELS,col*40,row*40,40,40);
 return true;
}
const royalArt={};
const royalHeadroom=3*GVMap.size;
if(typeof Image!=='undefined')for(const name of ['paving','gate-closed','gate-open','lamp']){
 const image=createGameImage();image.src='assets/maps/londinium/royal-'+name+'.png';royalArt[name]=image;
}
function drawRoyalLamp({x,y}){
 const lamp=royalArt.lamp;
 if(!lamp?.naturalWidth)return;
 ctx.imageSmoothingEnabled=false;
 ctx.fillStyle='rgba(24,25,28,.45)';
 ctx.fillRect(x-8*UNIT,y-2*UNIT,16*UNIT,3*UNIT);
 ctx.drawImage(lamp,Math.round(x-lamp.naturalWidth*UNIT/2),Math.round(y-lamp.naturalHeight*UNIT),lamp.naturalWidth*UNIT,lamp.naturalHeight*UNIT);
}
function drawRoyalGate(x,threshold){
 ctx.imageSmoothingEnabled=false;
 const arch=royalArt[cleared?'gate-open':'gate-closed'];
 const width=GVMap.cols*GVMap.size,height=width*arch.naturalHeight/arch.naturalWidth;
 ctx.drawImage(arch,x-width/2,threshold-height,width,height);
 if(cleared){
  for(let row=0;row<6;row++){
   ctx.fillStyle='rgba(241,196,125,'+(.22-row*.032)+')';
   ctx.fillRect(x-36*UNIT-row*2,threshold+row*3*UNIT,72*UNIT+row*4,3*UNIT);
  }
 }
}
function drawRoyalGround(){
 const size=GVMap.size,paving=royalArt.paving;
 ctx.imageSmoothingEnabled=false;
 ctx.fillStyle='#26292c';
 ctx.fillRect(0,-royalHeadroom,GVMap.cols*size,GVMap.rows*size+royalHeadroom);
 // The paved approach continues south beneath the entrance animation.
 const paved=(col,row)=>level.floor(col,row===GVMap.rows-1?row-1:row);
 for(let row=0;row<GVMap.rows;row++)for(let col=0;col<GVMap.cols;col++){
  const x=col*size,y=row*size;
  if(!paved(col,row)){
   const shoulder=townImages['floor-0'];
   if(y>=level.exit.wallY+size&&shoulder){
    ctx.globalAlpha=.2;ctx.drawImage(shoulder,x,y,size,size);ctx.globalAlpha=1;
   }
   continue;
  }
  if(paving?.naturalWidth)ctx.drawImage(paving,col*PIXELS,row*PIXELS,PIXELS,PIXELS,x,y,size,size);
  else{ctx.fillStyle='#505254';ctx.fillRect(x,y,size,size);}
  ctx.fillStyle='#787770';
  if(!paved(col-1,row))ctx.fillRect(x,y,2*UNIT,size);
  if(!paved(col+1,row))ctx.fillRect(x+size-2*UNIT,y,2*UNIT,size);
  if(!paved(col,row-1))ctx.fillRect(x,y,size,2*UNIT);
  if(row+1<GVMap.rows&&!paved(col,row+1))ctx.fillRect(x,y+size-2*UNIT,size,2*UNIT);
 }
}
function ground(){
 if(level.royalAvenue){drawRoyalGround();return;}
 const snow=level.theme==='snowfield';
 ctx.fillStyle='#111720';ctx.fillRect(0,0,960,600);
 for(let y=0;y<15;y++)for(let x=0;x<24;x++)if(level.visibleFloor(x,y)){
  if(!(snow?drawSnowSurface(x,y,false):drawMaterial('floor',x,y))){
   if(!snow&&mapReady)tile((x+y*7)%29===0?1:0,x*40,y*40,40);
   else{ctx.fillStyle=snow?'#c4d3ed':'#303743';ctx.fillRect(x*40,y*40,40,40);}
  }
  if(snow&&level.icy(x,y)){
   const bank=level.iceBanks.get(y*GVMap.cols+x);
   ctx.save();ctx.beginPath();
   bank.forEach((runs,row)=>{for(const [left,right] of runs)ctx.rect(x*40+left*UNIT,y*40+row*UNIT,(right-left)*UNIT,UNIT);});
   ctx.clip();
   if(!drawMaterial('ice',x,y)){ctx.fillStyle='#8cb9d0';ctx.fillRect(x*40,y*40,40,40);}
   ctx.restore();
  }
  if(!snow&&y>0&&!level.visibleFloor(x,y-1)){
   ctx.fillStyle='rgba(12,19,32,.44)';
   ctx.fillRect(x*40,y*40,40,4*UNIT);
   ctx.fillStyle='rgba(12,19,32,.22)';
   ctx.fillRect(x*40,y*40+4*UNIT,40,3*UNIT);
  }
 }else{
  if(level.visibleFloor(x,y+1)){
   wall('wall-side',x*40,y*40,40,40);
   if(!snow)drawStoneRim(x,y,level.visibleFloor(x-1,y),level.visibleFloor(x+1,y),level.visibleFloor(x,y-1),true,'#43556d');
  }else{
   if(!snow||!drawSnowSurface(x,y,true))wall('wall-top',x*40,y*40,40,40);
   if(!snow)drawWallCapRim(x,y);
  }
 }
 if(snow)drawSnowEdges();
}
const entryStone={dark:'#171c28',shadow:'#485365',face:'#84929f',edge:'#c5cdd0',dust:'#9aa2a7'};
const entryIce={dark:'#354969',shadow:'#607e9b',face:'#aed7e9',edge:'#f1fcff',dust:'#d4e6ee'};
function drawEntryWall(){
 const {x,wallY}=level.entry;
 if(level.royalAvenue){
  const barricade=townImages['shutter-barrier'];
  if(barricade)for(let bay=-3;bay<3;bay++){
   if((bay===-1||bay===0)&&(entryTime===null||entryTime>=entryImpact))continue;
   ctx.drawImage(barricade,x+bay*GVMap.size,wallY-24,GVMap.size,GVMap.size);
  }
  return;
 }
 const ink=level.theme==='snowfield'?entryIce:entryStone;
 ctx.save();ctx.translate(x,wallY);ctx.scale(UNIT,UNIT);
 if(entryTime!==null&&entryTime<entryImpact){
  const crack=[[-1,0],[0,1],[-1,2],[-2,3],[-1,4],[0,5],[1,6],[3,7],[4,8]];
  ctx.fillStyle=ink.dark;
  for(const [cx,cy] of crack.slice(0,Math.floor(crack.length*entryTime/entryImpact)))ctx.fillRect(cx,cy,2,1);
 }else{
  // A stepped section of the cap is missing. The broken rear face stays solid.
  const widths=[16,16,15,16,14,14,11,12,10,10,8,7,8,5,4];
  for(let row=0;row<widths.length;row++){
   const w=widths[row],left=-w+(row%4===0?1:0);
   ctx.fillStyle=row<3?ink.shadow:ink.dark;
   ctx.fillRect(left,row,w-left,1);
   ctx.fillStyle=ink.edge;ctx.fillRect(left-1,row,1,1);
   ctx.fillStyle=ink.face;ctx.fillRect(w,row,2,1);
  }
  for(const [dx,dy,w] of [[-10,1,4],[7,1,3],[-8,5,3],[4,7,4],[-5,9,3]]){
   ctx.fillStyle=ink.face;ctx.fillRect(dx,dy,w,2);
   ctx.fillStyle=ink.edge;ctx.fillRect(dx,dy,w-1,1);
  }
 }
 ctx.restore();
}
function drawEntryDebris(){
 const age=entryTime-entryImpact,{x,wallY}=level.entry;
 const ink=level.theme==='snowfield'?entryIce:entryStone;
 ctx.save();ctx.translate(x,wallY);ctx.scale(UNIT,UNIT);
 const puff=clamp(age/.45,0,1);
 ctx.globalAlpha=.5*(1-puff);ctx.fillStyle=ink.dust;
 for(let i=0;i<12;i++){
  const dx=Math.round((i-5.5)*(2+4*puff));
  const dy=Math.round((i%3)-puff*(6+i%4*3));
  ctx.fillRect(dx,dy,3+i%3,2);
 }
 // Heavy chunks peel off the two sides, leaving the middle free for the roll.
 for(let i=0;i<22;i++){
  const seed=cellHash(i,37),side=i%2?1:-1,large=i<8;
  const flight=.41+(seed%18)*.013;
  const t=age/flight,travel=Math.min(1.27,t);
  const lane=large?Math.floor(i/2):seed%4;
  const dx=Math.round(side*(3+lane*2+(16+lane*8+(seed>>>5)%9)*travel));
  const floorY=Math.round(3-(7+(seed>>>11)%18)*travel);
  const arc=t<=1?4*t*(1-t):.19*Math.max(0,1-((t-1.18)/.18)**2);
  const top=floorY-Math.round((20+lane*4+(seed>>>16)%14)*arc);
  // Swap the broad and narrow faces in flight, keeping the silhouette on the pixel grid.
  const turn=Math.min(3,Math.floor(t*3.5))%2;
  const wide=large?8+seed%4:3+seed%3,short=large?5+seed%3:2;
  const w=turn?short:wide,h=turn?wide:short,left=dx-Math.floor(w/2);
  ctx.globalAlpha=.33*clamp((entryDuration-entryTime)/.22,0,1);
  ctx.fillStyle=ink.dark;ctx.fillRect(left,floorY+1,w,2);
  ctx.globalAlpha=clamp((entryDuration-entryTime)/.22,0,1);
  if(large){
   // Unequal chipped corners and a slanted fracture face, drawn in whole pixel rows.
   for(let row=0;row<h;row++){
    const a=Math.max(0,3-row,row-h+2),b=w-Math.max(0,1-row,row-h+4);
    ctx.fillStyle=ink.dark;ctx.fillRect(left+a,top-h+row,b-a,1);
    if(row===h-1)continue;
    ctx.fillStyle=ink.shadow;ctx.fillRect(left+a+1,top-h+row,b-a-2,1);
    const face=Math.max(1,b-a-2-Math.floor(row*.52));
    ctx.fillStyle=row<2?ink.edge:ink.face;
    ctx.fillRect(left+a+1,top-h+row,face,1);
   }
  }else{
   ctx.fillRect(left,top-h,w,h);
   ctx.fillStyle=ink.face;ctx.fillRect(left+1,top-h,w-1,h-1);
  }
 }
 ctx.restore();
}
function drawBreakables(){for(const w of level.breakables){
 if(w.impact)drawImpactChips(w.x,w.y,elapsed-w.impact.at,w.impact.angle,w.hp<=0,true);
 if(w.hp<=0)continue;
 // Cracks use whole native pixels (40/24 world units), inside the wall tile.
 ctx.fillStyle=w.hp===w.max?'#292f39':'#161c25';
 for(const [dx,dy]of [[0,-4],[1,-3],[0,-2],[-1,-1],[0,0],[1,1],[0,2],[-1,3]])ctx.fillRect(w.x+dx*UNIT,w.y+dy*UNIT,UNIT,UNIT);
}}
// Upright side-view bodies drawn on the native pixel grid. No body rotation.
function drawActor(x,y,dir,color,heavy=false,flashInk=null){
 const u=UNIT,ox=Math.round(x/u)*u,oy=Math.round(y/u)*u;
 const w=heavy?18:12,h=heavy?30:22,head=heavy?10:6;
 const box=(px,py,pw,ph,c)=>{ctx.fillStyle=flashInk||c;ctx.fillRect(ox+(dir<0?-px-pw:px)*u,oy+py*u,pw*u,ph*u);};
 box(-w/2,-h+7,w,h,'#151d28');
 box(-head/2,-h+9,head,head,'#e5c59c');
 box(-head/2-1,-h+7,head+2,3,'#25323e');
 box(head/2-1,-h+12,1,1,'#161d26');
 box(head/2,-h+13,1,2,'#e5c59c');
 box(-w/2+1,-h+head+10,w-2,h-head-8,color);
 box(-w/2+1,3,Math.max(3,w/2-2),4,'#26313c');
 box(1,3,Math.max(3,w/2-2),4,'#26313c');
 box(-w/2,6,w/2,1,'#111923');box(1,6,w/2,1,'#111923');
 box(w/2-3,-3,3,4,'#e5c59c');

}
const gravelFrames={};
if(typeof Image!=='undefined'){
 for(const name of ['idle-0','idle-1','idle-2','idle-3','walk-0','walk-1','walk-2','walk-3']){
  const img=createGameImage();
  img.onload=()=>{if(img.width===gravelFrame&&img.height===gravelFrame)gravelFrames[name]=img;};
  img.src='assets/actors/gravel/'+name+'.png';
 }
}
function drawDashMeter(){
 const stats=C.stats(p);
 if(charges>=stats.charges&&dashFlash<=0)return;
 const x=(Math.round(p.x/UNIT)-10)*UNIT,y=(Math.round(p.y/UNIT)-29)*UNIT;
 if(dashFlash<=0){
  const fill=18*clamp(recharge/stats.cooldown,0,1);
  ctx.fillStyle='#172331';
  ctx.fillRect(x,y,20*UNIT,4*UNIT);
  ctx.fillStyle='#344253';
  ctx.fillRect(x+UNIT,y+UNIT,18*UNIT,2*UNIT);
  ctx.fillStyle='#69d3c4';
  ctx.fillRect(x+UNIT,y+UNIT,fill*UNIT,2*UNIT);
  const tip=Math.min(fill,2);
  ctx.fillStyle=`rgba(207,255,242,${.65+.25*Math.cos(recharge*8)})`;
  ctx.fillRect(x+(1+fill-tip)*UNIT,y+UNIT,tip*UNIT,2*UNIT);
 }
 if(dashFlash<=0)return;
 const age=dashFlashDuration-dashFlash;
 const rise=.10;
 const intensity=age<rise?.35+.65*age/rise:(dashFlash/(dashFlashDuration-rise))**1.4;
 // Let the warm halo spread by a few native pixels as the bright core fades.
 const spread=(1+Math.round(3*age/dashFlashDuration))*UNIT;
 ctx.fillStyle=`rgba(255,191,82,${.42*intensity})`;
 ctx.fillRect(x-spread,y-UNIT,20*UNIT+2*spread,6*UNIT);
 ctx.fillStyle=`rgba(255,216,118,${intensity})`;
 ctx.fillRect(x,y,20*UNIT,4*UNIT);
 ctx.fillStyle=`rgba(255,253,231,${intensity})`;
 ctx.fillRect(x+UNIT,y+UNIT,18*UNIT,2*UNIT);
 // Move a white glint across the full bar during the pulse.
 const travel=24*clamp(age/.34,0,1);
 const left=clamp(travel-4,0,20),right=Math.min(travel,20);
 ctx.fillStyle=`rgba(255,255,255,${intensity})`;
 ctx.fillRect(x+left*UNIT,y-2*UNIT,(right-left)*UNIT,8*UNIT);
}
const heldWeaponPainters={圣铃:drawBell,天马之枪:()=>lance.draw(),[C.apprenticeStaff.name]:drawStaff,[C.iberianKnife.name]:drawBlade,[C.ursusSword.name]:drawBlade,[C.pulseDevice.name]:drawPulseDevice};
function drawArmedPlayer(){
 const paint=heldWeaponPainters[p.weapon],showDaggers=!paint&&!level.shop;
 if(showDaggers)daggers.draw(-1);
 drawGravel();
 if(paint)paint();
 if(showDaggers)daggers.draw(1);
}
function drawGravel(jump=null){
 const airborne=jump!==null&&jump<1;
 const pose=airborne||walking?'walk':'idle';
 const frame=airborne?(jump<.48?1:3):Math.floor(poseTime/(walking?.07:.275))%4;
 const image=gravelFrames[pose+'-'+frame]||gravelFrames['idle-0'];
 ctx.save();
 ctx.translate(Math.round(p.x/UNIT)*UNIT,Math.round(p.y/UNIT)*UNIT);
 const spin=dash>0?1-dash/rollDuration:0;
 if(spin>0&&spin<1){
  ctx.translate(0,-8*UNIT);
  ctx.rotate(rollFacing*2*Math.PI*spin);
  ctx.translate(0,8*UNIT);
 }
 if(airborne){
  const arc=4*jump*(1-jump);
  ctx.translate(0,-Math.round(56*arc/UNIT)*UNIT);
  ctx.rotate(-.24*arc*bodyFacing);
  const stretch=.15*Math.cos(2*Math.PI*jump);
  ctx.scale(1-stretch,1+stretch);
 }else if(jump===1){
  const recovery=clamp((entryTime-entryLanding)/.19,0,1);
  const crouch=.28*(1-recovery)**2;
  ctx.scale(1+crouch,1-crouch);
 }
 ctx.scale(dash>0?rollFacing:bodyFacing,1);
 if(inv>0&&Math.floor(inv*12)%2)ctx.globalAlpha=.63;
 const size=gravelFrame*actorPixel;
 if(image)ctx.drawImage(image,-size/2,-24*UNIT,size,size);
 else drawActor(0,0,1,'#e69ba3');
 ctx.restore();
}
function drawLighting(){
 ctx.fillStyle=level.theme==='snowfield'?'rgba(45,74,117,.06)':'rgba(16,21,34,.20)';
 const north=level.royalAvenue?-royalHeadroom:0;
 ctx.fillRect(0,north,960,600-north);
 for(const lamp of level.props){
  if(lamp.kind!=='lamp')continue;
  const x=lamp.x+24,y=lamp.y+27,r=96;
  const glow=ctx.createRadialGradient(x,y,0,x,y,r);
  if(!glow)continue;
  glow.addColorStop(0,'rgba(255,224,148,.52)');
  glow.addColorStop(.24,'rgba(245,177,93,.32)');
  glow.addColorStop(.65,'rgba(220,146,74,.12)');
  glow.addColorStop(1,'rgba(220,146,74,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(x-r,y-r,2*r,2*r);
 }
}
// Local coordinates run from the pommel to the point of the narrow black blade.
const daggerPixels=[
 '      ss                   ',
 '      sdssssss             ',
 'ssdddsdDddddddssssss       ',
 'sddddsdDddddddddddddssssss ',
 ' ssss sdDddddddddddddddddds',
 '      ss  ddddddddddd      ',
];
const daggerInk={s:'#74899a',d:'#192234',D:'#43556d'};
const daggerOffsetX=12;
function daggerRestY(side){return -3+Math.sin(elapsed*4+side)*1.6;}
const thrustSprite=typeof Image==='undefined'?null:createGameImage();
if(thrustSprite)thrustSprite.src='assets/effects/dagger-thrust.png';
function drawThrustLight(x,y,angle,unit,phase){
 if(!thrustSprite?.naturalWidth)return;
 const reach=clamp(phase/.34,0,1);
 const fade=clamp((1-phase)/.52,0,1);
 const width=(27+45*reach)*unit;
 const height=(6+9*reach)*unit*(.55+.45*fade);
 ctx.save();
 ctx.translate(Math.round(x/unit)*unit,Math.round(y/unit)*unit);
 ctx.rotate(angle);
 ctx.scale(2,2);
 ctx.imageSmoothingEnabled=false;
 ctx.globalAlpha=fade;
 // Scale the whole flash around the attacking dagger's grip.
 ctx.drawImage(thrustSprite,(28+5*reach)*unit-width,-height*.55,width,height);
 ctx.restore();
}
const daggers={
 side:1, remaining:0, duration:0, angle:0, travel:0, originY:0,
 reset(){this.side=1;this.remaining=0;},
 stab(target,rate){
  this.side=-this.side;
  shot=rate*(this.side===-1?.4375:1.375);
  this.duration=Math.min(.19,shot);
  this.remaining=this.duration;
  this.originY=daggerRestY(this.side);
  const dx=target.x-(p.x+this.side*daggerOffsetX),dy=target.y-(p.y+this.originY);
  this.angle=Math.atan2(dy,dx);
  this.travel=Math.max(0,Math.hypot(dx,dy)-25*actorPixel);
 },
 draw(side){
  const active=side===this.side&&this.remaining>0;
  const angle=active?this.angle:Math.atan2(.72,side);
  const phase=active?1-this.remaining/this.duration:0;
  const extension=active?this.travel*Math.min(1,phase/.34,(1-phase)/.52):0;
  const cos=Math.cos(angle),sin=Math.sin(angle),unit=actorPixel;
  const x=p.x+side*daggerOffsetX+cos*extension;
  const y=p.y+(active?this.originY:daggerRestY(side))+sin*extension;
  if(active)drawThrustLight(x,y,angle,unit,phase);
  // Paint the rotated silhouette by inverse sampling on the character pixel grid.
  const cx=Math.round(x/unit),cy=Math.round(y/unit);
  const tipX=cos*27,tipY=sin*27;
  for(let j=Math.floor(Math.min(0,tipY))-4;j<=Math.ceil(Math.max(0,tipY))+4;j++){
   for(let i=Math.floor(Math.min(0,tipX))-4;i<=Math.ceil(Math.max(0,tipX))+4;i++){
    const row=Math.round(-i*sin+j*cos)+2,col=Math.round(i*cos+j*sin);
    const ink=daggerInk[daggerPixels[row]?.[col]];
    if(ink){ctx.fillStyle=ink;ctx.fillRect((cx+i)*unit,(cy+j)*unit,unit,unit);}
   }
  }
 }
};
const attackKnockbackEnabled=false;
function advanceKnockback(enemy,dt){
 if(!attackKnockbackEnabled||enemy.hitAt===undefined)return 0;
 const duration=.12;
 const end=clamp(elapsed-enemy.hitAt,0,duration);
 const start=clamp(elapsed-dt-enemy.hitAt,0,duration);
 if(end<=start)return 0;
 // Integrate a decelerating push across just the part of this frame after contact.
 const distance=(enemy.heavy?9:20)*((1-start/duration)**2-(1-end/duration)**2);
 GVMap.move(level,enemy,Math.cos(enemy.hitAngle)*distance,Math.sin(enemy.hitAngle)*distance,enemy.r);
 return end-start;
}
function drawExitSignal(x,threshold){
 const lintel=threshold-30*UNIT;
 ctx.fillStyle='#182731';
 ctx.fillRect(x-10*UNIT,lintel-4*UNIT,20*UNIT,5*UNIT);
 ctx.fillStyle=cleared?'#a7ffdf':'#71988e';
 ctx.fillRect(x-8*UNIT,lintel-3*UNIT,16*UNIT,2*UNIT);
 if(!cleared)return;
 // Light from the open doorway spreads across the first few floor pixels.
 for(let band=0;band<6;band++){
  ctx.fillStyle=`rgba(119,239,201,${.34-band*.05})`;
  const halfWidth=(8+band)*UNIT;
  ctx.fillRect(x-halfWidth,threshold+(2+band*2)*UNIT,2*halfWidth,2*UNIT);
 }
 ctx.fillStyle='#93dbbf';
 ctx.fillRect(x-8*UNIT,threshold+UNIT,16*UNIT,UNIT);
}
const iceShell=typeof Image==='undefined'?null:createGameImage();
if(iceShell)iceShell.src='assets/effects/ice-shell.png';
function shatterIce(e){
 const particles=p.battle.frostParticles??=[];
 const count=e.heavy?12:8;
 for(let i=0;i<count;i++){
  const angle=i*Math.PI*2/count;
  particles.push({shard:true,x:e.x+Math.cos(angle)*e.r*.7,y:e.y-e.r*.5+Math.sin(angle)*e.r,
   vx:Math.cos(angle)*(38+(i%3)*14),vy:Math.sin(angle)*40-38,age:0,life:.46});
 }
}
function updateFrostParticles(dt){
 const particles=p.battle.frostParticles??=[];
 for(const v of particles){
  v.age+=dt;v.x+=v.vx*dt;v.y+=v.vy*dt;
  if(v.shard)v.vy+=180*dt;
 }
 p.battle.frostParticles=particles.filter(v=>v.age<v.life);
 for(const e of enemies){
  if(!e.transit&&e.status?.cold>0&&Number.isFinite(e.snowX)){
   const moved=Math.hypot(e.x-e.snowX,e.y-e.snowY);
   e.snowDistance=(e.snowDistance||0)+moved;
   if(e.snowDistance>=4){
    e.snowDistance%=4;
    const phase=(e.snowPhase||0)+2.4;e.snowPhase=phase;
    p.battle.frostParticles.push({x:e.x+Math.cos(phase)*e.r*.7,y:e.y-e.r*(.4+.5*Math.sin(phase)),
     vx:Math.cos(phase)*8,vy:17,age:0,life:.55});
   }
  }else e.snowDistance=0;
  e.snowX=e.x;e.snowY=e.y;
 }
}
function prisonerVisualScale(e){return e.kind==='强壮囚犯'?4/3:1;}
function drawFrost(e,x,y){
 const s=e.status;if(!s)return;
 const scale=prisonerVisualScale(e);
 const w=isPrisoner(e)?14*scale:e.phase?27:e.heavy?18:12,h=isPrisoner(e)?26*scale:e.phase?(e.phase===1?41:49):e.heavy?30:22;
 if(s.freeze>0){
  const t=1-s.freeze/(s.freezeTotal||factions.freezeDuration);
  const shake=Math.round((.65+1.35*t)*Math.sin(2*Math.PI*(2*t+8*t*t)));
  if(iceShell?.naturalWidth){
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(iceShell,(Math.round(x/UNIT)-w/2-3+shake)*UNIT,(Math.round(y/UNIT)-h+4)*UNIT,(w+6)*UNIT,(h+6)*UNIT);
  }
 }
}
function drawFrostParticles(){
 for(const v of p?.battle.frostParticles||[]){
  const x=Math.round(v.x/UNIT)*UNIT,y=Math.round(v.y/UNIT)*UNIT;
  ctx.save();ctx.globalAlpha=Math.min(1,(v.life-v.age)*7);
  if(v.shard){
   ctx.fillStyle='#65b8e0';ctx.fillRect(x,y,3*UNIT,2*UNIT);
   ctx.fillStyle='#dcf8ff';ctx.fillRect(x+UNIT,y-UNIT,2*UNIT,UNIT);
  }else{
   ctx.fillStyle='#d7f7ff';ctx.fillRect(x-UNIT,y,3*UNIT,UNIT);ctx.fillRect(x,y-UNIT,UNIT,3*UNIT);
  }
  ctx.restore();
 }
}
function worldBar(unit,ally){
 if(ally)return {x:Math.round(unit.x)-9,y:Math.round(unit.y)-26,w:18};
 const r=unit.r*prisonerVisualScale(unit)*(isPrisoner(unit)?1.5:1);
 return {x:Math.round((unit.x-r)/UNIT)*UNIT,y:enemyBarY(unit),w:Math.round(2*r/UNIT)*UNIT};
}
function drawWorldHealth(unit,bar,fill){
 const {x,y,w}=bar,h=3,cap=3;
 ctx.fillStyle='#241e29';ctx.fillRect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fillRect(x,y,w*clamp(unit.hp/unit.max,0,1),h);
 if(!healthFrame?.naturalWidth)return;
 // Keep both riveted ends square on short bars; only stretch the horizontal rails.
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(healthFrame,0,0,12,16,x-cap,y-2,cap,7);
 ctx.drawImage(healthFrame,12,0,176,16,x,y-2,w,7);
 ctx.drawImage(healthFrame,188,0,12,16,x+w,y-2,cap,7);
}
function drawWorldLoss(){
 ctx.save();
 for(const f of healthFragments){
  if(f.bar)continue;
  const {x,y,w}=worldBar(f.unit,f.ally);
  const t=clamp((bossBarClock-f.at)/fragmentLife,0,1);
  ctx.globalAlpha=1-t*t;
  ctx.fillStyle='#ffd79a';
  ctx.fillRect(x+w*f.left,y-Math.round(12*(1-(1-t)**2)),Math.max(1,w*f.width),3);
 }
 ctx.restore();
}
function drawAlly(a){ctx.fillStyle='#ebcd82';ctx.fillRect(a.x-5,a.y-8,10,9);ctx.fillText(a.kind==='乐部'?'♫':'♪',a.x-5,a.y-10);
 drawWorldHealth(a,worldBar(a,true),'#86d7a8');
}
function trackPrisonerStep(e,x,y){
 if(!isPrisoner(e)&&!isTownEnemy(e)&&e.kind!==bladeName&&e.phase!==1&&e.kind!=='军犬'&&e.kind!=='弩手'&&e.kind!=='盾兵'&&e.kind!=='特种炮兵'&&e.kind!=='双刀兵')return;
 const distance=Math.hypot(e.x-x,e.y-y);
 e.moving=distance>.01;
 if((isTownEnemy(e)||e.kind===bladeName||e.phase===1||e.kind==='军犬'||e.kind==='弩手'||e.kind==='盾兵'||e.kind==='特种炮兵'||e.kind==='双刀兵')&&e.moving)e.strideDistance=((e.strideDistance??0)+distance)%24;
 if(Math.abs(e.x-x)>.01)e.look=Math.sign(e.x-x);
}
const prisonerAtlas=typeof Image==='undefined'?null:createGameImage();
if(prisonerAtlas)prisonerAtlas.src='assets/actors/prisoner.png';
const prisonArrow=typeof Image==='undefined'?null:createGameImage();
if(prisonArrow)prisonArrow.src='assets/actors/prison-arrow.png';
// Bake the rim around each opaque silhouette once, including individual rocket frames.
const projectileArt=new Map();
function hostileSprite(key,image,sx,sy,sw,sh,w,h,x,y){
 if(!image?.naturalWidth)return false;
 let tile=projectileArt.get(key);
 if(!tile){
  const pad=6;
  tile=document.createElement('canvas');tile.width=w+2*pad;tile.height=h+2*pad;
  const ink=tile.getContext('2d');
  ink.imageSmoothingEnabled=false;
  const stamp=(dx,dy)=>ink.drawImage(image,sx,sy,sw,sh,pad+dx,pad+dy,w,h);
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]])stamp(dx,dy);
  ink.globalCompositeOperation='source-in';ink.fillStyle='#ff424b';ink.fillRect(0,0,tile.width,tile.height);
  ink.globalCompositeOperation='source-over';ink.shadowColor='#ff122e';ink.shadowBlur=5;stamp(0,0);
  projectileArt.set(key,tile);
 }
 ctx.imageSmoothingEnabled=false;ctx.drawImage(tile,x-6,y-6);return true;
}
function hostileFallback(x,y,w,h){
 ctx.save();ctx.fillStyle='#ff3945';ctx.shadowColor='#ff1533';ctx.shadowBlur=5;
 ctx.fillRect(x-1,y-1,w+2,h+2);ctx.shadowBlur=0;ctx.fillStyle='#f5a9a3';ctx.fillRect(x,y,w,h);ctx.restore();
}
const strongPrisonerAtlas=typeof Image==='undefined'?null:createGameImage();
if(strongPrisonerAtlas)strongPrisonerAtlas.src='assets/actors/strong-prisoner.png';
const actorPixel=UNIT/2;
const prisonerGround=4.5*UNIT;
// Render on whole canvas pixels. Extra frame space accommodates extended weapons.
function enemyFrameSize(cell){return Math.round(cell*9/8);}
const prisonerDeathFrameTime=.16;
const meleeImpactDuration=.24;
const meleeImpactSheet=typeof Image==='undefined'?null:createGameImage();
if(meleeImpactSheet)meleeImpactSheet.src='assets/effects/prison-impact.png';
const spellOrb=typeof Image==='undefined'?null:createGameImage();
if(spellOrb)spellOrb.src='assets/effects/prison-orb.png';
const coldPrisonerSheets=new WeakMap();
function coldPrisonerSheet(sheet){
 if(coldPrisonerSheets.has(sheet))return coldPrisonerSheets.get(sheet);
 const tinted=document.createElement('canvas');
 tinted.width=sheet.naturalWidth;tinted.height=sheet.naturalHeight;
 const ink=tinted.getContext('2d');
 ink.drawImage(sheet,0,0);
 ink.globalCompositeOperation='source-atop';
 ink.fillStyle='rgba(72,163,255,.48)';
 ink.fillRect(0,0,tinted.width,tinted.height);
 coldPrisonerSheets.set(sheet,tinted);
 return tinted;
}
function drawHeavySprite(sheet,sx,sy,x,y,look,flash,chilled,cell,foot){
 const pixels=enemyFrameSize(cell),size=pixels*actorPixel;
 const footY=Math.round(foot*pixels/cell)*actorPixel;
 ctx.save();
 ctx.translate(Math.round(x/UNIT)*UNIT,Math.round(y/UNIT)*UNIT);
 ctx.scale(look,1);
 ctx.imageSmoothingEnabled=false;
 if(flash)ctx.filter='brightness(2.5)';
 ctx.drawImage(chilled&&!flash?coldPrisonerSheet(sheet):sheet,sx,sy,cell,cell,-size/2,prisonerGround-footY,size,size);
 ctx.restore();
}
function drawPrisoner(e,x,y,flash,corpse=false,chilled=false){
 const strong=e.kind==='强壮囚犯';
 const sheet=strong?strongPrisonerAtlas:prisonerAtlas;
 if(!sheet?.naturalWidth)return;
 const swing=e.poseClock-(e.swingAt??-Infinity),dead=e.fallenAt!==undefined;
 const row=dead?3:swing<.4?2:e.moving?1:0;
 const frame=dead?Math.min(3,Math.floor((elapsed-e.fallenAt)/prisonerDeathFrameTime)):
  row===2?Math.floor(swing/.1):Math.floor(e.poseClock*(e.moving?(e.strikes===3?12:9):4))%4;
 const collar=e.strikes===3?2:e.strikes===2&&Math.floor(elapsed*9)%2?1:0;
 const atlasRow=corpse?12:collar*4+row;
 const cell=strong?strongPrisonerFrame:prisonerFrame;
 const atlasX=(strong?0:prisonerAtlasOffsets.get(e.kind))+frame*cell;
 drawHeavySprite(sheet,atlasX,atlasRow*cell,x,y,e.look,flash,chilled,cell,strong?80:60);
}
function enemyBarY(e){
 const height=e.bloodPhase?102*actorPixel:isTownEnemy(e)?(e.kind===tentacleMass.kind?21:e.kind===tentacleMage.kind?50:45):e.phase?(e.phase===1?84:101)*actorPixel:isPrisoner(e)?(54*prisonerVisualScale(e)+6)*actorPixel-prisonerGround:(e.kind==='盾兵'||e.kind==='双刀兵')?68*actorPixel-prisonerGround:e.heavy?45:33;
 return Math.round((e.y-height)/UNIT)*UNIT;
}
const summonSignal=typeof Image==='undefined'?null:createGameImage();
if(summonSignal)summonSignal.src='assets/effects/summon-wifi.png';
function drawSummonSignal(e){
 if(!summonSignal?.naturalWidth)return;
 const age=elapsed-e.summonedAt;
 const frame=Math.floor(age*(age<summonDuration*.8?5:10))%4;
 const headY=Math.min(enemyBarY(e),e.y-64*actorPixel+prisonerGround);
 ctx.save();
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(summonSignal,frame*17,0,17,12,Math.round(e.x)-17,Math.round(headY)-30,34,24);
 ctx.restore();
}
const sightSprite=typeof Image==='undefined'?null:createGameImage();
if(sightSprite)sightSprite.src='assets/effects/enemy-sight.png';
function drawSight(origin,angle,length,progress){
 if(length<=0)return;
 ctx.save();ctx.translate(origin.x,origin.y);ctx.rotate(angle);
 ctx.imageSmoothingEnabled=false;
 ctx.fillStyle='rgba(64,19,35,.65)';ctx.fillRect(0,-1,length,2);
 if(sightSprite?.naturalWidth){
  const row=progress>.66?8:0;
  const phase=Math.floor(elapsed*32)%16;
  for(let x=phase-16;x<length;x+=16){
   const start=Math.max(0,-x),end=Math.min(16,length-x);
   if(end>start)ctx.drawImage(sightSprite,start,row,end-start,8,x+start,-4,end-start,8);
  }
 }
 ctx.restore();
}
function drawAttackWarning(e){
 if(e.cast?.kind==='fear'){
  for(const offset of spikeAngles)drawSight(e,e.cast.angle+offset,e.cast.length,1-e.cast.left/fearWindup);
  return;
 }
 if(e.summonPoint){drawSummonSignal(e);return;}
 if(e.warningTarget&&e.warningPoint){
  if(e.kind===slammer.kind){
   const progress=1-clamp(e.cd/slam.windup,0,1);
   ctx.save();ctx.beginPath();ctx.arc(e.warningPoint.x,e.warningPoint.y,slam.radius,0,Math.PI*2);
   ctx.fillStyle='rgba(158,43,66,'+(.12+.18*progress)+')';ctx.fill();
   ctx.lineWidth=2;ctx.strokeStyle='#df8188';ctx.stroke();ctx.restore();return;
  }
  const rocket=e.kind==='特种炮兵'&&e.ranged;
  const origin=rocket?artilleryMuzzle(e,e.warningPoint):e;
  const angle=Math.atan2(e.warningPoint.y-origin.y,e.warningPoint.x-origin.x);
  const length=dist(origin,e.warningPoint),progress=1-clamp(e.cd/attackWarningDuration(e),0,1);
  if(e.phase===1){
   for(const a of e.volleyAngles||[])drawSight(e,a,52,progress);
  }else if(e.kind==='术士囚犯'){
   const count=e.strikes===3?7:3;
   for(let i=0;i<count;i++)drawSight(e,angle+(i/(count-1)-.5)*Math.PI/3,length,progress);
  }else{
   drawSight(origin,angle,length,progress);
   if((e.kind==='射手囚犯'||e.kind==='弩手')&&e.strikes===3){
    for(const side of [-1,1])drawSight(e,angle+side*Math.PI/20,length,progress);
   }
  }
  if(rocket)drawArtilleryEffect(1,Math.min(3,Math.floor(4*progress)),e.warningPoint.x,e.warningPoint.y,38);
 }
 const charging=e.rush?.windup>0&&Number.isFinite(e.rush.angle);
 if(charging)drawSight(e,e.rush.angle,190,1-e.rush.windup/rushWindup(e.rush.remaining));
 const flashing=e.attackFlashUntil>elapsed;
 if((!e.warningTarget||e.lunge&&e.cd<=0)&&!flashing&&!charging)return;
 const radius=6+(flashing?0:Math.round(5*clamp(charging?e.rush.windup/rushWindup(e.rush.remaining):e.cd/attackWarningDuration(e),0,1)));
 const x=Math.round(e.x/UNIT)*UNIT,y=enemyBarY(e)-16*UNIT;
 ctx.save();
 ctx.translate(x,y);ctx.scale(UNIT,UNIT);
 ctx.fillStyle=flashing?'#fff5cf':'#f79a64';
 for(const dx of [-1,1])for(const dy of [-1,1]){
  const left=dx*radius,top=dy*radius;
  ctx.fillRect(dx<0?left:left-3,top,4,1);
  ctx.fillRect(left,dy<0?top:top-3,1,4);
 }
 ctx.fillStyle=flashing?'#ffffff':'#ffe3ac';
 ctx.fillRect(-1,-4,3,6);ctx.fillRect(-1,3,3,2);
 ctx.restore();
}
function transitionEase(from,to,value){
 const t=clamp((value-from)/(to-from),0,1);
 return t*t*(3-2*t);
}
function drawTransformFrame(sheet,col,row){
 const n=jesseltonFrame,size=enemyFrameSize(n);
 ctx.drawImage(sheet,col*n,row*n,n,n,-size/2,-Math.round(jesseltonFoot*size/n),size,size);
}
// Each rock has a fixed slot in the mound and its own arrival time. The same sprite
// travels all the way from overhead to the heap and back out through the explosion.
const transformArtScale=.68*1.5;
const rockTimes={firstFall:.86,assembled:2.12,shake:2.30,split:3.80};
// Only the actor holds poses. The cup falls before the mound closes around him.
const jesseltonBodyFrames=[
 {at:0, row:0, col:0},
 {at:.36, row:3, col:0},
 {at:rockTimes.firstFall, row:3, col:1, pose:0},
 {at:1.20, row:3, col:2, pose:1},
 {at:1.55, row:3, col:3, pose:2},
 {at:rockTimes.split, row:6, col:3},
 {at:4.12, row:4, col:2},
 {at:4.50, row:4, col:0}
];
const transformRockTracks=[
 // tile, size, resting x/y, lateral approach, impact time. The first six fall behind the actor.
 [1,43,-27,-25,-35,1.30], [5,44,26,-24,32,1.42], [0,52,2,-41,19,1.52],
 [4,42,-14,-53,-20,1.74], [3,41,20,-57,24,1.86], [6,18,-38,-19,-29,1.67],
 [2,47,-31,-5,-46,1.46], [5,47,29,-8,37,1.60], [0,48,1,-12,-19,1.65],
 [1,43,-22,-25,-32,1.75], [4,46,14,-30,28,1.84], [5,44,-3,-44,-17,1.94],
 [0,42,23,-45,24,2.03], [4,43,-17,-51,-22,2.10], [0,36,3,-65,12,2.17],
 [7,47,0,-80,-9,2.31], [6,16,-44,-5,-39,2.02], [3,22,42,-8,34,2.15]
].map(([tile,size,x,y,drift,impact],i)=>{
 const direction=x===0?1:Math.sign(x);
 // Scale the stagger so the last slab arrives at the assembly cue.
 const stretch=(rockTimes.assembled-rockTimes.firstFall)/(2.31-rockTimes.firstFall);
 return {tile,size,x,y,drift,impact:rockTimes.firstFall+(impact-rockTimes.firstFall)*stretch,
  fall:(.44+(i%4)*.055)*stretch,height:92+(i%5)*13,
  tilt:((i*11)%28-14)*Math.PI/180,spin:(i%2?1:-1)*(.45+(i%5)*.19),
  burst:rockTimes.split+(i%4)*.029,flight:.70+(i%5)*.045,
  travel:direction*(43+Math.abs(x)*.85+(i%3)*13),arc:34+(i%5)*9};
});
function drawTransformRock(rock,time){
 const {tile,size,impact,fall,burst,flight}=rock;
 if(time<=impact-fall||time>=burst+flight)return;
 let x=rock.x,y=rock.y,angle=rock.tilt,alpha=1;
 if(time<impact){
  const u=(time-impact+fall)/fall;
  x+=rock.drift*(1-u);y-=rock.height*(1-u*u);
  angle+=rock.spin*(1-u);alpha=transitionEase(0,.18,u);
 }else if(time<burst){
  const since=time-impact;
  if(since<.17){
   const u=since/.17;
   y-=4*u*(1-u)*size*.105;
   angle+=rock.spin*.07*Math.sin(u*Math.PI);
  }
 }else{
  const u=(time-burst)/flight;
  x+=rock.travel*u;
  y+=(-size*.19-y)*u-rock.arc*4*u*(1-u);
  angle+=rock.spin*2.7*u;alpha=1-transitionEase(.60,1,u);
 }
 ctx.save();ctx.scale(transformArtScale,transformArtScale);ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);ctx.globalAlpha*=alpha;
 ctx.drawImage(transformStones,(tile%4)*48,Math.floor(tile/4)*48,48,48,-.5,-.5,1,1);
 if(tile===0||tile===4){
  const light=transitionEase(rockTimes.shake+.22,rockTimes.split,time)*(1-transitionEase(burst,burst+.17,time));
  if(light>0){
   ctx.globalAlpha*=light;ctx.strokeStyle='#ff6949';ctx.lineWidth=.042;
   ctx.beginPath();ctx.moveTo(-.16,-.14);ctx.lineTo(-.025,-.015);
   ctx.lineTo(-.055,.055);ctx.lineTo(.11,.18);ctx.stroke();
  }
 }
 ctx.restore();
}
// Mouths of gaps between the side slabs and the rocks that cap the mound.
// x, y, emission angle, reach, phase offset, all in the resting mound's frame.
const rockSeamRays=[
 [-27,-37,-2.83,70,.2],[-26,-15,2.93,44,1.6],[-11,-57,-2.05,63,2.4],
 [9,-63,-1.14,49,.9],[23,-44,-.62,78,1.9],[28,-19,.13,58,2.8]
];
let rockRaySprite;
function drawRockSeamRays(time){
 const charge=(time-rockTimes.shake)/(rockTimes.split-rockTimes.shake);
 if(charge<0||charge>=1)return;
 if(!rockRaySprite){
  rockRaySprite=document.createElement('canvas');
  rockRaySprite.width=64;rockRaySprite.height=13;
  const ink=rockRaySprite.getContext('2d');
  for(let x=0;x<64;x++){
   const width=(1-x/64)*Math.min(1,(x+3)/11);
   const halo=Math.round(width*6),core=Math.round(width*2);
   ink.fillStyle='#ff204454';ink.fillRect(x,6-halo,1,2*halo+1);
   ink.fillStyle='#ff304ee0';ink.fillRect(x,6-core,1,2*core+1);
   if(x<48){ink.fillStyle=x<22?'#ffd3a4':'#ff8278';ink.fillRect(x,6,1,1);}
  }
 }
 ctx.save();ctx.scale(transformArtScale,transformArtScale);
 for(const [x,y,angle,reach,phase] of rockSeamRays){
  const pulse=.5+.5*Math.sin(charge*11+phase);
  const length=reach*(.40+.50*charge+.17*pulse);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.globalAlpha*=Math.min(1,.27+charge*7)*(.77+.23*pulse);
  ctx.drawImage(rockRaySprite,0,-6,length,13);
  ctx.restore();
 }
 ctx.restore();
}
function drawStoneLayer(first,end,time,shakeX,shakeY){
 if(!transformStones?.naturalWidth)return;
 ctx.save();
 ctx.translate(shakeX,shakeY);
 for(let i=first;i<end;i++){
  if(i===12)drawRockSeamRays(time);
  drawTransformRock(transformRockTracks[i],time);
 }
 ctx.restore();
}
function drawJesseltonTransition(x,y,look,time){
 const frame=jesseltonBodyFrames.findLast(frame=>frame.at<=time)??jesseltonBodyFrames[0];
 const age=time-rockTimes.shake;
 const tension=transitionEase(0,.15,age)*(1-transitionEase(rockTimes.split-.04,rockTimes.split,time));
 const shakeX=transformArtScale*tension*(3.8*Math.sin(age*53)+.8*Math.sin(age*91));
 const shakeY=transformArtScale*tension*1.8*Math.sin(age*71);
 ctx.save();
 ctx.translate(Math.round(x/UNIT)*UNIT,Math.round(y/UNIT)*UNIT+prisonerGround);
 ctx.scale(look*actorPixel,actorPixel);ctx.imageSmoothingEnabled=false;ctx.filter='none';
 drawStoneLayer(0,6,time,shakeX,shakeY);
 if(frame.pose!==undefined&&transformBody?.naturalWidth)drawTransformFrame(transformBody,frame.pose,0);
 else drawTransformFrame(jesseltonSheet,frame.col,frame.row);
 drawStoneLayer(6,transformRockTracks.length,time,shakeX,shakeY);
 ctx.restore();
}
function jesseltonPose(e){
 const age=elapsed-(e.attackAt??-Infinity);
 if(e.phase===1){
  if(e.warningTarget)return {row:2,frame:Math.min(2,Math.floor((1-clamp(e.cd/attackWarningDuration(e),0,1))*3))};
  if(age<.15)return {row:2,frame:3};
  if(e.moving)return {row:1,frame:Math.floor(e.strideDistance/6)%4};
  return {row:0,frame:Math.floor(elapsed*4)%4};
 }
 if(e.rush){
  const charge=rushWindup(e.rush.remaining);
  const frame=e.rush.windup!==undefined?(e.rush.windup>charge*.5?0:1):e.rush.distance>48?2:3;
  return {row:7,frame};
 }
 if(e.warningTarget||age<.32)return {row:6,frame:e.warningTarget?0:Math.min(3,1+Math.floor(age/.1))};
 if(e.stepUntil>elapsed)return {row:5,frame:Math.floor(elapsed*8)%4};
 return {row:4,frame:Math.floor(elapsed*4)%4};
}
let rushEchoSheet;
function drawRushEcho(spike){
 const fade=1-(elapsed-spike.born)/.34;
 if(fade<=0||!jesseltonSheet?.naturalWidth)return;
 const n=jesseltonFrame;
 if(!rushEchoSheet){
  rushEchoSheet=document.createElement('canvas');rushEchoSheet.width=4*n;rushEchoSheet.height=n;
  const ink=rushEchoSheet.getContext('2d');
  ink.drawImage(jesseltonSheet,0,7*n,4*n,n,0,0,4*n,n);
  ink.globalCompositeOperation='source-atop';ink.fillStyle='rgba(255,54,71,.86)';
  ink.fillRect(0,0,4*n,n);
 }
 ctx.save();ctx.globalAlpha*=.58*fade;
 drawHeavySprite(rushEchoSheet,spike.frame*n,0,spike.x,spike.y,spike.look,null,false,n,jesseltonFoot);
 ctx.restore();
}
function drawRushFlare(e){
 const flash=e.rushFlare;
 if(!flash)return;
 const t=(elapsed-flash.born)/.24;
 if(t>=1)return;
 ctx.save();ctx.translate(flash.x,flash.y-10*UNIT);ctx.rotate(flash.angle);
 ctx.globalAlpha*=1-t;
 for(const side of [-1,1]){
  ctx.save();ctx.translate(14,side*14);ctx.rotate(side*.57);
  const span=14+18*t;
  ctx.fillStyle='#e64c57';ctx.fillRect(-span,-2,2*span,5);ctx.fillRect(-2,-9,4,18);
  ctx.fillStyle='#fff2c3';ctx.fillRect(-span*.7,-1,span*1.4,2);ctx.fillRect(-1,-6,2,12);
  ctx.restore();
 }
 ctx.restore();
}
function drawRushWake(e){
 const rush=e.rush;
 if(!rush||rush.windup!==undefined||!Number.isFinite(rush.distance))return;
 const length=Math.min(106,190-rush.distance);
 if(length<=0)return;
 ctx.save();
 ctx.translate(e.x,e.y-11*UNIT);ctx.rotate(rush.angle);
 for(const side of [-1,1]){
  const y=side*12,tail=side===1?length:length*.78;
  ctx.fillStyle='#bc334b';ctx.beginPath();ctx.moveTo(-tail,y+side*6);
  ctx.lineTo(14,y-4);ctx.lineTo(28,y);ctx.lineTo(-tail*.42,y+4);ctx.fill();
  ctx.fillStyle='#ff655e';ctx.beginPath();ctx.moveTo(-tail*.89,y+side*3);
  ctx.lineTo(18,y-2);ctx.lineTo(24,y);ctx.lineTo(-tail*.38,y+2);ctx.fill();
  ctx.fillStyle='#fff1c3';ctx.fillRect(-tail*.42,y-1,tail*.42+21,2);
 }
 ctx.restore();
}
// Three stepped, faceted stone points. Build their small transparent sprite once.
const rushSpikeArt=[
 '           x', '          xhx', '          xhx', '         xhmx',
 '         xhmx   x', '  x     xhhmx  xhx', '  xhx   xhmmx  xmx',
 '   xhmx xhmmx xhmx', '   xhmxxhmmmx xmsx', '    xhmmhmmmxhmmsx',
 '    xhmsmmmsxhmssx', '     xmssmmsmmssx', '     xmssmssmsssx',
 '    xxmsssssmmssxx', '   xxmmsrsssrssmmxx', '   xxxxxrxxxrxxxxx'
];
let rushSpikeImage;
function drawRushSpike(spike){
 const age=elapsed-spike.born;
 if(age>=rushSpikeLife)return;
 const grow=clamp(age/rushSpikeRise,0,1),sink=clamp((age-rushSpikeEnd)/.24,0,1);
 if(!rushSpikeImage){
  rushSpikeImage=document.createElement('canvas');rushSpikeImage.width=20;rushSpikeImage.height=rushSpikeArt.length;
  const ink=rushSpikeImage.getContext('2d'),palette={x:'#352831',s:'#563c42',m:'#896250',h:'#d5a37b',r:'#fd755e'};
  rushSpikeArt.forEach((row,y)=>{for(let x=0;x<row.length;x++)if(row[x]!==' '){
   ink.fillStyle=palette[row[x]];ink.fillRect(x,y,1,1);
  }});
 }
 ctx.save();
 ctx.translate(Math.round(spike.x/UNIT)*UNIT,Math.round(spike.y/UNIT)*UNIT+prisonerGround);
 ctx.scale(spike.look*UNIT,UNIT);ctx.globalAlpha*=1-sink;
 ctx.fillStyle='#392c37';ctx.fillRect(-9,-1,19,3);
 ctx.fillStyle=grow<1?'#ffad79':'#ba554c';ctx.fillRect(-9,0,8,1);ctx.fillRect(-2,-1,12,1);
 const height=Math.round(16*grow*(1-sink));
 if(height){ctx.imageSmoothingEnabled=false;ctx.drawImage(rushSpikeImage,-10,-height,20,height);}
 if(age<.34){
  const t=age/.34,lift=Math.round(26*t*(1-t));
  ctx.fillStyle='#c19a75';ctx.fillRect(-5-Math.round(8*t),-2-lift,2,2);
  ctx.fillStyle='#85665a';ctx.fillRect(5+Math.round(7*t),-3-lift,3,2);
 }
 ctx.restore();
}
const townEnemySheets={};
if(typeof Image!=='undefined')for(const [kind,file] of [[slammer.kind,'slammer'],[supplyCart.kind,'supply-cart'],[hatredBearer.kind,'hatred-bearer'],[tentacleMage.kind,'tentacle-mage'],[tentacleWarrior.kind,'tentacle-warrior'],[tentacleMass.kind,'tentacle-mass']]){
 const img=createGameImage();img.src='assets/actors/'+file+'.png';townEnemySheets[kind]=img;
}
const houndSprite=typeof Image==='undefined'?null:createGameImage();
const artillerySprites={};
if(typeof Image!=='undefined')for(const form of ['launcher','sickle']){
 const img=createGameImage();img.src='assets/actors/tundra-artillery-'+form+'-poses.png';artillerySprites[form]=img;
}
const artilleryFx=typeof Image==='undefined'?null:createGameImage();
function artilleryMuzzle(e,point){
 return {x:e.x+e.look*Math.min(22*actorPixel,Math.abs(point.x-e.x)*.6),y:e.y-13*actorPixel};
}
if(artilleryFx)artilleryFx.src='assets/effects/artillery-fx.png';
function drawArtilleryEffect(row,frame,x,y,size){
 if(!artilleryFx?.naturalWidth)return;
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(artilleryFx,frame*32,row*32,32,32,Math.round(x-size/2),Math.round(y-size/2),size,size);
}
function artilleryPose(e){
 const form=e.ranged?'launcher':'sickle';
 if(e.fallenAt!==undefined)return [form,3,Math.min(3,Math.floor((elapsed-e.fallenAt)/.13))];
 const recoil=elapsed-(e.launchedAt??-Infinity);
 if(recoil<.14)return ['launcher',2,recoil<.065?2:3];
 if(e.warningTarget)return [form,2,e.cd>attackWarningDuration(e)/2?0:1];
 if(e.attackFlashUntil>elapsed)return [form,2,e.attackFlashUntil-elapsed>attackFlashDuration/2?2:3];
 return e.moving?[form,1,Math.floor(e.strideDistance/6)%4]:[form,0,Math.floor(e.poseClock*4)%4];
}
function drawArtillery(e,x,y,flash,chilled){
 const [form,row,frame]=artilleryPose(e);
 const sheet=artillerySprites[form];
 if(sheet?.naturalWidth)drawHeavySprite(sheet,frame*64,row*64,x,y,e.look,flash,chilled,64,60);
}
const shieldSprite=typeof Image==='undefined'?null:createGameImage();
if(shieldSprite)shieldSprite.src='assets/actors/tundra-shield-poses.png';
const bladeSheet=typeof Image==='undefined'?null:createGameImage();
if(bladeSheet)bladeSheet.src='assets/actors/emperor-blade.png';
const spikeSprite=typeof Image==='undefined'?null:createGameImage();
if(spikeSprite)spikeSprite.src='assets/effects/collapse-spike.png';
const bladeFX=typeof Image==='undefined'?null:createGameImage();
if(bladeFX)bladeFX.src='assets/effects/emperor-skills.png';
function emperorPose(e){
 if(e.fallenAt!==undefined)return [5,Math.min(3,Math.floor((elapsed-e.fallenAt)/.14))];
 if(e.cast){
  const fear=e.cast.kind==='fear';
  return [fear?4:3,Math.min(3,Math.floor(4*(1-e.cast.left/(fear?fearWindup:.64))))];
 }
 if(bossScene?.enemy===e)return [0,Math.floor(bossScene.time*4)%4];
 return meleeSummonerPose(e);
}
const twinBladeSprite=typeof Image==='undefined'?null:createGameImage();
if(twinBladeSprite)twinBladeSprite.src='assets/actors/tundra-twin-blades-poses.png';
const medicalDroneSprite=typeof Image==='undefined'?null:createGameImage();
if(medicalDroneSprite)medicalDroneSprite.src='assets/actors/tundra-medical-drone.png';
const healSprites=typeof Image==='undefined'?null:createGameImage();
if(healSprites)healSprites.src='assets/effects/heal-particles.png';
function meleeSummonerPose(e){
 if(e.fallenAt!==undefined)return [4,Math.min(3,Math.floor((elapsed-e.fallenAt)/.14))];
 if(e.summonPoint)return summonPose(e);
 if(e.warningTarget)return [2,e.cd>attackWarningDuration(e)/2?0:1];
 if(e.attackFlashUntil>elapsed)return [2,e.attackFlashUntil-elapsed>attackFlashDuration/2?2:3];
 return e.moving?[1,Math.floor((e.strideDistance??0)/6)%4]:[0,Math.floor(e.poseClock*4)%4];
}
const crossbowSprite=typeof Image==='undefined'?null:createGameImage();
if(crossbowSprite)crossbowSprite.src='assets/actors/tundra-crossbow-poses.png';
const droneSprite=typeof Image==='undefined'?null:createGameImage();
if(droneSprite)droneSprite.src='assets/actors/tundra-bomb-drone.png';
const blastSprites=typeof Image==='undefined'?null:createGameImage();
if(blastSprites)blastSprites.src='assets/effects/drone-blast-particles.png';
function crossbowPose(e){
 if(e.fallenAt!==undefined)return [4,Math.min(3,Math.floor((elapsed-e.fallenAt)/.14))];
 if(e.summonPoint)return summonPose(e);
 if(e.warningTarget)return [2,e.cd>attackWarningDuration(e)/2?0:1];
 const shotAge=elapsed-e.firedAt;
 if(shotAge<.24)return [2,shotAge<.10?2:3];
 return e.moving?[1,Math.floor(e.strideDistance/6)%4]:[0,Math.floor(e.poseClock*4)%4];
}
if(houndSprite)houndSprite.src='assets/actors/tundra-hound-poses.png';
function meleeCreaturePose(e){
 if(e.fallenAt!==undefined)return [3,Math.min(3,Math.floor((elapsed-e.fallenAt)/.14))];
 if(e.warningTarget)return [2,e.cd<=0?2:e.cd>attackWarningDuration(e)/2?0:1];
 const remaining=e.attackFlashUntil-elapsed;
 if(remaining>0)return [2,remaining>attackFlashDuration*.65?2:3];
 return e.moving?[1,Math.floor((e.strideDistance??0)/6)%4]:[0,Math.floor(e.poseClock*4)%4];
}
function drawEnemy(e){
  const dead=e.fallenAt!==undefined,landed=dead&&e.flightStep===deathFlightSteps;
  const chilled=!dead&&e.status?.cold>0&&!(e.status.freeze>0);
  ctx.save();
  if(e.transit&&e.shiftSource)ctx.globalAlpha*=1-transitionEase(-shiftFadeTime,0,elapsed-e.shiftSource.collapse.start);
  if(dead&&(e.bloodPhase||isTownEnemy(e)||level.theme==='snowfield'))ctx.filter='grayscale(1)';
  if(e.kind==='幽灵'){ctx.fillStyle='#c3e5fa';ctx.fillRect(e.x-5,e.y-8,10,9);ctx.fillText('魂',e.x-5,e.y-10);ctx.restore();return;}
  const age=elapsed-(e.hitAt??-Infinity);
  const recoil=!dead&&attackKnockbackEnabled&&age>=0&&age<.13?5*(1-age/.13):0;
  const color=e.heavy?'#ab688d':e.color??(e.ranged?'#9284b8':'#bd7863');
  const flashAge=Math.min(age>=0?age:Infinity,elapsed-(e.damageFlashAt??-Infinity));
  const flashInk=dead?null:flashAge<.065?'#fff9e9':flashAge>=.11&&flashAge<.17?'#e7c5ac':null;
  const bodyX=e.x+Math.cos(e.hitAngle||0)*recoil,bodyY=e.y+Math.sin(e.hitAngle||0)*recoil-(e.lift??0);
  if(e.final){
   if(ending)drawEncounterRig(e);else GVFinalBossArt.actor(ctx,e,endingRig,elapsed);
  }else if(!dead&&e.bloodPhase&&e.cast?.row===6&&bloodTransformArt?.naturalWidth){
   const pose=bloodTransformPose(elapsed-e.cast.start);
   drawHeavySprite(bloodTransformArt,pose.col*128,pose.row*128,bodyX,bodyY,e.look,flashInk,chilled,128,106);
  }else if(e.bloodPhase&&ducareSheets[e.bloodPhase-1]?.naturalWidth){
   const row=dead?7:e.cast?.row??(e.moving?1:0);
   const age=dead?elapsed-e.fallenAt:e.cast?elapsed-e.cast.start:bossScene?.time??elapsed;
   const frame=dead?Math.min(3,Math.floor(age/.14)):e.cast&&row!==3&&row!==6?Math.min(3,Math.floor(age*4/e.cast.duration)):Math.floor(age*6)%4;
   drawHeavySprite(ducareSheets[e.bloodPhase-1],frame*128,row*128,bodyX,bodyY,e.look,flashInk,chilled,128,106);
  }else if(bossScene?.type==='transform'&&bossScene.enemy===e&&jesseltonSheet?.naturalWidth){
   drawJesseltonTransition(e.x,e.y,bossScene.look,bossScene.time);
  }else if(e.kind===bladeName&&bladeSheet?.naturalWidth){
   const [row,col]=emperorPose(e);
   drawHeavySprite(bladeSheet,col*107,row*107,bodyX,bodyY,e.look,flashInk,chilled,107,100);
  }else if(e.phase&&jesseltonSheet?.naturalWidth){
   const pose=jesseltonPose(e);
   const cell=jesseltonFrame;
   drawHeavySprite(pose.sheet??jesseltonSheet,pose.frame*cell,pose.row*cell,bodyX,bodyY,
    e.rush||(e.phase===1&&e.moving&&!e.warningTarget)?e.look:p.x<e.x?-1:1,flashInk,chilled,cell,jesseltonFoot);
   if(e.phase===2){drawRushWake(e);drawRushFlare(e);}
  }else if(e.kind==='特种炮兵'&&artillerySprites[e.ranged?'launcher':'sickle']?.naturalWidth){
   drawArtillery(e,bodyX,bodyY,flashInk,chilled);
  }else if((e.kind==='双刀兵'&&twinBladeSprite?.naturalWidth)||(e.kind==='盾兵'&&shieldSprite?.naturalWidth)){
   const [row,frame]=meleeSummonerPose(e);
   const sheet=e.kind==='双刀兵'?twinBladeSprite:shieldSprite;
   drawHeavySprite(sheet,frame*64,row*64,bodyX,bodyY,e.look,flashInk,chilled,64,60);
  }else if(e.kind==='弩手'&&crossbowSprite?.naturalWidth){
   const [row,frame]=crossbowPose(e);
   drawHeavySprite(crossbowSprite,frame*64,row*64,bodyX,bodyY,e.look,flashInk,chilled,64,60);
  }else if(isTownEnemy(e)&&townEnemySheets[e.kind]?.naturalWidth){
   const [row,frame]=meleeCreaturePose(e);
   drawHeavySprite(townEnemySheets[e.kind],frame*64,row*64,bodyX,bodyY,e.look,flashInk,chilled,64,60);
  }else if(e.kind==='军犬'&&houndSprite?.naturalWidth){
   const [row,frame]=meleeCreaturePose(e);
   drawHeavySprite(houndSprite,frame*64,row*64,bodyX,bodyY,e.look,flashInk,chilled,64,60);
  }else if(isPrisoner(e)&&prisonerAtlas?.naturalWidth){
   ctx.filter='none';
   drawPrisoner(e,bodyX,bodyY,flashInk,landed,chilled&&!flashInk);
  }
  else{
   if(chilled&&!flashInk)ctx.filter='sepia(1) saturate(2.8) hue-rotate(165deg) brightness(1.12)';
   if(dead){
    ctx.translate(bodyX,bodyY);
    ctx.rotate(Math.min(1,(elapsed-e.fallenAt)/deathFlightDuration)*Math.PI/2);
    drawActor(0,0,e.look??1,color,e.heavy,flashInk);
   }else drawActor(bodyX,bodyY,p&&p.x<e.x?-1:1,color,e.heavy,flashInk);
  }
  ctx.restore();
  if(dead)return;
  drawFrost(e,bodyX,bodyY);
  const bar=worldBar(e,false);
  const st=e.status;
  if(st){const tag=[st.freeze>0?'冻':st.cold>0?'寒':'',st.panic>0?'慌':'',st.slow>0||st.sandSlow>0?'缓':'',st.dot>0?'蚀'+st.stacks:''].join('');
   if(tag){ctx.fillStyle='#a9dcff';ctx.fillText(tag,bar.x,bar.y-3);}
   if(st.weaken>0){ctx.fillStyle='#d9acff';ctx.fillText('弱',bar.x+(tag?ctx.measureText(tag).width:0),bar.y-3);}
  }
  if(e.isBoss||e.phase)return;
  drawWorldHealth(e,bar,'#dd8272');
 }
function summonPose(e){
 return [3,Math.floor((elapsed-e.summonedAt)/summonFrameTime)%4];
}
function beginDroneCall(e,target,type){
 e.droneType=type;
 e.summonedAt=elapsed;
 e.summonPoint={x:target.x,y:target.y};
}
function launchSummonedDrone(e){
 const view=cameraView();
 const drone={...e.summonPoint,startX:view.x-32,startY:view.y+view.height*.2,calledAt:elapsed,arrivesAt:elapsed+1.2};
 e.summonPoint=null;
 if(e.droneType==='heal')healingDrones.push({...drone,nextHeal:1});
 else bombDrones.push({...drone,nextBomb:1,attack:factions.enemyAttack(e)*.7});
}
function updateHealingDrones(){
 for(const drone of healingDrones){
  const age=elapsed-drone.arrivesAt;
  while(age>=drone.nextHeal&&drone.nextHeal<=droneLifetime){
   for(const e of enemies){
    if(e.hp<=0||e.hp>=e.max||dist(drone,e)>healRadius)continue;
    const gain=Math.min(e.max-e.hp,e.max*healFraction);
    e.hp+=gain;
    for(let tile=0;tile<3;tile++){
     const angle=(tile+drone.nextHeal*.23)*Math.PI*2/3;
     sparks.push({healMote:true,tile,x:e.x+Math.cos(angle)*11,y:e.y-12+Math.sin(angle)*5,
      drift:Math.cos(angle)*7,life:.65+tile*.08,t:.65+tile*.08});
    }
    sparks.push({x:e.x,y:enemyBarY(e)-3,t:.65,text:'+'+Math.round(gain),numeric:true,color:'#a3f5c6'});
   }
   drone.nextHeal++;
  }
 }
 healingDrones=healingDrones.filter(d=>elapsed-d.arrivesAt<droneLifetime);
}
function updateBombDrones(){
 for(const drone of bombDrones){
  const age=elapsed-drone.arrivesAt;
  while(age>=drone.nextBomb && drone.nextBomb<droneLifetime){
   spawnBombBlast(drone);
   for(const unit of [p,...p.battle.allies]){
    if(unit.hp>0&&dist(unit,drone)<=bombRadius+radius(unit))hurtFriendly(unit,drone.attack);
   }
   drone.nextBomb+=bombInterval;
  }
 }
 bombDrones=bombDrones.filter(drone=>elapsed-drone.arrivesAt<droneLifetime);
}
function advanceRocket(rocket,dt){
 if(dt<=0)return;
 const speed=Math.hypot(rocket.vx,rocket.vy);
 let travel=Math.min(rocket.remaining,speed*dt);
 while(travel>0){
  const step=Math.min(6,travel);
  const next={x:rocket.x+rocket.vx/speed*step,y:rocket.y+rocket.vy/speed*step};
  if(!GVMap.sight(level,rocket,next))break;
  rocket.x=next.x;rocket.y=next.y;
  rocket.remaining-=step;travel-=step;
  if(nearestFriendly(rocket,3))break;
  if(travel===0&&rocket.remaining>.001)return;
 }
 sparks.push({blast:true,rocketImpact:true,x:rocket.x,y:rocket.y,t:.44,life:.44});
 for(const unit of [p,...p.battle.allies]){
  if(unit.hp>0&&dist(rocket,unit)<=24+radius(unit)&&GVMap.sight(level,rocket,unit))hurtFriendly(unit,rocket.attack);
 }
 rocket.life=0;
}
function spawnBombBlast(drone){
 drone.lastImpact=elapsed;
 const add=(tile,angle,speed,lift,life,size)=>{
  sparks.push({blast:true,tile,x:drone.x,y:drone.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed*.75-lift,
   gravity:tile===2?-12:110,t:life,life,size,angle});
 };
 const offset=Math.random()*2*Math.PI;
 // Smoke behind the flame, with glowing shrapnel painted last.
 for(let i=0;i<6;i++)add(2,offset+i*Math.PI/3,38,30,.78+Math.random()*.16,22);
 add(0,0,0,16,.36,52);
 for(let i=0;i<5;i++)add(0,offset+i*2*Math.PI/5,65,18,.29+Math.random()*.10,29);
 for(let i=0;i<12;i++){
  const angle=offset+i*Math.PI/6;
  add(i%3===0?3:1,angle,92+Math.random()*48,25,.42+Math.random()*.20,13);
 }
}
function drawBlastParticle(s){
 if(!blastSprites?.naturalWidth)return;
 const age=s.life-s.t,fraction=age/s.life;
 const size=Math.round(s.size*(s.tile===2?.65+fraction:1-fraction*.4));
 ctx.save();
 ctx.translate(Math.round(s.x+s.vx*age),Math.round(s.y+s.vy*age+.5*s.gravity*age*age));
 ctx.globalAlpha=Math.min(1,(1-fraction)*2);
 if(s.tile===1||s.tile===3)ctx.rotate(s.angle+Math.PI/4+(s.tile===3?age*5:0));
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(blastSprites,s.tile*8,0,8,8,-size/2,-size/2,size,size);
 if(s.tile===0&&age<.14){
  const ray=2*Math.ceil(size*(1-age/.14)/4);
  ctx.fillStyle='#fff8d6';
  ctx.fillRect(-ray/2,-2,ray,4);
  ctx.fillRect(-2,-ray/2,4,ray);
 }
 ctx.restore();
}
// Unit-circle samples trace eight separate arcs. Snap them to the same grid at every radius.
const bombArcSamples=[];
for(let octant=0;octant<8;octant++){
 for(let step=-6;step<=6;step++){
  const angle=octant*Math.PI/4+step*.039;
  bombArcSamples.push([Math.cos(angle),Math.sin(angle)]);
 }
}
function drawBombArcs(radius,ink,size){
 ctx.fillStyle=ink;
 for(const [dx,dy] of bombArcSamples){
  ctx.fillRect(2*Math.round(dx*radius/2)-size/2,2*Math.round(dy*radius/2)-size/2,size,size);
 }
}
function drawBombZone(drone){
 const until=drone.nextBomb-(elapsed-drone.arrivesAt);
 const impact=elapsed-(drone.lastImpact??-Infinity);
 const beat=until<.25?2:until<.5?1:0;
 const ink=impact<.14?'#fff1be':beat===2?'#ffbf66':beat===1?'#eaa462':'#c48e6b';
 ctx.save();
 ctx.translate(Math.round(drone.x),Math.round(drone.y));
 drawBombArcs(bombRadius,'#544348',4);
 drawBombArcs(bombRadius,ink,2);
 const gap=12-beat*4;
 for(let i=0;i<4;i++){
  ctx.fillStyle='#544348';ctx.fillRect(gap,-2,7,4);
  ctx.fillStyle=ink;ctx.fillRect(gap+1,-1,5,2);
  ctx.rotate(Math.PI/2);
 }
 if(impact<.34){
  const t=impact/.34;
  ctx.globalAlpha=1-t*t;
  const radius=6+(bombRadius-6)*(1-(1-t)**2);
  drawBombArcs(radius,'#c36539',6);
  drawBombArcs(radius,'#ffe4a0',3);
 }
 ctx.restore();
}
function dronePosition(drone){
 const remaining=clamp((drone.arrivesAt-elapsed)/(drone.arrivesAt-drone.calledAt),0,1);
 const ease=remaining*remaining,age=Math.max(0,elapsed-drone.arrivesAt);
 const hoverY=drone.y-42-2*Math.sin(age*5);
 return {x:drone.x+(drone.startX-drone.x)*ease,y:hoverY+(drone.startY-hoverY)*ease};
}
function drawBombDrone(drone){
 const until=drone.nextBomb-(elapsed-drone.arrivesAt);
 const pos=dronePosition(drone);
 const height=drone.y-pos.y;
 ctx.save();ctx.translate(Math.round(pos.x),Math.round(pos.y));
 if(until<.48){
  const drop=Math.round(height*(1-until/.48)**2);
  hostileFallback(-3,drop,6,8);ctx.fillStyle='#413d41';ctx.fillRect(-3,drop,6,8);
  ctx.fillStyle='#ef9855';ctx.fillRect(-2,drop+5,4,2);
 }
 ctx.imageSmoothingEnabled=false;
 if(droneSprite?.naturalWidth)ctx.drawImage(droneSprite,-15,-13);
 ctx.restore();
}
function drawHealZone(drone){
 const age=elapsed-drone.arrivesAt;
 ctx.save();ctx.translate(Math.round(drone.x),Math.round(drone.y));
 ctx.globalAlpha=.6;
 drawBombArcs(healRadius,'#69bd9e',3);
 if(age>=0){
  const phase=age%1;
  ctx.globalAlpha=.55*(1-phase);
  drawBombArcs(healRadius*phase,'#adffca',3);
 }
 ctx.restore();
}
function drawHealingDrone(drone){
 const pos=dronePosition(drone);
 ctx.save();ctx.translate(Math.round(pos.x),Math.round(pos.y));
 ctx.imageSmoothingEnabled=false;
 if(medicalDroneSprite?.naturalWidth)ctx.drawImage(medicalDroneSprite,-16,-8);
 ctx.restore();
}
function drawChest(q){if(mapReady)tile(chest?13:12,q.x-20,q.y-20,40);else{ctx.fillStyle='#bc9567';ctx.fillRect(q.x-15,q.y-12,30,24);}}
function drawEntryFootfall(jump){
 const arc=4*jump*(1-jump);
 ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y));ctx.scale(UNIT,UNIT);
 if(p.y<=level.entry.wallY){
  const w=Math.round(10-5*arc);
  ctx.fillStyle='rgba(16,23,33,'+(.48-.2*arc)+')';
  ctx.fillRect(-w,0,w*2,2);ctx.fillRect(2-w,-1,2*w-4,4);
 }
 if(jump===1){
  const t=clamp((entryTime-entryLanding)/(entryDuration-entryLanding),0,1);
  const ink=level.theme==='snowfield'?entryIce:entryStone;
  ctx.globalAlpha=(1-t)**1.4;
  for(let i=0;i<10;i++){
   const lane=Math.floor(i/2),side=i%2?1:-1;
   const dx=side*Math.round(4+(10+lane*3)*t),dy=lane%3-Math.round((3+lane)*4*t*(1-t));
   ctx.fillStyle=i%3?ink.dust:ink.edge;ctx.fillRect(dx,dy,4,2);
  }
 }
 ctx.restore();
}
const stallCloths=Object.fromEntries(floorThemes.map(theme=>[theme,loadSprite('maps/merchant/cloth-'+theme)]));
const serviceArt={
 sign:loadSprite('maps/merchant/absent-sign'),
 heal:loadSprite('maps/merchant/medicine-bag'),
 refresh:loadSprite('maps/merchant/stock-trunk')
};
function drawStallCloth(){
 const cloth=stallCloths[level.theme];
 const {x,y}=level.merchant;
 if(cloth?.naturalWidth)ctx.drawImage(cloth,x-111,y+17,224,80);
}
// Draw the native font on whole display pixels while keeping each label on its world anchor.
function placeShopLabel(view,x,y,size=1){
 const scale=Math.max(1,Math.round(view.scale*size));
 const left=Math.round(x*view.scale)-Math.round(view.x*view.scale);
 const top=Math.round(y*view.scale)-Math.round(view.y*view.scale);
 ctx.setTransform(scale,0,0,scale,left,top);
}
function priceTag(x,y,price,active,view){
 const digits=String(price);
 ctx.save();placeShopLabel(view,x,y,UNIT*.8);
 const width=10+GVShopFont.width(digits,8);
 ctx.fillStyle='#503c38';ctx.fillRect(0,1,width,8);
 ctx.fillStyle=active?'#ffe9b2':'#ccb996';ctx.fillRect(1,0,width-2,8);
 ctx.fillRect(0,2,1,4);
 ctx.fillStyle='#87562e';ctx.fillRect(2,2,4,4);
 ctx.fillStyle='#e8b950';ctx.fillRect(3,2,2,3);
 GVShopFont.draw(ctx,digits,8,7,8,'#422f2e');
 ctx.restore();
}
function focusMark(x,y){
 const lift=Math.floor((Math.sin(shopClock*4)+1)*1.2);
 ctx.fillStyle='#3e3334';ctx.fillRect(x-4,y-lift,8,3);ctx.fillRect(x-2,y+3-lift,4,2);
 ctx.fillStyle='#ffe5a2';ctx.fillRect(x-3,y-lift,6,2);ctx.fillRect(x-1,y+2-lift,2,2);
}
function drawStallGoods(station,view){
 const {x,y,index}=station,active=station===shopFocus;
 const item=mode==='timepiece'&&index===timepieceDisplaySlot?C.endOfTime:offers[index];
 // A small pool of reflected colour leaves the cloth visible beneath the stock.
 if(item){
  ctx.save();ctx.translate(x,y-4);ctx.fillStyle=lootColors[item.tier-1];
  for(const [width,height,opacity] of [[13,4,.09],[10,3,.12]]){
   ctx.globalAlpha=opacity;ctx.beginPath();ctx.ellipse(0,0,width,height,0,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();drawItemIcon(item.name,x,y,30);
  priceTag(x+1,y+3,offerPrice(item),active,view);
 }else{
  // The vendor turns over the price ticket when the item is gone.
  ctx.fillStyle='#674f44';ctx.fillRect(x+2,y+6,12,6);
  ctx.fillStyle='#a58f73';ctx.fillRect(x+1,y+5,12,5);
 }
 if(active)focusMark(x,y-30);
}
function drawService(station,active){
 const {x,y,kind}=station,art=serviceArt[kind];
 const pressed=kind==='refresh'&&shopClock<refreshPressedUntil;
 const width=kind==='sign'?45:kind==='refresh'?48:39,height=kind==='sign'?45:kind==='refresh'?39:36;
 drawPropShadow(x-width*.35,x+width*.38,y+1,4);
 if(art?.naturalWidth)ctx.drawImage(art,x-width/2,y-height+(pressed?2:0),width,height-(pressed?2:0));
 if(active)focusMark(x,y-height-7);
}
// Layout in the same native font pixels used by placeShopLabel.
let speechHudRects=null,speechPlacement=null;
const speechHudIds=['hud','location','pause','loot-preview','interact','message','controls-help','panel'];
if(typeof ResizeObserver!=='undefined'){
 const observer=new ResizeObserver(()=>{speechHudRects=null;});
 for(const id of speechHudIds)observer.observe($(id));
}
function getSpeechHudRects(){
 if(speechHudRects)return speechHudRects;
 const field=canvas.getBoundingClientRect?.();
 speechHudRects=[];
 if(!field?.width||!field.height)return speechHudRects;
 const sx=canvas.width/field.width,sy=canvas.height/field.height;
 for(const id of speechHudIds){
  const element=$(id),box=element?.hidden?null:element?.getBoundingClientRect?.();
  if(!box?.width||!box.height||window.getComputedStyle?.(element).visibility==='hidden')continue;
  speechHudRects.push({
   left:(box.left-field.left)*sx,right:(box.right-field.left)*sx,
   top:(box.top-field.top)*sy,bottom:(box.bottom-field.top)*sy
  });
 }
 return speechHudRects;
}
function layoutMerchantSpeech(view,x,y,speech,headOffset){
 const scale=Math.max(1,Math.round(view.scale));
 const ax=Math.round(x*view.scale)-Math.round(view.x*view.scale);
 const ay=Math.round((y-headOffset)*view.scale)-Math.round(view.y*view.scale);
 const hud=getSpeechHudRects(),last=speechPlacement;
 if(last&&last.hud===hud&&last.ax===ax&&last.ay===ay&&last.scale===scale&&last.line===speech)return last.box;
 const minX=Math.ceil(-ax/scale)+3,maxX=Math.floor((canvas.width-ax)/scale)-3;
 const minY=Math.ceil(-ay/scale)+3,maxY=Math.floor((canvas.height-ay)/scale)-3;
 const obstacles=hud.map(r=>({left:Math.floor((r.left-ax)/scale)-4,right:Math.ceil((r.right-ax)/scale)+4,
  top:Math.floor((r.top-ay)/scale)-4,bottom:Math.ceil((r.bottom-ay)/scale)+4}));
 // Keep the merchant, price tickets and ordinary shop's door sign visible when the bubble moves.
 const ratio=view.scale/scale;
 obstacles.push({left:-20*ratio,right:20*ratio,top:4*ratio,bottom:56*ratio});
 for(const station of level.stations){
  const dx=(station.x-x)*ratio,dy=(station.y-y+headOffset)*ratio;
  if(station.kind==='goods')obstacles.push({left:dx-15*ratio,right:dx+30*ratio,top:dy-25*ratio,bottom:dy+14*ratio});
  if(station.kind==='exit'&&!level.hall)obstacles.push({left:dx-26,right:dx+26,top:dy-19,bottom:dy+2});
 }
 const advance=GVShopFont.width(speech,12);
 let best=null,bestScore=Infinity;
 // Try the original line first, then progressively narrower balanced lines if space is tight.
 const maxText=Math.max(12,Math.min(300,maxX-minX-16)),maxRows=Math.max(1,Math.floor((maxY-minY-4)/14));
 const invitation=speech===shopGreetings.timepiece;
 const pieces=invitation?timepiecePhrases.flatMap(word=>GVShopFont.width(word,12)<=maxText?[word]:Array.from(word)):Array.from(speech);
 const units=pieces.map(ch=>({ch,w:GVShopFont.width(ch,12)}));
 const widest=units.reduce((w,g)=>Math.max(w,g.w),1);
 for(let rows=1;rows<=Math.min(units.length||1,maxRows);rows++){
  const wrap=Math.min(maxText,Math.max(widest,Math.ceil(advance/rows)+Math.min(widest,12)-1));
  const lines=[],widths=[];let line='',used=0;
  for(const {ch,w} of units){
   if(used&&(used+w>wrap||(invitation&&line.endsWith('。')))){lines.push(line);widths.push(used);line='';used=0;}
   line+=ch;used+=w;
  }
  lines.push(line);widths.push(used);
  const width=Math.max(...widths)+16,height=18+(lines.length-1)*14;
  const preferredLeft=-Math.round(width/2),rowCost=(lines.length-1)*15;
  if(rowCost>bestScore||height>maxY-minY)break;
  const xs=[preferredLeft,minX,maxX-width],ys=[-height,minY,maxY-height];
  for(const r of obstacles){
   xs.push(Math.floor(r.left-width),Math.ceil(r.right));
   ys.push(Math.floor(r.top-height),Math.ceil(r.bottom));
  }
  for(const top of new Set(ys.map(v=>clamp(v,minY,maxY-height)))){
   const band=obstacles.filter(r=>top<r.bottom&&top+height>r.top);
   for(const left of new Set(xs.map(v=>clamp(v,minX,maxX-width)))){
    const overlap=band.reduce((area,r)=>area+Math.max(0,Math.min(left+width,r.right)-Math.max(left,r.left))*
     (Math.min(top+height,r.bottom)-Math.max(top,r.top)),0);
    const score=1000*overlap+Math.hypot(left-preferredLeft,top+height)+rowCost;
    if(score<bestScore){bestScore=score;best={left,top,width,height,lines};}
   }
  }
  if(bestScore===0||wrap===12)break;
 }
 const box=best||{left:-Math.round((advance+16)/2),top:-18,width:advance+16,height:18,lines:[speech]};
 speechPlacement={hud,ax,ay,scale,line:speech,box};
 return box;
}
function drawMerchantSpeech(view,x,y,speech=merchantLine,headOffset=45){
 const size=64*actorPixel,spriteTop=y-24*UNIT;
 if(x+size/2<=view.x||x-size/2>=view.x+view.width||spriteTop+size<=view.y||spriteTop>=view.y+view.height)return;
 const {left,top,width,height,lines}=layoutMerchantSpeech(view,x,y,speech,headOffset),bottom=top+height;
 ctx.save();placeShopLabel(view,x,y-headOffset);
 ctx.fillStyle='#29262b';ctx.fillRect(left-1,top-1,width+2,height+2);
 ctx.fillStyle='#eee0c1';ctx.fillRect(left,top,width,height);
 // Point from the nearest side towards the merchant's head, even beside or below a HUD panel.
 const tx=clamp(0,left+4,left+width-4),ty=clamp(4,top+4,bottom-4);
 if(Math.abs(tx)>Math.abs(4-ty)){
  const east=tx<0,edge=east?left+width:left;
  ctx.fillRect(edge-(east?0:2),ty-4,2,7);ctx.fillRect(edge+(east?2:-4),ty-3,2,4);
 }else{
  const down=ty<4,edge=down?bottom:top;
  ctx.fillRect(tx-4,edge-(down?0:2),7,2);ctx.fillRect(tx-3,edge+(down?2:-4),4,2);
 }
 lines.forEach((line,i)=>GVShopFont.draw(ctx,line,left+8,top+13+i*14,12,'#352d2a'));
 ctx.restore();
}
function drawMerchantRoom(view){
 if(!level.hall)drawStallCloth();
 const layers=level.hall?GVHallArt.layers(ctx,level,shopClock,mode==='dialogue'?null:shopFocus):level.props.filter(prop=>prop.solid).map(prop=>({y:GVMap.propBase(prop).bottom,paint:()=>drawProp(prop)}));
 for(const station of level.stations){
  const {x,y,kind}=station,active=station===shopFocus;
  if(kind==='goods'){
   drawStallGoods(station,view);
  }else if(kind==='refresh'||kind==='heal'||kind==='sign'){
   layers.push({y,paint:()=>drawService(station,active)});
  }else if(kind==='cradle'&&active&&mode==='hall'){
   layers.push({y,paint:()=>focusMark(x,y-52)});
  }else if(kind==='merchant'){
   layers.push({y,paint:()=>{
    drawPropShadow(x-12,x+13,y+2,5);
    if(merchantSprite?.naturalWidth){
     const size=64*actorPixel;
     const frame=Math.floor(shopClock*4)%4;
     ctx.drawImage(merchantSprite,frame*64,0,64,64,x-size/2,y-24*UNIT,size,size);
    }
   }});
  }else if(kind==='exit'&&!level.hall){
   ctx.save();placeShopLabel(view,x,y);
   const label=room===totalRooms?'逃脱 ↑':'出口 ↑';
   const textWidth=GVShopFont.width(label,12);
   const width=Math.max(38,textWidth+6);
   ctx.fillStyle='#23282c';ctx.fillRect(-Math.round(width/2),-16,width,16);
   GVShopFont.draw(ctx,label,-Math.round(textWidth/2),-4,12,'#ddcfab');ctx.restore();
  }
 }
 layers.push({y:p.y,paint:drawArmedPlayer});
 layers.sort((a,b)=>a.y-b.y);for(const layer of layers)layer.paint();
 if(mode==='dialogue'&&hallSpeaker?.kind==='core')drawMerchantSpeech(view,hallSpeaker.x,hallSpeaker.y,hallSpeaker.line,52);
 else if(shopClock<speechUntil)drawMerchantSpeech(view,level.merchant.x,level.merchant.y);
}
const endingRig=loadSprite('actors/ending-vehicle');
const endingReveal={wipeStart:.8,wipeEnd:1.9,chargeAt:3.05};
let endingSilhouette=null;
function getEndingSilhouette(){
 if(!endingSilhouette){
  const mask=document.createElement('canvas');mask.width=mask.height=64;
  const g=mask.getContext('2d');g.drawImage(endingRig,0,0,64,64,0,0,64,64);
  g.globalCompositeOperation='source-in';g.fillStyle='#020306';g.fillRect(0,0,64,64);
  endingSilhouette=mask;
 }
 return endingSilhouette;
}
let ending=null;
const finalActionLabels={
 chargeAim:'蛮横冲撞',charge:'蛮横冲撞',impactAim:'废铁齐射',impact:'废铁齐射',
 barrageAim:'交错铆钉弹幕',barrage:'交错铆钉弹幕',spinAim:'铆锤大风车',spin:'铆锤大风车',
 flankOut:'驶入侧道',flankAim:'场外宽幅冲撞',flankRush:'场外宽幅冲撞',
 shift:'发动机过载',recover:'散热 · 装甲开启'
};
function finalMoveLabel(f){
 if(f.action==='spinApproach')return '大风车 · 驶向场心';
 if(f.action==='spinAim'||f.action==='spin'){
  const turn=f.rotor.dir>0?'顺时针':'逆时针';
  const arms=f.rotor.armOffsets.length===4?'四臂':'双臂';
  return f.action==='spinAim'?arms+'蓄力 · '+turn:arms+'大风车 · '+turn+'跟转';
 }
 if(f.action==='recover'&&f.rotor?.retract)return '收锤散热 · 装甲开启';
 if(f.flankPass){
  const count=f.flankPass+'/'+f.flankTotal+' 趟';
  if(f.action==='flankOut')return count+' · 驶入侧道';
  if(f.action==='flankTurn')return count+(f.flankPass===1?' · 场外瞄准':' · 换边再瞄准');
  if(f.action==='flankAim'||f.action==='flankRush'){
   const side=f.lane.x2>f.lane.x1?'左':'右';
   return count+' · '+(f.action==='flankAim'?side+'侧锁定':'从'+side+'冲入');
  }
 }
 if(f.action==='recover'&&f.departure)return '连撞结束 · 装甲散热';
 if(!f.chainLeg)return finalActionLabels[f.action]||'';
 if(f.action==='recover')return '急刹 · 即将折返';
 if(f.chainLeg===2&&f.action==='chargeAim')return '折返连撞 · 再瞄准';
 return '折返连撞';
}
function enterEnding(practice=false){
 level=GVMap.finalArena();level.practice=practice;
 prepareCombat();
 entryTime=null;secret=false;enteringShop=false;
 coins=[];groundItems=[];$('coin-flights').innerHTML='';
 const boss=GVFinalBoss.create(2*level.center.x-level.bossSpawn.x,level.center.y);
 boss.look=-1;level.finalMech=boss;enemies=[boss];
 mode='ending';ending={phase:'walk',time:0};
 p.x=level.bounds.left-(practice?95:680);p.y=level.center.y;
 close();hud();$('touch-controls').className='ending-walk';
 say('向右穿过检修门，走到场地中央 →');
 $('controls-help').textContent='D / → 向右移动';
}
function enterFinalBattle(){
 captureRunEvent('true_ending_reached',{stage:'真结局首领战',unyielding:p.buffs.不屈});
 ending=null;mode='play';walking=false;keys={};resetStick();
 $('touch-controls').className='final-combat';
 $('controls-help').textContent='WASD / 方向键移动 · 靠近自动攻击 · 空格冲刺 · Esc 暂停';
 hud();
 canvas.focus?.({preventScroll:true});
}
function startFinalPractice(){
 if(typeof GVAssets!=='undefined'&&!GVAssets.ready)return;
 start(totalRooms);
 room=totalRooms;
 Object.assign(p.buffs,{精准:22,灵巧:14,坚守:10,突袭:10,迅捷:8,聚合:2,不屈:200});
 C.apply(p,C.endOfTime);p.hp=C.stats(p).max;
 setShopControls(false);enterEnding(true);
}
function beginFinalVictory(boss){
 if(mode!=='play')return;
 mode='finalVictory';boss.hp=0;
 GVFinalBoss.cancel(boss,level);
 Object.assign(boss.final,{action:'defeat',time:0,duration:3});
 enemies=[];bullets=[];sparks=[];blockPairs=[];healthFragments=[];
 p.battle.allies=[];p.battle.frostParticles=[];
 walking=false;keys={};dash=inv=0;resetStick();bodyFacing=boss.x<p.x?-1:1;
 $('touch-controls').className='ending-scene';$('loot-preview').hidden=true;say('');
 hud();
}
function updateFinalVictory(dt){
 const f=level.finalMech.final;
 f.time=Math.min(f.duration,f.time+dt);poseTime+=dt;
 if(f.time<f.duration)return;
 mode='win';
 captureRunEvent('run_ended',{outcome:'true_victory',stage:'真结局首领战'});
 showFinalResult(true);
}
function showFinalResult(won){
 const title=won?'明天见。':'止步于此。';
 const text=won?'暴躁铁皮的发动机咳了两声，终于熄火。砾把那张画满红叉的地图折好，穿过缓缓开启的车间大门。门外，是她从没见过的清晨。':
  '暴躁铁皮擦着墙面刹住了车。一颗松脱的螺母滚到砾的手边。';
 const stats=level.practice?'终章练习':`通过 ${totalRooms} 关`;
 const retry=level.practice?'<button onclick="startFinalPractice()">再练一次</button> ':'';
 modal(`<div class="final-result${won?' dawn':''}"><span class="result-mech" aria-hidden="true"></span><small>${won?'真结局':'终章 · 战败'}${level.practice?' · 练习':''}</small><h2>${title}</h2><p>${text}</p><p class="final-record">${stats}　·　不屈 ${p.buffs.不屈} 层　·　${Math.floor(elapsed)} 秒</p><div>${retry}<button onclick="start()">重新出发</button></div></div>`);
}
const endingKnockback={release:.045,offscreen:.345,land:.89};
const endingGatherTime=1.7,endingRiseTime=1.15,endingTurnTime=.46,endingSurpriseTime=.9;
function updateEnding(dt){
 const e=ending,boss=level.finalMech,center=level.center;
 e.time+=dt;elapsed+=dt;poseTime+=dt;
 if(healthFragments.length){
  advanceHealthFeedback(dt);drawHudLoss('player');
 }
 if(e.phase==='walk'){
  const input=movementInput(),x=level.practice&&!input.len?1:input.x;
  p.x=clamp(p.x+x*150*dt,level.bounds.left-700,center.x);
  // The corridor feeds onto the centre plate. The last steps converge on the point of impact.
  const margin=18*(1-transitionEase(center.x-70,center.x,p.x));
  p.y=clamp(p.y+input.y*75*dt,center.y-margin,center.y+margin);
  walking=Math.abs(x)+Math.abs(input.y)>.01;
  if(x)bodyFacing=x>0?1:-1;
  if(p.x<center.x)return;
  e.phase='reveal';e.time=0;walking=false;bodyFacing=1;
  keys={};resetStick();say('');$('touch-controls').className='final-combat final-arrival';
  $('controls-help').textContent='';
  bossScene={enemy:boss,type:'intro',time:0,duration:4.1};drawBossIntro();
 }else if(e.phase==='reveal'){
  bossScene.time=bossScene.duration*clamp(e.time/endingReveal.chargeAt,0,1);drawBossIntro();
  if(e.time<endingReveal.chargeAt)return;
  bossScene=null;$('boss-intro').hidden=true;e.phase='charge';e.time=0;
 }else if(e.phase==='charge'){
  const contact=center.x+30;
  boss.x=Math.max(contact,boss.x-(535+950*e.time)*dt);
  if(boss.x>contact)return;
  // The ram always lands. Check the relic and stacks only when resolving the aftermath.
  const before=p.hp;
  p.hp=0;dash=inv=0;showHealthLoss(p,before,elapsed,Math.PI,true);hud();
  e.willRevive=hasEndOfTime()&&p.buffs.不屈>=unyieldingThreshold;
  e.phase='flight';e.time=0;
 }else if(e.phase==='flight'){
  const k=endingKnockback,launch=clamp((e.time-k.release)/(k.offscreen-k.release),0,1);
  const exitX=cameraView().x-74;
  p.x=center.x+(exitX-center.x)*launch*(1.18-.18*launch)-85*transitionEase(k.offscreen,k.land,e.time);
  const brake=Math.min(1,e.time/.78);
  boss.x=level.bossSpawn.x+(center.x+30-level.bossSpawn.x)*(1-brake)**3;
  if(e.willRevive&&e.time>=.95){
   Object.assign(p,level.spawn);bodyFacing=-1;facing=Math.PI;
   e.phase='gather';e.time=0;
   if(typeof discoverFinalBoss==='function')discoverFinalBoss();
  }else if(!e.willRevive&&e.time>=1.15){
   mode='win';
   captureRunEvent('run_ended',{outcome:'victory'});
   modal(`<small>终章 · 检修车间</small><h2>本局结束</h2><p>已通过 ${totalRooms} 关 · 用时 ${Math.floor(elapsed)} 秒 · 收集道具 ${p.inventory.length} 件</p><button onclick="start()">再来一局</button>`);
  }
 }else if(e.phase==='gather'&&e.time>=endingGatherTime){
  e.phase='revive';e.time=0;level.revived=true;p.hp=C.stats(p).max;hud();
 }else if(e.phase==='revive'&&e.time>=endingRiseTime){
  e.phase='turn';e.time=0;
 }else if(e.phase==='turn'){
  if(e.time>=endingTurnTime/2)boss.look=1;
  if(e.time>=endingTurnTime){e.phase='surprise';e.time=0;}
 }else if(e.phase==='surprise'){
  if(e.time>=.45)$('touch-controls').className='final-combat final-arrival final-ready';
  if(e.time>=endingSurpriseTime)enterFinalBattle();
 }
}
function drawWorkshopThreshold(map,view,opening){
 const seam=map.bounds.left-63;
 if(view.x<seam){
  const left=view.x,right=Math.min(view.x+view.width,seam);
  ctx.save();ctx.beginPath();ctx.rect(view.x,view.y,seam-view.x+.5,view.height+1);ctx.clip();
  ctx.fillStyle='#06080d';ctx.fillRect(view.x-1,view.y-1,seam-view.x+3,view.height+2);
  ctx.translate(0,map.center.y);
  ctx.fillStyle='#10151e';ctx.fillRect(left,-58,right-left,102);
  ctx.fillStyle='#181e28';ctx.fillRect(left,-30,right-left,71);
  for(let x=Math.floor(left/48)*48;x<right+48;x+=48){
   ctx.fillStyle='#202733';ctx.fillRect(x,-30,46,2);ctx.fillRect(x+4,34,32,1);
   ctx.fillStyle='#121820';ctx.fillRect(x,4,46,1);ctx.fillRect(x+18,5,1,30);
   if(x%192!==0)continue;
   const glow=ctx.createRadialGradient(x+14,-58,1,x+14,-58,62);
   if(glow){glow.addColorStop(0,'rgba(159,119,80,.19)');glow.addColorStop(1,'rgba(159,119,80,0)');ctx.fillStyle=glow;ctx.fillRect(x-49,-119,126,125);}
   ctx.fillStyle='#232832';ctx.fillRect(x,-85,6,56);ctx.fillRect(x-1,-54,9,2);
   ctx.fillStyle='#35333a';ctx.fillRect(x+8,-61,15,6);
   ctx.fillStyle='#90735c';ctx.fillRect(x+11,-60,9,2);
   ctx.fillStyle='#262b32';for(let j=0;j<5;j++)ctx.fillRect(x+7+j*4,26,2,4);
  }
  ctx.restore();
 }
 GVFinalBossArt.entrance(ctx,map,opening);
}
function drawEncounterRig(boss){
 const {phase,time:t}=ending;
 if(phase==='turn'||phase==='surprise'){
  GVFinalBossArt.encounterActor(ctx,boss,endingRig,phase,t);return;
 }
 if(phase==='gather'||phase==='revive'){
  GVFinalBossArt.actor(ctx,boss,endingRig,elapsed);return;
 }
 if(!endingRig?.naturalWidth)return;
 const revealing=phase==='reveal',flight=phase==='flight';
 const progress=phase==='walk'?0:revealing?clamp((t-endingReveal.wipeStart)/(endingReveal.wipeEnd-endingReveal.wipeStart),0,1):1;
 const frame=flight?(t<.17?2:t<.58?3:0):phase==='charge'?2:revealing&&t>=endingReveal.chargeAt-.36?1:0;
 ctx.save();ctx.translate(Math.round(boss.x),Math.round(boss.y));
 ctx.fillStyle='rgba(7,14,21,.63)';ctx.fillRect(-25,1,51,5);ctx.fillRect(-18,-2,35,9);
 if(phase==='charge'||flight&&t<.24)GVFinalBossArt.exhaust(ctx,0,0,-1,t);
 if(flight&&t>.12&&t<.65){
  const u=(t-.12)/.53;
  for(let i=0;i<6;i++){
   const f=(u+i/6)%1;
   ctx.globalAlpha=(1-u)*(1-f);ctx.fillStyle=i%2?'#f6c783':'#bbae8e';
   ctx.fillRect(17+Math.round(48*f),2-Math.round(Math.sin(Math.PI*f)*9),4,2);
  }
  ctx.globalAlpha=1;
 }
 const lamp=progress*(flight?1-transitionEase(.12,.65,t):1);
 if(lamp){
  const beam=ctx.createLinearGradient(-133,-42,-32,-42);
  if(beam){
   beam.addColorStop(0,'rgba(243,175,103,0)');beam.addColorStop(1,'rgba(243,175,103,.30)');
   ctx.save();ctx.globalAlpha=lamp;ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(-32,-43);
   ctx.lineTo(-133,-47);ctx.lineTo(-133,-19);ctx.lineTo(-32,-39);ctx.fill();ctx.restore();
  }
 }
 // Use the same texel size and foot anchor as the live mech, including the reveal mask.
 ctx.scale(-UNIT,UNIT);ctx.imageSmoothingEnabled=false;
 const rows=Math.floor(progress*64);
 if(rows<64)ctx.drawImage(getEndingSilhouette(),0,rows,64,64-rows,-32,-60+rows,64,64-rows);
 if(rows>0)ctx.drawImage(endingRig,frame*64,0,64,rows,-32,-60,64,rows);
 ctx.restore();
}
function drawEndingFlight(t){
 const k=endingKnockback,u=clamp((t-k.release)/(k.land-k.release),0,1);
 const lift=67*4*u*(1-u);
 if(u>0&&t<k.offscreen){
  const streak=Math.round(21*Math.sin(Math.PI*clamp(u/.36,0,1)));
  for(let i=0;i<5;i++){
   ctx.fillStyle=i%2?'#9b7568':'#d4a18c';
   ctx.fillRect(Math.round(p.x+14+(i*11)%25),Math.round(p.y-lift-6-i*5),2+Math.round(streak/(1+i%3)),2);
  }
 }
 ctx.save();ctx.translate(p.x,p.y-lift);
 const turn=clamp(u/.58,0,1);
 ctx.rotate(-1.4*turn*(2-turn));ctx.translate(-p.x,-p.y);drawGravel();ctx.restore();
 if(t<.25){
  ctx.fillStyle='#f1d8b5';for(let i=0;i<10;i++){
   const a=i*2.4,r=8+130*t;
   ctx.fillRect(Math.round(level.center.x+Math.cos(a)*r),Math.round(level.center.y-16+Math.sin(a)*r),3,2);
  }
 }
}
function drawEncounterOverlay(view){
 const {phase,time:t}=ending,w=canvas.width,h=canvas.height;
 if(phase==='revive'){drawRevivalTitle(t);return;}
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 if(phase==='reveal'&&t>=.16){
  const text=t<endingReveal.wipeEnd?'你好。':'你好。再见。';
  const zoom=Math.max(1,Math.round(Math.min(w/500,h/285)));
  const width=GVShopFont.width(text,12),left=-Math.round(width/2),margin=(width/2+7)*zoom;
  const boss=level.finalMech,anchor=clamp((boss.x-10-view.x)*view.scale,margin,w-margin);
  const baseline=Math.max(h*.14+12*zoom,(boss.y-113-view.y)*view.scale);
  ctx.setTransform(zoom,0,0,zoom,Math.round(anchor),Math.round(baseline));
  ctx.fillStyle='#17202a';ctx.fillRect(left-5,-12,width+10,16);
  ctx.fillRect(-2,4,5,2);ctx.fillRect(-1,6,3,2);
  GVShopFont.draw(ctx,text,left,0,12,'#f4e9d8');
 }else if(phase==='flight'&&!ending.willRevive&&t>.62){
  ctx.fillStyle='rgba(4,5,9,'+clamp((t-.62)/.53,0,1)+')';ctx.fillRect(0,0,w,h);
 }
 ctx.restore();
}
// Individual paths start at different distances and bend into Gravel's chest.
const revivalMotes=Array.from({length:42},(_,i)=>{
 const angle=i*2.39996,radius=49+(i*37)%71;
 return {x:Math.cos(angle)*radius,y:Math.sin(angle)*radius*.70,
  bend:((i*19)%47)-23,start:((i*13)%38)/100,duration:.67+(i%6)*.048,
  size:i%7===0?3:i%3===0?2:1,color:['#9fd9e1','#d9fcf8','#90c1d5','#ffcfa3'][i%4]};
});
function drawRevival(e){
 const t=e.time;
 ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y-16));
 if(e.phase==='gather'){
  for(const mote of revivalMotes){
   const u=(t-.16-mote.start*1.23)/(mote.duration*1.12);
   if(u<=0||u>=1)continue;
   for(let tail=2;tail>=0;tail--){
    const v=Math.max(0,u-.033*tail),radius=1-v*v;
    const bend=mote.bend*Math.sin(Math.PI*v);
    const x=Math.round(mote.x*radius+bend*mote.y/92);
    const y=Math.round(mote.y*radius-bend*mote.x/92);
    ctx.globalAlpha=Math.min(1,u*9)/(1+tail*1.5);
    ctx.fillStyle=tail?'#72bfc9':mote.color;
    ctx.fillRect(x,y,mote.size,mote.size);
    if(!tail&&mote.size===3){
     ctx.fillRect(x+1,y-2,1,7);ctx.fillRect(x-2,y+1,7,1);
    }
   }
  }
  const glow=transitionEase(.46,endingGatherTime,t);
  if(glow){
   const reach=Math.round(1+glow*6);
   ctx.globalAlpha=.8*glow;ctx.fillStyle='#96dfe6';
   ctx.fillRect(-reach-2,-1,reach*2+5,3);ctx.fillRect(-1,-reach,3,reach*2+1);
   ctx.fillStyle='#fff3cd';ctx.fillRect(-2,-2,5,5);
  }
 }else if(t<.88){
  const pulse=transitionEase(0,.88,t);
  ctx.globalAlpha=1-pulse;
  for(let i=0;i<20;i++){
   const a=i*2.39996,r=(16+i%6*5)*pulse;
   ctx.fillStyle=i%3?'#c4faf5':'#ffe1b4';
   ctx.fillRect(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r*.46-22*pulse),i%4?2:3,2);
  }
 }
 ctx.restore();
}
function drawReformingGravel(t){
 // Small patches join from boots to ears. Gravel straightens as the last patches arrive.
 if(t<.63)return;
 const form=transitionEase(.63,1.56,t),rise=transitionEase(.96,1.6,t);
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.68+.32*rise);ctx.translate(-p.x,-p.y);
 if(form<1){
  ctx.beginPath();
  for(let row=0;row<14;row++)for(let col=0;col<20;col++){
   const noise=((row*1481+col*641+row*col*91)%101)/101;
   if((13-row)/13*.48+noise*.51<=form)ctx.rect(p.x-40+col*4,p.y-48+row*4,4,4);
  }
  ctx.clip();ctx.filter='brightness('+(1+(1-form)*1.6)+')';
  drawGravel();
 }else drawArmedPlayer();
 ctx.restore();
}
const revivalMotionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
function drawRevivalTitle(t){
 const fade=1-transitionEase(.68,endingRiseTime-.08,t);
 if(fade<=0)return;
 const w=canvas.width,h=canvas.height,base=Math.max(2,Math.floor(Math.min(w/100,h/74)));
 const cx=Math.round(w/2),cy=Math.round(h*.26)-5*base;
 const x=-Math.round(GVShopFont.width('不屈',12)/2);
 ctx.save();ctx.setTransform(base,0,0,base,cx,cy);
 const animate=!revivalMotionPreference?.matches;
 const flash=animate?1-transitionEase(.04,.19,t):0;
 if(animate&&t>.055&&t<.67){
  const travel=transitionEase(.055,.67,t);
  const reach=Math.min(48,w/(2*base)-Math.abs(x)-2);
  // Three staggered pixel streaks detach from either edge of the lettering.
  for(const [row,offset,length] of [[0,0,16],[-3,4,9],[3,7,6]]){
   const head=Math.abs(x)+Math.round(reach*travel)-offset;
   const span=Math.max(1,Math.round(length*(1-travel)));
   const inner=Math.max(0,head-span);
   ctx.globalAlpha=(1-travel)*fade;
   ctx.fillStyle='#69c9e1';
   ctx.fillRect(inner,row,head-inner,1);ctx.fillRect(-head,row,head-inner,1);
   ctx.fillStyle='#e2ffff';
   ctx.fillRect(head-2,row,2,1);ctx.fillRect(-head,row,2,1);
  }
 }
 ctx.globalAlpha=fade;
 GVShopFont.draw(ctx,'不屈',x+1,6,12,'#377c92');
 if(flash>0){
  ctx.globalAlpha=.85*flash;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]])
   GVShopFont.draw(ctx,'不屈',x+dx,5+dy,12,'#d9ffff');
 }
 ctx.globalAlpha=fade;
 GVShopFont.draw(ctx,'不屈',x,5,12,flash>.5?'#ffffff':'#f2fdff');
 ctx.restore();
}

function drawQuicksand(){
 const sand=p?.battle?.sand;
 if(level.shop||!sand?.tiles.size||!quicksandArt?.naturalWidth)return;
 const size=GVMap.size,now=p.battle.time;
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(const {x,y,from} of sand.tiles.values()){
  const left=sand.tiles.has((x-1)+','+y),right=sand.tiles.has((x+1)+','+y);
  const top=sand.tiles.has(x+','+(y-1)),bottom=sand.tiles.has(x+','+(y+1));
  ctx.save();ctx.translate(x*size,y*size);ctx.scale(size/24,size/24);
  ctx.globalAlpha=cleared?.9:.9*Math.min(1,.4+(now-from)*5);
  // Stepped margins only on exposed banks, so adjoining cells share a sand bed.
  ctx.beginPath();
  for(let row=0;row<24;row++){
   if((!top&&row===0)||(!bottom&&row===23))continue;
   const corner=(!top&&row<4)||(!bottom&&row>19);
   const a=left?0:corner?4:1+(row%7<3?1:0);
   const b=right?24:corner?20:23-(row%8<4?1:0);
   ctx.rect(a,row,b-a,1);
  }
  ctx.clip();ctx.translate(12,12);ctx.rotate(((x+3*y)%4)*Math.PI/2);
  ctx.drawImage(quicksandArt,-12,-12,24,24);ctx.restore();
 }
 ctx.restore();
}
function draw(){
 const view=cameraView();
 ctx.setTransform(view.scale,0,0,view.scale,-Math.round(view.x*view.scale),-Math.round(view.y*view.scale));
 if(level.hall){GVHallArt.ground(ctx,level,shopClock);drawMerchantRoom(view);return;}
 if(level.finalArena){
  GVFinalBossArt.ground(ctx,level,view,level.finalMech);
  const door=ending?.phase==='walk'?transitionEase(level.bounds.left-156,level.bounds.left-78,p.x):1;
  drawWorkshopThreshold(level,view,door);
  drawQuicksand();
  GVFinalBossArt.hazards(ctx,level.finalMech,endingRig);
 }else{
  ground();if(room>0&&p&&level.entry)drawEntryWall();drawDecals();drawQuicksand();drawSnowSteps();drawSceneShadows();for(const prop of level.props)if(!prop.solid&&!prop.collected)drawProp(prop);drawBreakables();
  const ex=level.exit.x,ey=level.exit.wallY;
  const door=level.theme==='snowfield'?snowImages[cleared?'stone-door-open':'stone-door-closed']:wallImages[cleared?'door-open':'door-closed'];
  if(level.royalAvenue&&royalArt[cleared?'gate-open':'gate-closed']?.naturalWidth)drawRoyalGate(ex,ey+46);
  else if(door){ctx.imageSmoothingEnabled=false;ctx.drawImage(door,ex-13*UNIT,ey+40-30*UNIT,26*UNIT,32*UNIT);}else{ctx.fillStyle=cleared?'#78bea5':'#48515f';ctx.fillRect(ex-15,ey+12.5,30,27.5);}
  drawLighting();if(!level.royalAvenue)drawExitSignal(ex,ey+40);
 }
 ctx.font=worldTextFont;
 if(level.shop){drawMerchantRoom(view);return;}
 const layers=[];
 if(level.finalMech?.final.action==='defeat'){
  const boss=level.finalMech;
  layers.push({y:boss.y,paint:()=>GVFinalBossArt.actor(ctx,boss,endingRig,elapsed,boss.final.time)});
 }
 for(const lamp of level.lamps||[])layers.push({y:lamp.y,paint:()=>drawRoyalLamp(lamp)});
 for(const zone of kingdoms)drawKingdom(zone);
 for(const e of enemies)if(e.bloodPhase)drawBloodFields(e);
 for(const drone of bombDrones)drawBombZone(drone);
 for(const drone of healingDrones)drawHealZone(drone);
 if(secret&&level.hidden.revealed){const q=level.treasure;chestGlow(q);drawChest(q);}
 for(const body of fallenEnemies){
  if(body.flightStep===deathFlightSteps)drawEnemy(body);
  else{
   ctx.fillStyle='rgba(17,21,30,.45)';
   ctx.beginPath();ctx.ellipse(body.x,body.y+3,10,3,0,0,2*Math.PI);ctx.fill();
   layers.push({y:body.y,paint:()=>drawEnemy(body)});
  }
 }
 drawCoins(view);drawGroundItems();
 for(const s of sparks){
  if(s.lanceWake)drawLanceWake(s);
  if(s.lungeDust)drawLungeDust(s);
  if(s.bellPulse)drawBellPulse(s);
  if(s.coldGust)drawColdGust(s,view);
 }
 if(!cleared&&level.rushSpikes)for(const spike of level.rushSpikes){
  drawRushEcho(spike);
  layers.push({y:spike.y,paint:()=>drawRushSpike(spike)});
 }
 for(const prop of level.props)if(prop.solid&&!prop.collected){
  const base=GVMap.propBase(prop);
  layers.push({y:(base.top+base.bottom)/2,paint:()=>drawProp(prop)});
 }
 for(const a of p?.battle.allies||[])if(a.hp>0)layers.push({y:a.y,paint:()=>drawAlly(a)});
 for(const e of enemies)if(e.final||!e.transit||elapsed<e.shiftSource.collapse.start)layers.push({y:e.y,paint:()=>drawEnemy(e)});
 const showPlayer=p&&(entryTime===null||entryTime>=entryReveal);
 if(showPlayer&&entryTime!==null)drawEntryFootfall(entryJumpProgress());
 if(showPlayer)layers.push({y:p.y,paint:()=>{
  if(ending?.phase==='flight'){
   drawEndingFlight(ending.time);
  }else if(ending?.phase==='gather'){
   drawReformingGravel(ending.time);
  }else if(entryTime!==null){
   ctx.save();ctx.beginPath();
   const lip=level.entry.wallY+6;
   ctx.rect(p.x-48,0,96,lip);
   ctx.clip();
   drawGravel(entryJumpProgress());ctx.restore();
 }else if(level.finalMech?.final.action==='defeat')drawGravel();
 else drawArmedPlayer();
 }});
 if(entryTime!==null&&entryTime>=entryImpact)layers.push({y:level.entry.wallY+40,paint:drawEntryDebris});
 layers.sort((a,b)=>a.y-b.y);
 for(const layer of layers)layer.paint();
 if(ending?.phase==='gather'||ending?.phase==='revive')drawRevival(ending);
 if(level.finalArena)GVFinalBossArt.overhead(ctx,level.finalMech);
 for(const e of enemies)if(e.bloodPhase)drawBloodRain(e);
 for(const drone of bombDrones)drawBombDrone(drone);
 for(const drone of healingDrones)drawHealingDrone(drone);
 drawWorldLoss();
 for(const e of enemies)if(!e.final&&!e.transit&&e.hp>0)drawAttackWarning(e);
 if(showPlayer&&(!ending||ending.phase==='revive')&&level.finalMech?.final.action!=='defeat')drawDashMeter();
 for(const b of bullets){
  ctx.save();
  if(b.rocket){
   const fraction=b.remaining/Math.max(1,b.range),frame=Math.floor(elapsed*18)%4;
   ctx.translate(b.x+b.offsetX*fraction,b.y+b.offsetY*fraction);ctx.rotate(b.renderAngle);
   if(!hostileSprite('rocket'+frame,artilleryFx,frame*32,0,32,32,36,36,-18,-18))hostileFallback(-9,-3,15,6);
  }else{
   ctx.translate(Math.round(b.x),Math.round(b.y));
   if(b.spike||b.arrow)ctx.rotate(Math.atan2(b.vy,b.vx));
   if(b.spike){
    if(!hostileSprite('spike',spikeSprite,0,0,56,17,56,17,-55,-10))hostileFallback(-24,-3,25,6);
   }else if(b.arrow){
    if(!hostileSprite('arrow',prisonArrow,0,0,24,8,24,8,-18,-4))hostileFallback(-12,-1,15,3);
   }else if(b.bloodSword){
    ctx.rotate(Math.atan2(b.vy,b.vx));ctx.shadowColor='#ff253d';ctx.shadowBlur=6;
    ctx.fillStyle='#dc3754';ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(-7,-4);ctx.lineTo(-12,0);ctx.lineTo(-7,4);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffdfc5';ctx.fillRect(-8,-1,18,2);ctx.fillRect(-9,-6,2,12);
   }else if(b.crystalOrb||b.crimson){
    ctx.shadowColor='#ff253d';ctx.shadowBlur=6;
    ctx.fillStyle='#af1935';ctx.fillRect(-4,-3,8,6);ctx.fillRect(-3,-4,6,8);
    ctx.fillStyle='#ff4c53';ctx.fillRect(-3,-2,5,5);
    ctx.fillStyle='#ffd6bd';ctx.fillRect(-2,-2,2,2);
   }else if(b.spell){
    if(!hostileSprite('orb',spellOrb,0,0,20,20,20,20,-10,-10))hostileFallback(-3,-3,6,6);
   }else if(b.enemy)hostileFallback(-2,-2,5,5);
   else{ctx.fillStyle='#f3d29b';ctx.fillRect(-2,-2,5,5);}
  }
  ctx.restore();
 }
 drawFrostParticles();
 for(const s of sparks){
  if(s.healMote){
   if(healSprites?.naturalWidth){
    const progress=1-s.t/s.life;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.globalAlpha=Math.min(1,s.t*5);
    const x=Math.round(s.x+s.drift*Math.sin(progress*Math.PI));
    const y=Math.round(s.y-22*progress);
    ctx.drawImage(healSprites,s.tile*8,0,8,8,x-4,y-4,8,8);
    ctx.restore();
   }
   continue;
  }
  if(s.mageBeam){drawMageBeam(s);continue;}
  if(s.staffBeam){drawStaffBeam(s);continue;}
  if(s.pulseArc){drawPulseArc(s);continue;}
  if(s.bellPulse||s.coldGust)continue;
  if(s.crystalBurst){drawCrystalBurst(s);continue;}
  if(s.rocketImpact){
   const t=1-s.t/s.life;
   ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*4);
   drawArtilleryEffect(2,Math.min(3,Math.floor(t*4)),s.x,s.y-6*t,Math.round(42+27*t));
   ctx.restore();continue;
  }
  if(s.blast){drawBlastParticle(s);continue;}
  if(s.lungeDust||s.lanceWake)continue;
  if(s.hitBurst){drawHitBurst(s);continue;}
  if(s.slamImpact){
   const progress=clamp(1-s.t/.32,0,1);
   ctx.save();ctx.globalAlpha=1-progress;ctx.strokeStyle='#e3b6a2';ctx.lineWidth=3;
   ctx.beginPath();ctx.arc(s.x,s.y,5+progress*(slam.radius-5),0,Math.PI*2);ctx.stroke();
   for(let i=0;i<9;i++){
    const a=i*2.4,r=8+progress*(20+i%3*7);
    ctx.fillStyle=i%2?'#907578':'#dbbba4';
    ctx.fillRect(Math.round(s.x+Math.cos(a)*r),Math.round(s.y+Math.sin(a)*r-10*Math.sin(Math.PI*progress)),4,3);
   }
   ctx.restore();continue;
  }
  if(s.meleeImpact){
   if(meleeImpactSheet?.naturalWidth){
    const frame=Math.min(3,Math.floor((1-s.t/meleeImpactDuration)*4));
    ctx.save();
    ctx.translate(Math.round(s.x/actorPixel)*actorPixel,Math.round(s.y/actorPixel)*actorPixel);
    ctx.rotate(s.angle);
    ctx.imageSmoothingEnabled=false;
    const effectPixel=1.5*actorPixel;
    ctx.drawImage(meleeImpactSheet,frame*96,0,96,96,-68*effectPixel,-48*effectPixel,96*effectPixel,96*effectPixel);
    ctx.restore();
   }
   continue;
  }
  if(s.impactAt!==undefined){
   const age=elapsed-s.impactAt;
   if(age<0)continue;
   if(age<.12&&s.glint){
    const offset=3+age*55;
    ctx.fillStyle='#fff0b2';
    for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]])
     ctx.fillRect(Math.round((s.x+dx*offset)/UNIT)*UNIT,Math.round((s.y+dy*offset)/UNIT)*UNIT,2*UNIT,UNIT);
   }
  }
  if(s.digits){ctx.font=worldTextFont;drawDamage(s);}
  else {ctx.font=s.numeric?worldNumberFont:worldTextFont;ctx.fillStyle=s.color;ctx.fillText(s.text,s.x,s.y);}
 }
 if(ending)drawEncounterOverlay(view);
}
const roomTitleColors=[
 ['#fff8dc','#000000'],['#f3f9fc','#273852'],['#f3cfa0','#000000']
];
function drawRoomTitle(){
 const age=elapsed-roomEnteredAt;
 if(mode!=='play'||localRoom()===roomsPerFloor||age>=1.6)return;
 const floor=currentFloor();
 const label=floorNames[floor-1]+' '+floor+'-'+localRoom();
 const [ink,shadow]=roomTitleColors[floor-1];
 const scale=Math.max(1,Math.min(4,Math.floor(canvas.width/180)));
 const zoom=Math.max(1,Math.round(scale*(floor===3?1.25:1.5)));
 ctx.save();
 ctx.setTransform(zoom,0,0,zoom,Math.round(canvas.width/2),Math.round(canvas.height*.25+11*scale));
 ctx.globalAlpha=Math.min(1,(1.6-age)/.4);
 ctx.font=worldTextFont;ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle=shadow;ctx.fillText(label,1,1);
 ctx.fillStyle=ink;ctx.fillText(label,0,0);
 ctx.restore();
}
document.addEventListener('visibilitychange',()=>{last=0;captureRunEvent(document.hidden?'page_hidden':'page_visible');});
function frame(now){
 try{advanceFrame(now);}
 catch(error){captureRunEvent('run_ended',{outcome:'interrupted',reason:'frame_error'});throw error;}
}
function advanceFrame(now){
 const rawDt=last?Math.max(0,(now-last)/1000):0;
 last=now;
 const dt=Math.min(.035,rawDt);
 // A slow room load or resumed tab must still show the roll crossing the wall.
 if(mode==='story')GVStory.advance(document.hidden?0:Math.min(rawDt,.12));
 else{
  update(dt,mode==='entry'?dt:rawDt);
  if(mode!=='story'){draw();drawRoomTitle();}
 }
 requestAnimationFrame(frame);
}
function showTitleScreen(){
 modal(`<section class="title-menu" aria-labelledby="game-title">
  <div class="title-art" aria-hidden="true"></div>
  <div class="title-content">
   <h1 id="game-title"><span lang="en" aria-hidden="true">GRAVEL’S VENGEANCE</span>砾的复仇</h1>
   <nav aria-label="主菜单">
    <button class="title-start" onclick="start()">开始突围 <span aria-hidden="true">▸</span></button>
    <button class="title-archive" onclick="openBestiary()">怪物图鉴</button>
   </nav>
   ${window.GVDevMenu?.()??''}
  </div>
 </section>`);
 requestAnimationFrame(frame);
}

// Fit by map pixels; the backing store also resolves half-size actor pixels.
function fitPixelCanvas(forShop=!!level?.shop&&!ending){
 speechHudRects=null;
 const dpr=window.devicePixelRatio||1;
 // Map one font pixel to a whole number of screen pixels at fractional OS zoom.
 document.documentElement?.style?.setProperty("--shop-pixel",Math.ceil(dpr)/dpr+"px");
 const deviceW=(window.innerWidth||960)*dpr,deviceH=(window.innerHeight||600)*dpr;
 const mobileLandscape=window.matchMedia?.('(orientation: landscape) and (pointer: coarse), (orientation: landscape) and (max-width: 900px)').matches;
 // Cap both world spans on phones, including when browser chrome reduces the height.
 const tilePixels=GVMap.size*worldScale;
 const overview=forShop&&level.hall&&!mobileLandscape;
 const ideal=forShop?Math.min(deviceW/((overview?855:600)*worldScale),deviceH/((overview?520:365)*worldScale)):mobileLandscape
  ? Math.max(deviceW/(14*tilePixels),deviceH/(8*tilePixels))
  : Math.min(deviceW/(720*worldScale),deviceH/(450*worldScale));
 const scale=Math.max(.5,(mobileLandscape&&!forShop?Math.ceil(ideal*2):Math.round(ideal*2))/2);
 const width=Math.min(GVMap.cols*GVMap.size*worldScale,Math.max(2,2*Math.floor(deviceW/(2*scale))));
 const height=Math.min(GVMap.rows*GVMap.size*worldScale,Math.max(2,2*Math.floor(deviceH/(2*scale))));
 const x=Math.round((deviceW-width*scale)/2)/dpr;
 const y=Math.round((deviceH-height*scale)/2)/dpr;
 marketDisplayScale=forShop?scale:1;
 canvas.width=Math.round(width*marketDisplayScale);
 canvas.height=Math.round(height*marketDisplayScale);
 canvas.style.position='absolute';
 if(forShop){
  // Render market artwork and lettering directly onto the final device-pixel grid.
  ctx.imageSmoothingEnabled=false;
  canvas.style.width=`${canvas.width/dpr}px`;canvas.style.height=`${canvas.height/dpr}px`;
  canvas.style.left=`${x}px`;canvas.style.top=`${y}px`;
  canvas.style.transform='none';
  return;
 }
 canvas.style.width=`${canvas.width}px`;canvas.style.height=`${canvas.height}px`;
 canvas.style.left='0';canvas.style.top='0';canvas.style.transformOrigin='0 0';
 canvas.style.transform=`translate(${x}px,${y}px) scale(${scale/dpr})`;
}
fitPixelCanvas();
