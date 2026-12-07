(function (root) {
  'use strict';

  const pixel = 40 / 24;
  const north = 72, south = 264, west = 96, east = 480;
  const images = new Map();
  let revision = 0;
  let cachedLevel, cachedRevision, room;

  function imageAt(path) {
    if (!images.has(path)) {
      if (typeof Image === 'undefined') return null;
      const image = GVAssets.createImage();
      image.onload = () => { revision++; };
      images.set(path, image);
      image.src = path;
    }
    const image = images.get(path);
    return image.complete && image.naturalWidth ? image : null;
  }

  function rect(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function mapArt(name) {
    return imageAt('assets/maps/lounge/'+name+'.png');
  }

  function deckFloor(g, deck) {
    rect(g,west,north,east-west,south-north,'#303c45');
    if (!deck) return;
    for (let row=0;row*48<south-north;row++) {
      for (let col=0;col*48<east-west;col++) {
        // Inspection hatches run alongside the furnishings, leaving the centre aisle clear.
        const hatch=(col===1 || col===7 || col===9) && (col+row)%2===0;
        const tile=hatch ? 1+(row%2) : ((row+col)%3===0 ? 3 : 0);
        g.drawImage(deck, (tile%2)*48, Math.floor(tile/2)*48, 48,48,
                    west+col*48,north+row*48,48,48);
      }
    }
  }

  function platform(g,p) {
    const w=Math.round(p.w/pixel), h=Math.round(p.h/pixel);
    const x=Math.round(p.x/pixel-w/2), y=Math.round(p.y/pixel-h/2);
    // Steel inserts sit flush with the floor. Sections and fasteners follow their construction.
    g.save();
    g.beginPath();
    g.moveTo(x+3,y); g.lineTo(x+w-3,y); g.lineTo(x+w,y+3);
    g.lineTo(x+w,y+h-3); g.lineTo(x+w-3,y+h); g.lineTo(x+3,y+h);
    g.lineTo(x,y+h-3); g.lineTo(x,y+3); g.closePath();
    g.clip();
    if (p.finish==='grate') {
      rect(g,x,y,w,h,'#232c31');
      for (let j=2;j<h-1;j+=6) {
        rect(g,x+1,y+j,w-2,2,'#354046');
        rect(g,x+1,y+j+2,w-2,1,'#1f292f');
      }
      for (let i=4;i<w-2;i+=27) rect(g,x+i,y,2,h,'#3b4446');
    } else if (p.finish==='steel') {
      g.fillStyle='rgba(62,77,79,.34)'; g.fillRect(x,y,w,h);
      for (let i=0;i<w;i+=Math.ceil(w/3)) {
        rect(g,x+i,y,1,h,'#393f41');
        rect(g,x+i+3,y+3,2,1,'#657073');
        rect(g,x+i+3,y+h-4,2,1,'#657073');
      }
    } else {
      rect(g,x,y,w,h,'#2b3239');
      for (let j=3;j<h-1;j+=5) rect(g,x+1,y+j,w-2,1,'#343c43');
      rect(g,x+Math.floor(w*.54),y,1,h,'#252b32');
    }
    g.restore();
    rect(g,x+3,y,w-6,1,'#535b5b');
    rect(g,x+3,y+h-1,w-6,1,'#30393c');
    // Just the exposed corners retain the old ochre line paint.
    for (const i of [0,w-14]) {
      rect(g,x+i,y+h,12,1,'#8b7958');
      rect(g,x+i+3,y+h,2,1,'#4c4c45');
    }
  }

  function serviceCounter(g,merchant,counter) {
    const x=Math.round(merchant.x/pixel)-64, y=Math.round(merchant.y/pixel)+13;
    if (counter) g.drawImage(counter,x,y,128,43);
    else rect(g,x,y+2,128,37,'#3d4948');
  }

  function sideBulkhead(g,x,mirror) {
    g.save();
    g.translate(x,north-4);
    g.scale(mirror,1);
    rect(g,-14,0,14,south-north+8,'#1b252c');
    rect(g,-12,0,3,south-north+8,'#3d484f');
    rect(g,-3,0,3,south-north+8,'#596269');
    for (let y=4;y+40<=south-north;y+=48) {
      // The deep ribs have a bevel on the cabin side and a recessed service channel behind them.
      rect(g,-19,y+3,14,36,'#101a23');
      rect(g,-17,y+1,10,38,'#323c44');
      rect(g,-17,y+3,3,31,'#4e5a5e');
      rect(g,-14,y+5,3,27,'#232d35');
      rect(g,-9,y+3,5,32,'#40494d');
      rect(g,-8,y+6,2,11,'#9a8d67');
      rect(g,-6,y+36,6,3,'#28333b');
    }
    g.restore();
  }

  function hullSill(g) {
    const y=south;
    rect(g,west-14,y,east-west+28,12,'#172028');
    rect(g,west-10,y+1,east-west+20,2,'#788080');
    for (let x=west-8;x+40<=east+10;x+=42) {
      rect(g,x,y+3,40,7,'#394249');
      rect(g,x+1,y+4,36,2,'#444e53');
      rect(g,x+3,y+5,2,1,'#858983');
      rect(g,x+33,y+8,3,1,'#202d35');
    }
    // Two yellow latches echo the landship's exterior without marking a second exit.
    for (const x of [west+32,east-65]) {
      rect(g,x,y+3,22,7,'#202b33');
      rect(g,x+4,y+4,14,2,'#ae914f');
      rect(g,x+3,y+6,3,3,'#877647');
      rect(g,x+17,y+6,2,2,'#877647');
    }
  }

  function aisleMarkers(g) {
    // Paired tie-downs sit flush with the deck either side of the embarking crew's path.
    for (const y of [93,145,197,249]) {
      for (const x of [256,319]) {
        rect(g,x,y,4,3,'#29333a');
        rect(g,x+1,y,2,1,'#777b73');
        rect(g,x+1,y+2,2,1,'#4b575b');
      }
    }
  }

  function pool(g,x,y,rx,ry,color) {
    g.save();
    g.translate(x,y);
    g.scale(rx,ry);
    const grad=g.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,color); grad.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=grad; g.fillRect(-1,-1,2,2);
    g.restore();
  }

  const backdropNames=['bulkhead','deck','drain','ship-plaque','counter'];

  function backdrop(map) {
    if (!room) {
      room=document.createElement('canvas');
      room.width=576; room.height=360;
    }
    if (map===cachedLevel && cachedRevision===revision) return room;
    const [wall,deck,drain,plaque,counter]=backdropNames.map(mapArt);
    const g=room.getContext('2d');
    g.imageSmoothingEnabled=false;
    rect(g,0,0,576,360,'#000000');
    g.save();
    g.beginPath(); g.rect(west,north,east-west,south-north); g.clip();
    deckFloor(g,deck);
    aisleMarkers(g);
    for (const p of map.platforms) platform(g,p);
    serviceCounter(g,map.merchant,counter);

    // Ventilation inlets follow the hull, outside the social areas.
    if (drain) {
      for (const [x,y] of [[west+4,190],[west+4,201],[east-56,south-16]]) {
        g.drawImage(drain,x,y,45,9);
      }
    }
    // Light is confined to the inside of the hull, including the open doorway.
    pool(g,135,112,108,77,'rgba(255,166,65,.30)');
    pool(g,221,110,65,58,'rgba(238,161,82,.10)');
    pool(g,328,101,84,64,'rgba(247,183,105,.18)');
    pool(g,156,172,72,57,'rgba(115,186,185,.15)');
    pool(g,382,184,70,58,'rgba(239,173,100,.14)');
    pool(g,289,73,30,61,'rgba(255,196,113,.24)');
    g.restore();
    if (wall) {
      g.save(); g.beginPath(); g.rect(west,8,east-west,north-8); g.clip();
      g.drawImage(wall,48,8,480,north-8); g.restore();
      if (plaque) g.drawImage(plaque,east-104,23,92,15);
    } else {
      rect(g,west,20,east-west,north-20,'#283139');
      rect(g,west,22,east-west,3,'#45525b');
      rect(g,267,27,42,45,'#376062');
      rect(g,273,30,30,42,'#121c24');
    }
    sideBulkhead(g,west,1);
    sideBulkhead(g,east,-1);
    hullSill(g);
    cachedLevel=map; cachedRevision=revision;
    return room;
  }

  function ground(ctx,map) {
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(backdrop(map),0,0,960,600);
    // Set the enamel plate's lettering on the live canvas, above the bulkhead artwork.
    ctx.scale(pixel,pixel);
    for(const [line,baseline] of [['RHODES',38],['ISLAND',45]]){
      const x=356-Math.round(GVShopFont.width(line,8)/2);
      GVShopFont.draw(ctx,line,x,baseline,8,'#283031');
    }
    ctx.restore();
  }

  function shadow(g,x,y,rx,ry) {
    g.fillStyle='rgba(16,12,20,.36)';
    g.beginPath(); g.ellipse(x,y,rx,ry,0,0,Math.PI*2); g.fill();
  }

  function wisps(g,x,y,t) {
    for (let i=0;i<2;i++) {
      const phase=(t*.32+i*.48)%1;
      const dx=Math.round(Math.sin(phase*7+i)*2);
      const dy=Math.floor(phase*8);
      g.globalAlpha=.40*Math.sin(Math.PI*phase);
      rect(g,x+dx+3*i,y-dy,1,2,'#fff3d2');
      rect(g,x+dx+3*i+1,y-dy-1,1,1,'#fff3d2');
    }
    g.globalAlpha=1;
  }

  function notes(g,x,y,t) {
    for (let i=0;i<2;i++) {
      const phase=(t*.21+i*.5)%1;
      const dx=x+Math.round(phase*9)+i*2;
      const dy=y-Math.round(phase*10);
      g.globalAlpha=.60*Math.sin(Math.PI*phase);
      rect(g,dx,dy,1,4,'#dfb77e');
      rect(g,dx-2,dy+3,2,2,'#dfb77e');
      rect(g,dx+1,dy,2,1,'#dfb77e');
    }
    g.globalAlpha=1;
  }

  function furniture(g,f,t) {
    const x=Math.round(f.x/pixel), y=Math.round(f.y/pixel);
    const w=Math.round(f.w/pixel), h=Math.round(f.h/pixel);
    const art=mapArt(f.kind);
    shadow(g,x,y-1,w*.43,Math.min(4,w*.07));
    if (art) {
      g.save(); g.translate(x,y); g.scale(f.facing,1);
      g.drawImage(art,-Math.floor(w/2),-h,w,h); g.restore();
    }
    if (f.kind==='cabin-lamp') {
      g.save();
      const a=.12+.03*Math.sin(t*1.7);
      pool(g,x,y-h*.78,15,13,'rgba(255,182,63,'+a+')');
      g.restore();
    }
    if (f.kind==='tea') wisps(g,x+2,y-h*.73,t);
    if (f.kind==='record') notes(g,x+8,y-h*.73,t);
  }

  function delegateFrame(s,frame) {
    const pose=s.pose==='passenger'||s.pose==='pramanix' ? 'seated' : 'idle';
    return imageAt('assets/actors/'+s.pose+'/'+pose+'-'+frame+'.png');
  }

  function delegate(g,s,t,focused) {
    const x=Math.round(s.x/pixel), y=Math.round(s.y/pixel);
    const art=delegateFrame(s,Math.floor(t/.6)%2);
    const crest=imageAt('assets/buffs/factions/'+s.name+'.png');
    const base=y-(s.seated ? 5 : 0);
    const h=32;
    if (!s.seated) shadow(g,x,y-1,8,2);
    if (art) {
      const w=Math.round(h*art.naturalWidth/art.naturalHeight);
      g.save(); g.translate(x,base); g.scale(s.facing,1);
      g.drawImage(art,-Math.floor(w/2),-h,w,h); g.restore();
    } else if (crest) {
      g.drawImage(crest,x-8,base-h,16,16);
    }
    if (focused && crest) {
      rect(g,x-6,base-h-14,13,12,'#201e24');
      rect(g,x-4,base-h-2,9,1,'#cdac77');
      g.drawImage(crest,x-5,base-h-13,11,11);
    }
  }

  function paintAtPixelScale(ctx,paint) {
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.scale(pixel,pixel);
    paint(ctx);
    ctx.restore();
  }

  function layers(ctx,map,t,focus) {
    const layers=map.furnishings.map(f=>({
      y:f.y, paint:()=>paintAtPixelScale(ctx,g=>furniture(g,f,t))
    }));
    for (const s of map.stations) {
      if (s.kind==='core') layers.push({
        y:s.y, paint:()=>paintAtPixelScale(ctx,g=>delegate(g,s,t,focus===s))
      });
      if (s.kind==='cradle') layers.push({
        y:s.y, paint:()=>paintAtPixelScale(ctx,g=>{
          const x=Math.round(s.x/pixel), y=Math.round(s.y/pixel);
          const art=mapArt('cradle-'+s.animal);
          shadow(g,x,y-1,14,3);
          if (art) g.drawImage(art,x-18,y-30);
        })
      });
    }
    return layers;
  }

  const layout=root.GVHallMap.create();
  for (const name of backdropNames) mapArt(name);
  for (const item of layout.furnishings) mapArt(item.kind);
  for (const s of layout.stations.filter(s=>s.kind==='cradle')) mapArt('cradle-'+s.animal);
  for (const station of layout.stations.filter(s=>s.kind==='core')) {
    delegateFrame(station,0);
    delegateFrame(station,1);
    imageAt('assets/buffs/factions/'+station.name+'.png');
  }

  root.GVHallArt={ground,layers};
})(globalThis);
