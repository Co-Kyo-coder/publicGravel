// HTML lays out the real, selectable shop text. Paint its BDF glyphs directly
// on the device grid so system subpixel smoothing cannot colour their edges.
(() => {
 const controls=document.getElementById('touch-controls');
 const hosts=['loot-preview','message','controls-help'].map(id=>document.getElementById(id));
 if(!controls||hosts.some(host=>!host)||typeof MutationObserver==='undefined')return;
 const [panel,message,help]=hosts;
 const surfaces=new Map();
 function clear(host){
  host.classList.remove('shop-text-painted');
  surfaces.get(host)?.remove();
  surfaces.delete(host);
 }
 function lines(host){
  const parts=[],walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
  const range=document.createRange();
  while(walker.nextNode()){
   const node=walker.currentNode;
   if(!GVShopFont.has(node.data,12))return null;
   const color=getComputedStyle(node.parentElement).color;
   let offset=0,line=null;
   for(const letter of node.data){
    range.setStart(node,offset);
    offset+=letter.length;
    range.setEnd(node,offset);
    const rect=range.getBoundingClientRect();
    if(!rect.width||!rect.height)continue;
    if(!line||line.y!==rect.y){
     line={text:'',x:rect.x,y:rect.y,color};
     parts.push(line);
    }
    line.text+=letter;
   }
  }
  return parts;
 }
 function paint(host){
  const box=host.getBoundingClientRect();
  if(!box.width||!box.height||getComputedStyle(host).visibility!=='visible'){clear(host);return;}
  const runs=lines(host);
  if(!runs?.length){clear(host);return;}
  let surface=surfaces.get(host);
  if(!surface){
   surface=document.createElement('canvas');
   surface.className='shop-text-surface';
   surface.setAttribute('aria-hidden','true');
   surfaces.set(host,surface);
  }
  if(surface.parentElement!==host)host.append(surface);
  const dpr=window.devicePixelRatio||1,scale=Math.ceil(dpr);
  // A transparent column at either end keeps the browser from sampling ink
  // at a fractionally positioned canvas edge. Keep the vertical extent inside
  // the line box so a fitting item never acquires a one-pixel scrollbar.
  const left=Math.round(box.left*dpr)-2,top=Math.ceil(box.top*dpr);
  surface.width=Math.ceil(box.right*dpr)+2-left;
  surface.height=Math.max(1,Math.floor(box.bottom*dpr)-top);
  surface.style.width=surface.width/dpr+'px';
  surface.style.height=surface.height/dpr+'px';
  surface.style.left=surface.style.top='0px';
  const origin=surface.getBoundingClientRect();
  surface.style.left=left/dpr-origin.left+'px';
  surface.style.top=top/dpr-origin.top+'px';
  const ink=surface.getContext('2d');
  if(!ink){clear(host);return;}
  for(const run of runs){
   // Fusion Pixel 12 has 13 pixels of ascent and 3 of descent.
   const x=Math.round(run.x*dpr)-left,y=Math.round(run.y*dpr)+13*scale-top;
   ink.setTransform(scale,0,0,scale,x,y);
   GVShopFont.draw(ink,run.text,0,0,12,run.color);
  }
  host.classList.add('shop-text-painted');
 }
 let scheduled=false;
 function refresh(){
  if(scheduled)return;
  scheduled=true;
  queueMicrotask(()=>{
   scheduled=false;
   const targets=[];
   if(controls.classList.contains('shopping')&&typeof GVShopFont!=='undefined'&&
      !window.matchMedia?.('(forced-colors: active)').matches){
    targets.push(message,help);
    // Paint the individual blocks so scrolling and clipping stay native.
    for(const child of panel.children){
     if(child.classList.contains('shop-item-details')){
      child.tabIndex=child.scrollHeight>child.clientHeight?0:-1;
      targets.push(...child.children);
     }
     else targets.push(child);
    }
   }
   for(const old of surfaces.keys())if(!targets.includes(old))clear(old);
   targets.forEach(paint);
  });
 }
 const observer=new MutationObserver(changes=>{
  // Painting only inserts/removes the empty, aria-hidden canvas.
  if(changes.some(c=>c.type!=='childList'||[...c.addedNodes,...c.removedNodes]
   .some(node=>!node.classList?.contains('shop-text-surface'))))refresh();
 });
 for(const host of hosts){
  observer.observe(host,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 }
 observer.observe(controls,{attributes:true,attributeFilter:['class']});
 panel.addEventListener('keydown',event=>{
  if(event.target.classList.contains('shop-item-details')&&
     ['ArrowUp','ArrowDown','PageUp','PageDown','Home','End','Space'].includes(event.code)){
   event.stopPropagation();
  }
 });
 if(typeof ResizeObserver!=='undefined'){
  const resize=new ResizeObserver(refresh);
  hosts.forEach(host=>resize.observe(host));
 }
 window.addEventListener('resize',refresh);
 window.matchMedia?.('(forced-colors: active)').addEventListener?.('change',refresh);
 document.fonts?.ready.then(refresh);
 refresh();
})();
