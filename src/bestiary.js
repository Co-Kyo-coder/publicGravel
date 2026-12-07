const archiveFinalKind=GVFinalBoss.create(0,0).kind;
const archiveKinds=[...prisonRoster,'杰斯顿',...labRoster.map(e=>e.kind),bladeName,'幽灵','轰炸无人机','医疗无人机',tentacleWarrior.kind,tentacleMass.kind,tentacleMage.kind,hatredBearer.kind,supplyCart.kind,slammer.kind,ducareBase.kind,archiveFinalKind];
const archiveFinalActions=[
 {start:'chargeAim',name:'蛮横冲撞',tip:'车头锁定后横移，等履带刹停再贴近。'},
 {start:'impactAim',name:'废铁齐射',tip:'离开地面标记的落点。过载时，目标两侧也会落弹。'},
 {start:'barrageAim',name:'交错铆钉弹幕',tip:'拉开距离，穿过每圈铆钉留下的扇形缺口。下一波的缺口会偏移，跟着开口移动。'},
 {start:'spinApproach',name:'铆锤大风车',tip:'机甲开到场心，常态伸出两根锤臂，过载伸出四根。与车身留出距离，踩着相邻两臂间的青绿箭头绕行。越靠近锤头，跟转要走的路越长。'},
 {start:'flankOut',name:'场外宽幅冲撞',tip:'机甲会从两侧来回冲撞。它在场外仍会追着你调位，等车道锁定，再向上或向下让开。最后一趟刹停后才会打开装甲散热。'},
 {start:'chargeAim',leg:1,name:'折返连撞',tip:'第一次刹车时继续移动。机甲会重新锁定第二条行车线，躲过折返后再追击。'}
];
let finalBossDiscovered=false;
const finalArchiveKey='gv.archive.final.encountered';
function discoverFinalBoss(){
 finalBossDiscovered=true;
 try{window.sessionStorage.setItem(finalArchiveKey,'1');}catch{}
}
function knowsFinalBoss(){
 if(finalBossDiscovered||level?.finalArena)return true;
 try{return window.sessionStorage.getItem(finalArchiveKey)==='1';}catch{return false;}
}
const archiveNotes=[
 '第三次攻击后解放，移动和攻击加快。',
 '出拳快于普通囚犯，解放后进一步加速。',
 '从远处射箭，解放后一次向两侧射出两箭。',
 '生命较高，解放后防御提升 50%。',
 '发射扇形法球。解放后每轮从 3 枚增加到 7 枚。',
 '第一阶段环射 16 枚法球。生命耗尽后转入双刀阶段，使用五连冲刺和地刺。',
 '锁定目标后快速扑咬，可在扑击前移开。',
 '远程射击，每场可召唤一次轰炸无人机。',
 '生命降至一半时在自身位置召唤医疗无人机，近战时原地挥击。',
 '发射一枚三倍攻击力的火箭，随后切换镰刀并加快移动。',
 '快速近战。可各召唤一次轰炸无人机和医疗无人机。',
 '每损失四分之一生命便释放国度。在国度中可瞬移至玩家脚下；三枚黑刺在飞行中向两侧释放法球。',
 '乌萨斯核心产生的敌方幽灵。受到攻击时引爆，对附近敌人造成伤害，可触发连锁爆炸。',
 '弩手或双刀兵召唤。飞抵指定地点后周期轰炸，无法被攻击或阻挡。',
 '盾兵或双刀兵召唤。停留在召唤位置，周期治疗范围内受伤的敌人，无法被攻击或阻挡。',
 '近战。阵亡时在原地召唤一只触手团。',
 '由触手战士或触手法师死亡后召唤，以红色触手近身攻击。',
 '激光碰到其他怪物或墙壁最多反弹两次，命中玩家或其召唤物即停止，造成伤害并附加凋亡。重复命中刷新持续时间。阵亡时召唤一只触手团。',
 '近战。每只存活的触手团都会强化集恨者，清除触手团会使加成回落。下列数值为场上无触手团时的基础值。',
 '在场时强化全场触手团，含新召唤的触手团。其近战命中后附加凋亡，重复命中刷新持续时间。多车加成不叠加。',
 '抬棍后砸向预警圈，命中会降低攻击与移动速度。落点向四周散出慢速法术球。',
 '君主之红。旋转弹幕造成凋亡，附近敌人持续回血。血雾消散时生成触手团。转阶段无敌并释放血雨，随后持续低频落雨。二阶段投出血剑，命中玩家后生雾，每轮只瞬移一次。'
];
let archiveDialog;
function archiveOptions(items){
 return items.map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
}
function archiveForms(kind){
 if(prisonRoster.includes(kind))return ['束缚','解放'];
 if(kind===archiveFinalKind)return ['常态','过载'];
 if(kind===ducareBase.kind)return ['一阶段','二阶段'];
 if(kind==='杰斯顿')return ['持杯','双刀'];
 if(kind==='特种炮兵')return ['发射器','镰刀'];
 return [];
}
function archiveStages(index){
 if(archiveKinds[index]===archiveFinalKind)return [];
 if(archiveKinds[index]===ducareBase.kind)return [18];
 if(archiveKinds[index]===slammer.kind)return [17];
 if(archiveKinds[index]===supplyCart.kind)return [16,17];
 if(archiveKinds[index]===hatredBearer.kind)return [15,16,17];
 if(index===5)return [6];
 if(index===11)return [12];
 if(archiveKinds[index]===tentacleMage.kind)return [14,15,16,17];
 if(archiveKinds[index]===tentacleMass.kind)return [13,14,15,16,17,18];
 if(index>=15)return [13,14,15,16,17];
 if(index>=12)return [];
 const first=index+1;
 const last=index<5?([0,2,4].includes(index)?6:5):12;
 return Array.from({length:last-first+1},(_,n)=>first+n);
}
function archiveStats(index,stage,form,action=0){
 const kind=archiveKinds[index];
 if(kind===archiveFinalKind){
  const mech=GVFinalBoss.create(0,0);
  const clip=archiveMechDemo(form,action);
  const start=clip.frames[0].final;
  const windup=start.action==='flankOut'?'flankAim':start.action==='spinApproach'?'spinAim':start.action;
  const aim=clip.frames.find(pose=>pose.final.action===windup).final;
  const end=clip.recovery.final;
  const cycle=end.clock-end.time+end.duration-(start.clock-start.time);
  const stats=[['生命上限',mech.max],['过载生命',mech.max/2],['基础攻击',mech.attack],['装甲防御',mech.def],
   ['停车防御',clip.recovery.def],['收招停车',end.duration+' 秒'],['本次出招间隔',Number(cycle.toFixed(2))+' 秒'],
   ['出招预警',aim.duration+' 秒']];
  const returnAim=clip.frames.find(pose=>pose.final.action==='chargeAim'&&pose.final.chainLeg===2);
  if(returnAim)stats.push(['折返预警',returnAim.final.duration+' 秒']);
  if(start.barrage)stats.push(['连射波数',start.barrage.waves],['波间隔',start.barrage.interval+' 秒']);
  if(aim.rotor)stats.push(['锤臂数量',aim.rotor.armOffsets.length],['旋转圈数',aim.rotor.turns],['每圈用时',aim.rotor.period+' 秒'],
   ['锤臂长度',aim.rotor.length],['轴心半径',aim.rotor.coreRadius]);
  if(start.action==='flankOut'){
   const arrivals=new Map();
   for(const {final} of clip.frames)if(final.action==='flankAim')arrivals.set(final.flankPass,final.lane.x2>final.lane.x1?'左':'右');
   stats.push(['连续冲撞',aim.flankTotal+' 趟'],['演示来向',Array.from(arrivals.values()).join(' → ')],['冲撞带宽',aim.lane.r*2]);
  }
  stats.push(['碰撞半径',mech.r]);
  return stats;
 }
 if(kind==='幽灵')return [['生命',1],['防御',0],['移速','105 / 秒'],['阻挡权重',1],['爆炸伤害',18],['爆炸半径',72]];
 if(index===13||index===14){
  const heal=index===14;
  return [['持续时间',droneLifetime+' 秒'],['作用半径',heal?healRadius:bombRadius],['生效间隔',(heal?1:bombInterval)+' 秒'],
   [heal?'单次治疗':'单次伤害',heal?healFraction*100+'% 最大生命':'召唤者攻击 × 0.7']];
 }
 let e;
 if(kind===ducareBase.kind)e={...ducareBase,bloodPhase:form+1,max:form?ducareSecondHealth:ducareBase.max};
 else if(index===5)e={...jesseltonFirst,...(form?jesseltonSecond:{})};
 else{
  e=buildEncounterEnemy({x:0,y:0},kind,[...labRoster,...townSoldiers,tentacleMass].find(item=>item.kind===kind),index===11,index<5,stage);
  if(index===11)Object.assign(e,hunterBase);
  if(index<5&&form)liberatePrisoner(e);
  if(kind==='特种炮兵'&&form){e.ranged=false;e.speed*=2.2;e.attackPeriod=.32;}
 }
 const number=n=>Number(n.toFixed(2));
 const stats=[['生命上限',number(e.max)],['攻击',number(e.attack)],['防御',number(e.def)],
  ['移动速度',number(e.speed)+' / 秒'],['攻击间隔',number(enemyAttackPeriod(e))+' 秒'],
  ['攻击距离',e.ranged?e.attackRange:'接触'],['阻挡权重',e.blockWeight],['碰撞半径',e.r]];
 if(kind===ducareBase.kind)stats.push(['每轮环射',form?'4 波 × 16 枚':'3 波 × 10 枚'],['血雾',form?'5 处':'3 处'],['每雾点召唤','3 只触手团'],['范围回复','半径 140，每秒 2.5% 最大生命']);
 if(kind===bladeName)stats.push(['黑刺冷却',fearInterval+' 秒'],['黑刺前摇',fearWindup+' 秒'],['国度半径',kingdomRadius]);
 if(['盾兵','双刀兵','弩手'].includes(kind))stats.push(['召唤耗时',summonDuration+' 秒']);
 if(kind==='特种炮兵'&&!form)stats.push(['火箭伤害',number(e.attack*3)],['爆炸半径',24]);
 if(kind===tentacleMage.kind)stats.push(['最大反弹次数',2],['凋亡',mageDecayTicks+' 秒，每秒 '+mageDecayDamage+' 点'] );
 if(kind===slammer.kind)stats.push(['砸地半径',slam.radius],['前摇',slam.windup+' 秒'],['移速与攻速降低',slam.slow*100+'% / '+slam.duration+' 秒'],['法术球','5–7 枚，每枚 '+number(e.attack*.45)+' 伤害']);
 if(kind===supplyCart.kind)stats.push(['触手团攻击','+'+supplyBonus.attack*100+'%'],['触手团移速','+'+supplyBonus.move*100+'%'],['凋亡',mageDecayTicks+' 秒，每秒 '+mageDecayDamage+' 点']);
 if(kind===hatredBearer.kind)stats.push(['每只触手团','攻击 +'+hatredBonus.attack*100+'%，移速 +'+hatredBonus.move*100+'%，攻速 +'+hatredBonus.rate*100+'%']);
 return stats;
}
function archiveArt(index,form){
 const kind=archiveKinds[index],basic=['待机','移动','攻击'];
 if(kind===archiveFinalKind)return {actions:archiveFinalActions.filter(move=>form||!move.leg).map(a=>a.name)};
 if(index<5){
  const strong=index===3;
  return {sheet:strong?strongPrisonerAtlas:prisonerAtlas,cell:strong?85:64,x:strong?0:prisonerAtlasOffsets.get(kind),row:form?8:0,actions:[...basic,'死亡']};
 }
 if(index===5)return {sheet:jesseltonSheet,cell:107,row:form?4:0,actions:[...basic,form?'连冲':'转阶段']};
 if(kind===ducareBase.kind)return {sheet:ducareSheets[form],cell:128,actions:form?[...basic,'血雾','血雨','血剑','转阶段','死亡']:[...basic,'血雾']};
 if(index===11)return {sheet:bladeSheet,cell:107,actions:[...basic,'国度','黑刺','死亡']};
 if(index>=15)return {sheet:townEnemySheets[kind],cell:64,actions:[...basic,'死亡']};
 const sheet={军犬:houndSprite,弩手:crossbowSprite,盾兵:shieldSprite,双刀兵:twinBladeSprite,特种炮兵:artillerySprites[form?'sickle':'launcher']}[kind];
 if(index<12)return {sheet,cell:64,actions:['盾兵','双刀兵','弩手'].includes(kind)?[...basic,'召唤','死亡']:[...basic,'死亡']};
 return {sheet:index===13?droneSprite:medicalDroneSprite,actions:[index===12?'漂移':'悬停']};
}
function openBestiary(){
 if(!archiveDialog){
  archiveDialog=document.createElement('dialog');
  archiveDialog.className='monster-archive';archiveDialog.setAttribute('aria-labelledby','archive-title');
  archiveDialog.innerHTML=`<header><h2 id="archive-title">怪物图鉴</h2><button type="button" id="archive-close">返回</button></header>
   <div class="archive-selectors"><label>怪物<select id="archive-kind"></select></label><label>关卡<select id="archive-stage"></select></label><label>形态<select id="archive-form"></select></label></div>
   <div class="archive-body"><div><canvas id="archive-sprite" width="256" height="170" aria-label="怪物动作预览"></canvas><div class="archive-actions"><select aria-label="预览动作" id="archive-action"></select><button id="archive-play">暂停动画</button></div></div>
   <article><h3 id="archive-name"></h3><p id="archive-note"></p><dl id="archive-stats"></dl></article></div>`;
  document.body.append(archiveDialog);
  $('archive-kind').innerHTML=[['监狱',0,6],['冰原',6,12],['伦蒂尼姆',15,archiveKinds.length-1],['战场召唤物',12,15]].map(([title,start,end])=>
   `<optgroup label="${title}">${archiveOptions(archiveKinds.slice(start,end).map((k,i)=>[start+i,k]))}</optgroup>`).join('');
  $('archive-close').onclick=()=>archiveDialog.close();
  archiveDialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();archiveDialog.close();}});
  $('archive-kind').onchange=archiveSelectKind;
  $('archive-stage').onchange=archiveDetails;
  $('archive-form').onchange=archiveSelectForm;
  $('archive-action').onchange=()=>{archiveTime=0;archiveDetails();};
  $('archive-play').onclick=()=>{archivePlaying=!archivePlaying;$('archive-play').textContent=archivePlaying?'暂停动画':'播放动画';};
  archiveDialog.addEventListener('close',()=>cancelAnimationFrame(archiveFrame));
  archiveSelectKind();
 }
 const kinds=$('archive-kind');
 if(knowsFinalBoss()&&!kinds.querySelector('[data-final-encounter]')){
  const group=document.createElement('optgroup');
  group.dataset.finalEncounter='';group.label='终章';
  group.innerHTML=archiveOptions([[archiveKinds.length-1,archiveFinalKind]]);
  kinds.append(group);
 }
 archiveDialog.showModal();archiveLast=0;archiveFrame=requestAnimationFrame(archivePaint);
}
let archiveTime=0,archiveLast=0,archiveFrame=0,archivePlaying=true;
const archiveMechClips=new Map();
function archiveMechDemo(form,action){
 const key=form+','+action;
 if(archiveMechClips.has(key))return archiveMechClips.get(key);
 const map=GVMap.finalArena(),boss=GVFinalBoss.create(map.bossSpawn.x,map.bossSpawn.y);
 if(form)boss.hp=boss.max/2;
 const move=archiveFinalActions[action],frames=[];
 const flank=move.start==='flankOut',spin=move.start==='spinApproach',orbitRadius=115;
 const player={...map.center,hp:1,r:12},world={player,friends:[],bounds:map.bounds,
  fits:(x,y,r)=>GVMap.fits(map,x,y,r),move:(dx,dy)=>GVMap.move(map,boss,dx,dy,boss.r)};
 if(spin)player.x+=orbitRadius;
 const rowOffset=(map.bounds.bottom-map.bounds.top)*.21;
 let targetRow=map.center.y+rowOffset,targetFacing=1;
 let recovery=null,returnCharged=false,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 function include(x,y,r){
  left=Math.min(left,x-r);right=Math.max(right,x+r);
  top=Math.min(top,y-r);bottom=Math.max(bottom,y+r);
 }
 function includeShots(shots){
  for(const shot of shots)include(shot.x,shot.y,shot.r+2);
 }
 // Play an isolated copy of the real encounter until the selected move and its recovery finish.
 for(let tick=0;tick<1800;tick++){
  const beforeX=player.x,beforeY=player.y;
  if(flank){
   // The target starts crossing only once the incoming lane has actually locked.
   const f=boss.final;
   if(f.action==='flankAim')targetRow=map.center.y+(f.lane.y1<map.center.y?rowOffset:-rowOffset);
   player.y+=Math.max(-190/30,Math.min(190/30,targetRow-player.y));
  }else if(spin){
   const f=boss.final;
   if(f.action==='spin'){
    const rotor=f.rotor,step=Math.min(1/30,f.duration-f.time);
    const angle=rotor.angle-rotor.halfSector+rotor.dir*2*Math.PI*step/rotor.period;
    const dx=boss.x+orbitRadius*Math.cos(angle)-player.x,dy=boss.y+orbitRadius*Math.sin(angle)-player.y;
    const stride=Math.min(1,(190/30)/(Math.hypot(dx,dy)||1));
    GVMap.move(map,player,dx*stride,dy*stride,player.r);
   }
  }else player.y=map.center.y+(boss.x<map.center.x?-23:37);
  GVFinalBoss.update(boss,1/30,world);
  const f=boss.final;
  if(!frames.length){
   if(f.action!==move.start||f.chainLeg!==(move.leg||0))continue;
   f.shots=[]; // Do not show stray rounds from the preceding move in an isolated preview.
  }
  if(recovery&&f.action!=='recover')break;
  // Projectiles and the swinging arm keep moving on the live simulator between recorded frames.
  const pose=structuredClone(boss);
  if(flank||spin){
   if(Math.abs(player.x-beforeX)>.01)targetFacing=player.x<beforeX?-1:1;
   pose.archiveTarget={x:player.x,y:player.y,walking:Math.hypot(player.x-beforeX,player.y-beforeY)>.01,facing:targetFacing};
  }
  frames.push(pose);
  if(f.chainLeg===2&&f.action==='charge')returnCharged=true;
  if(f.action==='recover'&&(!move.leg||returnCharged))recovery=pose;
  include(boss.x,boss.y-38,59);
  for(const m of f.marks){
   include(m.x,m.y,m.r+5);
   if(f.action==='impactAim')include(m.x,m.y-m.r*2,0);
  }
  for(const lane of [f.lane,f.departure])if(lane){
   const pad=(lane.r||0)+5;
   include(lane.x1,lane.y1,pad);include(lane.x2,lane.y2,pad);
  }
  includeShots(f.shots);
 }
 // The next attack can begin while the outermost rounds are still in flight.
 // Finish those trajectories with the same simulation and keep the recorded recovery time.
 if(move.start==='barrageAim'&&recovery.final.shots.length){
  const parked=structuredClone(recovery);
  const ticks=Math.ceil(30*Math.max(...parked.final.shots.map(shot=>shot.life)));
  Object.assign(parked.final,{action:'ready',time:0,duration:(ticks+1)/30,barrage:null});
  for(let tick=0;tick<ticks&&parked.final.shots.length;tick++){
   GVFinalBoss.update(parked,1/30,world);
   includeShots(parked.final.shots);
   frames.push({...parked,final:{...parked.final,shots:structuredClone(parked.final.shots)},salvoTail:true});
  }
 }
 const {bounds}=map;
 const showBounds=flank||spin||move.start==='barrageAim';
 if(showBounds){
  include(bounds.left,bounds.top,0);include(bounds.right,bounds.bottom,0);
 }
 const clip={frames,recovery,bounds,showBounds,spin,x:(left+right)/2,y:(top+bottom)/2,scale:Math.min(238/(right-left),(flank||spin?137:155)/(bottom-top))};
 archiveMechClips.set(key,clip);
 return clip;
}
function archiveSelectKind(){
 const index=Number($('archive-kind').value),stages=archiveStages(index),forms=archiveForms(archiveKinds[index]);
 const stage=$('archive-stage'),form=$('archive-form');
 stage.parentElement.hidden=!stages.length;
 stage.innerHTML=archiveOptions(stages.map(n=>[n,(Math.ceil(n/6)+'-')+((n-1)%6+1)]));
 if(stages.includes(room))stage.value=room;
 form.parentElement.hidden=!forms.length;form.innerHTML=archiveOptions(forms.map((s,i)=>[i,s]));
 archiveSelectForm();
}
function archiveSelectForm(){
 const art=archiveArt(+$('archive-kind').value,+$('archive-form').value);
 $('archive-action').innerHTML=archiveOptions(art.actions.map((s,i)=>[i,s]));archiveTime=0;
 archiveDetails();
}
function archiveDetails(){
 const i=+$('archive-kind').value;
 $('archive-name').textContent=archiveKinds[i]+(i===11?' · 皇帝的利刃':'');
 if(archiveKinds[i]===archiveFinalKind){
  $('archive-note').textContent=archiveFinalActions[+$('archive-action').value].tip;
 }else $('archive-note').textContent=archiveNotes[i];
 $('archive-stats').innerHTML=archiveStats(i,+$('archive-stage').value,+$('archive-form').value,+$('archive-action').value)
  .map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
}
function archivePaint(now){
 if(!archiveDialog.open)return;
 if(archiveLast&&archivePlaying)archiveTime+=Math.min(100,now-archiveLast)/1000;
 archiveLast=now;
 const index=+$('archive-kind').value,form=+$('archive-form').value,action=+$('archive-action').value;
 const view=$('archive-sprite'),ink=view.getContext('2d'),art=archiveArt(index,form);
 ink.clearRect(0,0,view.width,view.height);ink.imageSmoothingEnabled=false;
 if(archiveKinds[index]!==archiveFinalKind){ink.fillStyle='#263f3c';ink.fillRect(26,145,204,1);}
 let frame=Math.floor(archiveTime*6)%4,row=(art.row||0)+action,sheet=art.sheet;
 ink.save();
 if(archiveKinds[index]===archiveFinalKind){
  const clip=archiveMechDemo(form,action),frameIndex=Math.floor(archiveTime*30)%clip.frames.length,boss=clip.frames[frameIndex];
  ink.translate(128,boss.archiveTarget?94:85);ink.scale(clip.scale,clip.scale);ink.translate(-clip.x,-clip.y);
  if(clip.showBounds){
   const {left,top,right,bottom}=clip.bounds;
   ink.fillStyle='#233438';ink.fillRect(left,top,right-left,bottom-top);
   ink.strokeStyle='#63766f';ink.lineWidth=1/clip.scale;ink.strokeRect(left,top,right-left,bottom-top);
  }
  ink.save();
  if(clip.spin){
   const {left,top,right,bottom}=clip.bounds;
   ink.beginPath();ink.rect(left,top,right-left,bottom-top);ink.clip();
  }
  GVFinalBossArt.hazards(ink,boss,endingRig);
  if(boss.final.action==='spin'){
   ink.fillStyle='#a4ead3';
   for(let ago=30;ago>=6;ago-=6){
    const prior=clip.frames[frameIndex-ago];
    if(prior?.final.action!=='spin')continue;
    ink.globalAlpha=(36-ago)/38;
    ink.fillRect(Math.round(prior.archiveTarget.x)-3,Math.round(prior.archiveTarget.y)-2,6,4);
   }
   ink.globalAlpha=1;
  }
  if(boss.archiveTarget){
   const target=boss.archiveTarget,frame=Math.floor(boss.final.clock*(target.walking?12:4))%4;
   const sprite=gravelFrames[(target.walking?'walk-':'idle-')+frame],size=gravelFrame*actorPixel;
   if(sprite){
    ink.save();ink.translate(target.x,target.y);ink.scale(target.facing,1);
    ink.drawImage(sprite,-size/2,-24*UNIT,size,size);ink.restore();
   }
  }
  GVFinalBossArt.actor(ink,boss,endingRig,boss.final.clock);
  GVFinalBossArt.overhead(ink,boss);
  ink.restore();
  if(boss.archiveTarget){
   ink.setTransform(1,0,0,1,0,0);ink.font='12px "Fusion Pixel", sans-serif';
   ink.fillStyle='#efd7a3';ink.fillText(finalMoveLabel(boss.final),6,15);
  }
  if(boss.salvoTail){
   ink.setTransform(1,0,0,1,0,0);ink.font='12px "Fusion Pixel", sans-serif';
   ink.fillStyle='#efd7a3';ink.fillText('余弹在途 · 机甲已可再攻',6,view.height-5);
  }
 }else if(index===12){
  const y=86+Math.round(Math.sin(archiveTime*3)*4);ink.fillStyle='#c3e5fa';ink.fillRect(115,y,27,24);
  ink.font='24px "Fusion Pixel", sans-serif';ink.fillText('魂',113,y-3);
 }else if((index===13||index===14)&&sheet?.naturalWidth){
  ink.drawImage(sheet,128-sheet.naturalWidth*2,62+Math.round(Math.sin(archiveTime*4)*4),sheet.naturalWidth*4,sheet.naturalHeight*4);
 }else if(sheet?.naturalWidth){
  if(archiveKinds[index]===ducareBase.kind&&art.actions[action]==='转阶段'&&bloodTransformArt?.naturalWidth){
   const pose=bloodTransformPose(archiveTime%bloodTransitionDuration);
   sheet=bloodTransformArt;row=pose.row;frame=pose.col;
  }
  if(index===5&&!form&&action===3){
   const pose=jesseltonBodyFrames.findLast(f=>f.at<=archiveTime%5);
   sheet=pose.pose===undefined?sheet:transformBody;row=pose.pose===undefined?pose.row:0;frame=pose.pose??pose.col;
  }
  if(art.actions[action]==='死亡'){
   if(index>=6)ink.filter='grayscale(1)';
   if(index<5&&frame===3)row=12;
  }
  const size=art.cell* (art.cell===64?2:1);
  if(sheet?.naturalWidth)ink.drawImage(sheet,(art.x||0)+frame*art.cell,row*art.cell,art.cell,art.cell,
   (256-size)/2,148-size,size,size);
 }
 ink.restore();archiveFrame=requestAnimationFrame(archivePaint);
}
