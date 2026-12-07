const GVTelemetry = (() => {
 const prefix='gv.telemetry.v2.';
 const pending=new Map(), sending=new Set();
 const enabled=window.location?.protocol==='https:' && typeof fetch==='function' && !!window.crypto?.randomUUID;
 const pageId=enabled?id():null;
 let player=null;
 function storage(action){try{return action(window.localStorage);}catch{return null;}}
 function id(){return window.crypto.randomUUID();}
 function playerId(){
  if(player)return player;
  player=storage(s=>s.getItem('gv.anonymous-player'))||id();
  storage(s=>s.setItem('gv.anonymous-player',player));
  return player;
 }
 async function deliver(uuid,body){
  if(sending.has(uuid))return;
  sending.add(uuid);
  try{
   const result=await fetch('https://us.i.posthog.com/i/v0/e/',{
    method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true,
    credentials:'omit',referrerPolicy:'no-referrer'
   });
   if(result.ok){
    pending.delete(uuid);
    storage(s=>s.removeItem(prefix+uuid));
   }
  }catch{/* Keep the original event for the next delivery attempt. */}
  finally{sending.delete(uuid);}
 }
 function record(event,properties){
  if(!enabled)return;
  const uuid=id(),body=JSON.stringify({
   api_key:'phc_oVu8tNF8bJTLBS4S7DhqhR83qDd5hD4GhmtZMYQ2nSod',
   uuid,distinct_id:playerId(),event,timestamp:new Date().toISOString(),
   properties:{...properties,page_id:pageId,game_version:'2026-12-07.1',telemetry_version:2,$insert_id:uuid,$process_person_profile:false}
  });
  pending.set(uuid,body);
  storage(s=>s.setItem(prefix+uuid,body));
  void deliver(uuid,body);
 }
 function retry(){
  for(const [uuid,body] of pending)void deliver(uuid,body);
 }
 if(enabled){
  storage(s=>{
   for(let i=0;i<s.length;i++){
    const key=s.key(i);
    if(key?.startsWith(prefix))pending.set(key.slice(prefix.length),s.getItem(key));
   }
  });
  retry();
  window.addEventListener('online',retry);
  window.setInterval?.(retry,30000);
 }
 return {record};
})();

window.GVBootFailure=()=>GVTelemetry.record('load_failed',{component:'loader'});
