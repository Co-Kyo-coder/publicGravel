(function(root){
const grid=typeof module!=='undefined'&&module.exports?require('./map.js'):root.GVMap;

function floor(x,y){return x>=4&&x<=19&&y>=3&&y<=10;}

function envoy(name,role,line,x,y,pose,facing,seated=false){
 return {kind:'core',name,role,line,x,y,pose,facing,seated};
}

// Furniture coordinates are bottom-center. A sitter's feet cover the front edge of the seat.
function furniture(kind,x,y,w,h,facing=1){
 return {kind,x,y,w,h,facing};
}
function create(){
 const envoys=[
  envoy('萨尔贡','异客','砾小姐，您想要来杯咖啡吗？',280,213,'passenger',1,true),
  envoy('谢拉格','初雪','罗德岛真好啊，好想一直在这里养精蓄锐。',367,214,'pramanix',-1,true),
  envoy('阿戈尔','斯卡蒂','....你好？',677,280,'skadi',1),
  envoy('叙拉古','拉普兰德','我想给这个叫艾雅法拉的家伙欣赏一下我们叙拉古的音乐，这家伙似乎有些不领情。',313,340,'lappland',-1),
  envoy('卡米西尔','临光','砾。没想到会在这里遇见。',515,221,'nearl',1,true),
  envoy('乌萨斯','赫拉格','砾小姐，你看起来很疲惫。你应该让博士为你放几天假期。',640,202,'hellagur',-1,true),
  envoy('伊比利亚','棘刺','你是卡西米尔的... 刺客吗？无意冒犯，我只是对你的迅捷致命的暗杀技巧感兴趣。',423,243,'thorns',-1),
  envoy('莱塔尼亚','艾雅法拉','啊，对不起我没有听到...抱歉我的听力有些问题，所以...',376,380,'eyjafjalla',-1,true)
 ];
 const furnishings=[
  furniture('cabin-lamp',214,189,44,80), furniture('crew-bench',325,211,158,55),
  furniture('tea',323,267,83,42), furniture('board',578,212,74,52),
  furniture('chair',515,219,44,52,1), furniture('chair',640,200,44,52,-1),
  furniture('record',257,335,62,51), furniture('chair',376,378,49,58,-1),
  furniture('plant',729,278,68,82)
 ];
 const platforms=[
  {x:328,y:223,w:210,h:88,finish:'rubber'},
  {x:578,y:210,w:216,h:94,finish:'steel'},
  {x:260,y:330,w:84,h:55,finish:'grate'}
 ];
 const merchant={kind:'merchant',x:622,y:311};
 const cradles=[['cat',212,259],['dog',420,404],['serpent',737,191]].map(([animal,x,y])=>({kind:'cradle',animal,x,y}));
 const heal={kind:'heal',x:525,y:314},refresh={kind:'refresh',x:716,y:322};
 const exit={kind:'exit',x:480,y:142,wallY:80};
 const goods=[[558,360],[622,374],[686,357]].map(([x,y],index)=>({kind:'goods',index,x,y}));

 const blockers=[];
 function block({x,y},halfWidth,back,front){
  const base={left:x-halfWidth,right:x+halfWidth,top:y-back,bottom:y+front};
  for(let row=Math.floor(base.top/grid.size);row<=Math.floor(base.bottom/grid.size);row++){
   for(let col=Math.floor(base.left/grid.size);col<=Math.floor(base.right/grid.size);col++){
    blockers[row*grid.cols+col]=base;
   }
  }
 }
 // Only solid bases block movement. The canopy and chair backs hang above the floor.
 // A seat and its occupant share one footprint, so the approach to each speaker stays open.
 const bases={
  'crew-bench':[70,28,3],chair:[16,17,3],tea:[34,18,1],board:[28,20,2],
  'cabin-lamp':[9,8,2],plant:[10,13,2],record:[21,13,2]
 };
 for(const item of furnishings)block(item,...bases[item.kind]);
 for(const npc of envoys)if(!npc.seated)block(npc,8,4,2);
 for(const station of [merchant,heal,refresh])block(station,12,5,3);
 for(const cradle of cradles)block(cradle,18,12,1);

 return {hall:true,shop:true,theme:'cyber',materialSeed:82741,
  spawn:{x:480,y:408},exit,merchant,stations:[...envoys,...cradles,merchant,...goods,heal,refresh,exit],
  furnishings,platforms,floor,visibleFloor:floor,walkable:floor,blockers,props:[],decals:[],breakables:[],
  hidden:{open:false,revealed:false},icy:()=>false,icyAt:()=>false};
}

root.GVHallMap={create};
if(typeof module!=='undefined'&&module.exports)module.exports=root.GVHallMap;
})(typeof globalThis!=='undefined'?globalThis:this);
