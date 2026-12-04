(function(root){
const factions=root.GVFactions||(typeof require==='function'&&require('./factions.js'));
const names=['聚合','坚守','迅捷','突袭','精准','灵巧','助力','远见','奇迹','奥数'];
const items=[['坚守盾牌',1,{坚守:2}],['盟约硬币',1,{远见:2}],['虹彩活血饮料',1,{聚合:2}],['雪祀之衣',1,{坚守:1,突袭:1}],['紧急调度券',2,{助力:4}],['萨尔贡浓茶',2,{迅捷:4}],['灵巧涡轮手套',2,{灵巧:4}],['见钱眼开玩偶',2,{远见:2},'coin'],['叙拉古正装',3,{灵巧:2,突袭:2,迅捷:2,精准:2}],['精准狙击镜',3,{精准:8}],['迅捷作战粮',3,{迅捷:8}],['歌利亚盔甲',3,{坚守:6},'armor'],['奥数法阵',3,{奥数:8}],['多功能补剂',3,{助力:8}],['护盾无人机',4,{坚守:16}],['可靠怀表',4,{迅捷:24,灵巧:-4}],['一次性促销券',4,{},'coupon'],['天马之盔',5,{坚守:24},'pegasusHelm'],['人事部记录',5,{助力:24}],['双模机械臂',5,{},'arm'],['信标',5,{},'beacon'],['拟态物质',5,{},'mimic'],['博士投影',5,{},'projection'],['佣兵名片',5,{},'card'],['瓶装烈性反应',5,{},'reaction'],['不退者立场',5,{坚守:18},'field'],['驱逐者瓦斯',5,{},'gas'],['投机骰子',5,{},'dice'],['原石溶剂',1,{精准:4,聚合:-2}],['随身身份牌',1,{},'highest'],['变形同构体',6,{},'equal'],['人事部文档',6,{},'activate']].map(([name,tier,buffs,special])=>({name,tier,buffs,special}));
function player(){return {weapon:'双刀',hasBell:false,bellTalks:0,hasLance:false,lanceTalks:0,ranged:true,attackRange:76,blockWeight:Number.MAX_SAFE_INTEGER,r:12,cores:{},coreStacks:{},battle:factions.freshRoom(),hp:100,coins:12,buffs:Object.fromEntries(names.map(n=>[n,0])),inventory:[],itemEffects:[],mult:1};}
const {buffPower}=factions;
function dashBonusPercent(p){return 6*buffPower(Math.max(0,p.buffs.突袭));}
function dashBoostDuration(p){return 2+Math.floor(Math.max(0,p.buffs.突袭)/10);}
function stats(p){const b=factions.effective(p);
 const swiftProgress=Math.min(200,Math.max(0,b.迅捷))/200;
 const moveMultiplier=2.5-1.5*(1-swiftProgress)**2;
 const lance=p.weapon==='天马之枪';
 const attackBonus=buffPower(b.精准)*2+(factions.rank(p,'阿戈尔')===2?buffPower(b.坚守):0);
 const boost=p.battle?.dashBoostRemaining>0?1+dashBonusPercent(p)/100:1;
 const power=base=>Math.max(1,base+attackBonus)*p.mult*boost;
 const attack=power(lance?20:16),dashAttack=lance?power(30):0;
 const baseInterval=lance?1.4:p.weapon==='圣铃'?1/1.5:.32;
 return {moveMultiplier,dashAttack,max:Math.max(20,100+buffPower(b.坚守)*10),attack,rate:Math.max(.09,baseInterval/(Math.max(.2,1+buffPower(b.灵巧)*.08)*factions.haste(p))),regen:buffPower(b.聚合)*.35,cooldown:Math.max(.45,2.5/(Math.max(.2,1+buffPower(b.迅捷)*.08))),dash:125,charges:1+Math.floor(buffPower(Math.max(0,b.突袭))/10)};}
function add(p,n,v){const old=p.buffs[n];p.buffs[n]=(['助力','奥数'].includes(n)?Math.max(0,old+v):old+v);if(n==='助力'){const gained=Math.max(0,Math.floor(p.buffs[n]/3)-Math.floor(old/3));if(gained)names.filter(k=>k!=='助力'&&p.buffs[k]!==0).forEach(k=>p.buffs[k]+=gained);}}
function coinMultiplier(p){return Math.max(0,1+buffPower(p.buffs.远见)*.1);}
function rewardAmount(p,n){return Math.floor(n*coinMultiplier(p)/2);}
function reward(p,n){const amount=rewardAmount(p,n);p.coins+=amount;return amount;}
const illustratedItems=['维式重锤','坚守盾牌','盟约硬币','随身身份牌','原石溶剂','虹彩活血饮料','雪祀之衣','不屈弹射器','紧急调度券','战栗维式重锤','萨尔贡浓茶','精打细算玩偶','简易通讯器','见钱眼开玩偶','卫戍推荐信','聚合急救箱','灵巧涡轮手套','叙拉古正装','精准狙击镜','炎国短刀','迅捷作战粮','歌利亚盔甲','阿戈尔重刃','奥数法阵','坚固维式重锤','加速维式重锤','突袭手雷','驼兽储蓄罐','乌萨斯呼吸机','多功能补剂','骨刺刀','定期存折','不退者之盾','寻呼模块','蜂鸣器','伪装服','卡西米尔旗帜','灼燃维式重锤','护盾无人机','M3茧甲','莱塔尼亚小鼓','谢拉格不融冰','可靠怀表','一次性促销券','驱逐者警棍','动能单手弩','汲取者镰刀','双模机械臂','信标','拟态物质','博士投影','天马之盔','电流维式重锤','佣兵名片','人事部记录','瓶装烈性反应','不退者立场','驱逐者瓦斯','投机骰子','天马之枪','变形同构体','动能加速器','汲取者之心'];
function effectValues(p){
 const s=stats(p);
 return {
  '攻击力':s.attack,'每秒生命恢复':s.regen,'生命上限':s.max,'当前生命':p.hp,
  '基础攻击间隔（秒）':s.rate,'冲刺充能（秒）':s.cooldown,'冲刺距离':s.dash,
  '可储存冲刺次数':s.charges,'冲刺后攻击加成（%）':dashBonusPercent(p),'冲刺后加攻时长（秒）':dashBoostDuration(p),
  '金币收益倍率':coinMultiplier(p),'稀有度权重倍率':rarityFactor(p),
  '命中削弱敌方攻防（%）':factions.weakenPercent(p),'金币':p.coins,'助力层数':p.buffs.助力
 };
}
function preview(p,item){
 const copy={...p,buffs:{...p.buffs},inventory:[...p.inventory],itemEffects:[]};
 return apply(copy,item);
}
function apply(p,item,rng=Math.random){const before=effectValues(p),max=before.生命上限;Object.entries(item.buffs).forEach(([n,v])=>add(p,n,v));const active=names.filter(n=>p.buffs[n]>0);switch(item.special){case 'arm':add(p,'精准',Math.floor(Math.max(0,p.buffs.精准)/2));break;
 case 'beacon':{
  const candidates=active.filter(n=>n!=='助力');
  if(candidates.length)add(p,candidates.reduce((a,b)=>p.buffs[a]>=p.buffs[b]?a:b),p.buffs.助力);
  break;
 }
 case 'mimic':add(p,'助力',Math.floor(p.buffs.助力/2));break;
 case 'projection':{
  const support=p.buffs.助力;
  add(p,'助力',-support);
  add(p,'助力',support);
  break;
 }
 case 'card':
  for(const n of names.filter(n=>n!=='助力'))add(p,n,active.length);
  add(p,'助力',active.length);break;
 case 'field':if(p.inventory.includes('不退者之盾'))add(p,'坚守',p.buffs.坚守);break;
 case 'dice':{
  const total=active.reduce((sum,n)=>sum+p.buffs[n],0);
  for(const n of names)p.buffs[n]=0;
  add(p,names[Math.floor(rng()*names.length)],total);break;
 }
 case 'coin':reward(p,4);break;case 'armor':if(p.buffs.坚守<10)add(p,'坚守',6);break;case 'coupon':reward(p,Math.floor(buffPower(p.buffs.远见)/2));break;case 'highest':if(active.length)add(p,active.reduce((a,b)=>p.buffs[a]>=p.buffs[b]?a:b),2);break;case 'equal':if(active.length){const low=active.reduce((a,b)=>p.buffs[a]<=p.buffs[b]?a:b);add(p,low,Math.max(...active.map(n=>p.buffs[n]))-p.buffs[low]);}break;case 'activate':{
  const layers=active.length ? Math.floor(active.reduce((sum,n)=>sum+p.buffs[n],0)/active.length) : 1;
  const missing=names.filter(n=>p.buffs[n]===0);
  for(const n of missing){
   if(n!=='助力')add(p,n,layers);
  }
  if(missing.includes('助力'))add(p,'助力',layers);
  break;
 }}
p.hp=Math.min(stats(p).max,p.hp+Math.max(0,stats(p).max-max));p.inventory.push(item.name);
 const after=effectValues(p);
 const changes=Object.keys(after).filter(key=>before[key]!==after[key]).map(label=>({label,before:before[label],after:after[label]}));
 (p.itemEffects??=Array(p.inventory.length-1)).push(changes);
 return changes;
}
function damage(a,d){return Math.max(a*.05,a-d);}
function rarityFactor(p){return 1+buffPower(Math.max(0,p.buffs.奇迹))*.1;}
function shop(p,rng=Math.random,floor=1,refreshes=0){
 const floorFactor=1+.2*(floor-1);
 const refreshFactor=1+.15*refreshes;
 const tierFactor=rarityFactor(p)*floorFactor*refreshFactor;
 const pool=items.map(item=>{
  const weight=tierFactor**(item.tier-1)/item.tier**2;
  return {item,key:Math.pow(rng(),1/weight)};
 });
 return pool.sort((a,b)=>b.key-a.key).slice(0,3).map(entry=>entry.item);
}
function damageEquipment(p,e){
 if(!p.inventory.includes('瓶装烈性反应')||!e.status)return;
 if(['cold','freeze','stun','panic','slow','dot','weaken'].some(key=>e.status[key]>0))add(p,'精准',1);
}
const api={dashBonusPercent,dashBoostDuration,damageEquipment,factions,names,items,illustratedItems,preview,player,stats,add,coinMultiplier,rewardAmount,rarityFactor,reward,apply,damage,shop};if(typeof module!=='undefined')module.exports=api;root.GV=api;
})(globalThis);
